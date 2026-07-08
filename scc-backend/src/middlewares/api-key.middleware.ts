import type { NextFunction, Request, Response } from 'express';

/**
 * Fallback de desarrollo. En producción la API key DEBE venir de
 * `process.env.SEMOVI_API_KEY`; este valor solo evita fricción en local.
 */
const FALLBACK_API_KEY = 'segovi-dev-key';

/**
 * Autenticación sistema-a-sistema (HU011) vía header `x-api-key`.
 * Pensado para integraciones externas como SEMOVI, no para usuarios humanos.
 */
export function apiKeyMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const apiKey = req.header('x-api-key');
  const expected = process.env.SEMOVI_API_KEY ?? FALLBACK_API_KEY;

  if (!apiKey || apiKey !== expected) {
    res.status(401).json({
      success: false,
      code: 'API_KEY_INVALID',
      error: 'API key inválida o ausente.',
    });
    return;
  }

  next();
}
