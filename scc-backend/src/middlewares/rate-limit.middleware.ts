import type { NextFunction, Request, Response } from 'express';
import rateLimit, {
  type Options,
  type RateLimitRequestHandler,
} from 'express-rate-limit';

const GLOBAL_WINDOW_MS = 15 * 60 * 1000; // 15 minutos

const AUTH_RATE_LIMIT_ERROR =
  'Demasiados intentos de autenticación. Intenta de nuevo más tarde.';

export interface AuthRateLimitConfig {
  windowMs: number;
  max: number;
  skipSuccessfulRequests: boolean;
}

function parsePositiveIntEnv(
  env: NodeJS.ProcessEnv,
  key: string,
  defaultValue: number,
): number {
  const raw = env[key];
  if (raw === undefined || raw.trim().length === 0) {
    return defaultValue;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return defaultValue;
  }

  return parsed;
}

function parseSkipSuccessfulRequestsEnv(env: NodeJS.ProcessEnv): boolean {
  const raw = env.AUTH_RATE_LIMIT_SKIP_SUCCESSFUL;
  if (raw === undefined) {
    return true;
  }

  return raw.trim().toLowerCase() !== 'false';
}

export function resolveAuthRateLimitConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthRateLimitConfig {
  const windowMinutes = parsePositiveIntEnv(
    env,
    'AUTH_RATE_LIMIT_WINDOW_MINUTES',
    15,
  );
  const max = parsePositiveIntEnv(env, 'AUTH_RATE_LIMIT_MAX', 50);

  return {
    windowMs: windowMinutes * 60 * 1000,
    max,
    skipSuccessfulRequests: parseSkipSuccessfulRequestsEnv(env),
  };
}

export function createAuthRateLimitHandler(): NonNullable<Options['handler']> {
  return (
    req: Request,
    res: Response,
    _next: NextFunction,
    optionsUsed: Options,
  ): void => {
    const resetTime = (
      req as Request & { rateLimit?: { resetTime?: Date } }
    ).rateLimit?.resetTime;
    const retryAfterSeconds =
      resetTime instanceof Date
        ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
        : Math.ceil(optionsUsed.windowMs / 1000);

    res.status(429).json({
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      error: AUTH_RATE_LIMIT_ERROR,
      details: {
        retry_after_seconds: retryAfterSeconds,
      },
    });
  };
}

export function buildAuthLimiterOptions(
  config: AuthRateLimitConfig,
): Partial<Options> {
  return {
    windowMs: config.windowMs,
    max: config.max,
    skipSuccessfulRequests: config.skipSuccessfulRequests,
    standardHeaders: true,
    legacyHeaders: false,
    handler: createAuthRateLimitHandler(),
  };
}

export function createAuthLimiter(
  config: AuthRateLimitConfig = resolveAuthRateLimitConfig(),
): RateLimitRequestHandler {
  return rateLimit(buildAuthLimiterOptions(config));
}

/**
 * Límite global por IP: 100 peticiones cada 15 minutos.
 * Pensado para mitigar abuso general de la API.
 */
export const globalLimiter = rateLimit({
  windowMs: GLOBAL_WINDOW_MS,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    error: 'Demasiadas peticiones. Intenta de nuevo más tarde.',
  },
});

/**
 * Límite configurable para rutas sensibles de autenticación por IP.
 * Por defecto: 50 intentos fallidos cada 15 minutos; los logins exitosos
 * no consumen cuota (AUTH_RATE_LIMIT_SKIP_SUCCESSFUL=true).
 */
export const authLimiter = createAuthLimiter();

/**
 * Límite para endpoints públicos ciudadanos (quejas): 30 peticiones cada
 * 15 minutos por IP.
 */
export const publicLimiter = rateLimit({
  windowMs: GLOBAL_WINDOW_MS,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    code: 'TOO_MANY_REQUESTS',
    error: 'Demasiadas peticiones. Intenta de nuevo más tarde.',
  },
});
