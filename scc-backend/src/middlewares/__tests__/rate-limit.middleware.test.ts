import { EventEmitter } from 'node:events';
import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAuthLimiterOptions,
  createAuthLimiter,
  createAuthRateLimitHandler,
  resolveAuthRateLimitConfig,
} from '../rate-limit.middleware.js';

interface MockResponse extends EventEmitter {
  statusCode: number;
  status: (code: number) => MockResponse;
  json: (body: unknown) => MockResponse;
  setHeader: ReturnType<typeof vi.fn>;
}

function createMockRequest(ip = '127.0.0.1'): Request {
  return {
    ip,
    socket: { remoteAddress: ip },
    headers: {},
    app: {
      get: vi.fn((setting: string) => {
        if (setting === 'trust proxy') {
          return false;
        }
        return undefined;
      }),
    },
  } as unknown as Request;
}

function createMockResponse(statusCode = 200): MockResponse {
  const res = new EventEmitter() as MockResponse;
  res.statusCode = statusCode;
  res.status = vi.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = vi.fn((body: unknown) => {
    void body;
    queueMicrotask(() => {
      res.emit('finish');
    });
    return res;
  });
  res.setHeader = vi.fn();
  return res;
}

async function invokeLimiter(
  limiter: ReturnType<typeof createAuthLimiter>,
  statusCode = 200,
  ip = '127.0.0.1',
): Promise<{ blocked: boolean; status?: number; body?: unknown }> {
  const req = createMockRequest(ip);
  const res = createMockResponse(statusCode);
  const next = vi.fn() as NextFunction;

  const outcome = await new Promise<{ blocked: boolean; status?: number; body?: unknown }>(
    (resolve) => {
      res.once('finish', () => {
        if ((res.status as ReturnType<typeof vi.fn>).mock.calls.length > 0) {
          resolve({
            blocked: true,
            status: (res.status as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as number,
            body: (res.json as ReturnType<typeof vi.fn>).mock.calls[0]?.[0],
          });
          return;
        }

        resolve({ blocked: false });
      });

      limiter(req, res as unknown as Response, (error?: unknown) => {
        if (error) {
          throw error;
        }
        next();
        res.statusCode = statusCode;
        queueMicrotask(() => {
          res.emit('finish');
        });
      });
    },
  );

  return outcome;
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('resolveAuthRateLimitConfig', () => {
  it('usa valores por defecto cuando no hay variables de entorno', () => {
    expect(
      resolveAuthRateLimitConfig({
        AUTH_RATE_LIMIT_WINDOW_MINUTES: undefined,
        AUTH_RATE_LIMIT_MAX: undefined,
        AUTH_RATE_LIMIT_SKIP_SUCCESSFUL: undefined,
      }),
    ).toEqual({
      windowMs: 15 * 60 * 1000,
      max: 50,
      skipSuccessfulRequests: true,
    });
  });

  it('respeta AUTH_RATE_LIMIT_MAX configurable', () => {
    expect(
      resolveAuthRateLimitConfig({
        AUTH_RATE_LIMIT_WINDOW_MINUTES: '10',
        AUTH_RATE_LIMIT_MAX: '100',
        AUTH_RATE_LIMIT_SKIP_SUCCESSFUL: 'true',
      }),
    ).toEqual({
      windowMs: 10 * 60 * 1000,
      max: 100,
      skipSuccessfulRequests: true,
    });
  });

  it('permite desactivar skipSuccessfulRequests con false', () => {
    expect(
      resolveAuthRateLimitConfig({
        AUTH_RATE_LIMIT_SKIP_SUCCESSFUL: 'false',
      }).skipSuccessfulRequests,
    ).toBe(false);
  });
});

describe('createAuthRateLimitHandler', () => {
  it('responde con RATE_LIMIT_EXCEEDED y retry_after_seconds', () => {
    const handler = createAuthRateLimitHandler();
    const req = {
      rateLimit: {
        resetTime: new Date(Date.now() + 120_000),
      },
    } as unknown as Request;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    } as unknown as Response;

    handler(req, res, vi.fn(), { windowMs: 15 * 60 * 1000 } as never);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        error: 'Demasiados intentos de autenticación. Intenta de nuevo más tarde.',
        details: {
          retry_after_seconds: expect.any(Number),
        },
      }),
    );
  });
});

describe('authLimiter', () => {
  it('rechaza al exceder intentos fallidos', async () => {
    const limiter = createAuthLimiter({
      windowMs: 60_000,
      max: 2,
      skipSuccessfulRequests: true,
    });

    const first = await invokeLimiter(limiter, 401, '10.0.0.1');
    const second = await invokeLimiter(limiter, 401, '10.0.0.1');
    const third = await invokeLimiter(limiter, 401, '10.0.0.1');

    expect(first.blocked).toBe(false);
    expect(second.blocked).toBe(false);
    expect(third.blocked).toBe(true);
    expect(third.status).toBe(429);
    expect(third.body).toMatchObject({
      success: false,
      code: 'RATE_LIMIT_EXCEEDED',
      details: { retry_after_seconds: expect.any(Number) },
    });
  });

  it('no consume cuota con logins exitosos cuando skipSuccessfulRequests=true', async () => {
    const limiter = createAuthLimiter({
      windowMs: 60_000,
      max: 2,
      skipSuccessfulRequests: true,
    });

    for (let i = 0; i < 5; i += 1) {
      const result = await invokeLimiter(limiter, 200, '10.0.0.2');
      expect(result.blocked).toBe(false);
    }
  });

  it('buildAuthLimiterOptions expone skipSuccessfulRequests según config', () => {
    const options = buildAuthLimiterOptions({
      windowMs: 900_000,
      max: 50,
      skipSuccessfulRequests: true,
    });

    expect(options.max).toBe(50);
    expect(options.skipSuccessfulRequests).toBe(true);
    expect(options.windowMs).toBe(900_000);
    expect(options.handler).toBeTypeOf('function');
  });
});
