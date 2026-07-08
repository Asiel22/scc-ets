import type { NextFunction, Request, Response } from 'express';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiKeyMiddleware } from '../api-key.middleware.js';

function buildMockResponse() {
  const res = {
    status: vi.fn(),
    json: vi.fn(),
  } as unknown as Response;

  (res.status as ReturnType<typeof vi.fn>).mockReturnValue(res);
  return res;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('apiKeyMiddleware (HU011)', () => {
  it('acepta API key válida', () => {
    vi.stubEnv('SEMOVI_API_KEY', 'clave-secreta');
    const req = {
      header: vi.fn().mockReturnValue('clave-secreta'),
    } as unknown as Request;
    const res = buildMockResponse();
    const next = vi.fn() as NextFunction;

    apiKeyMiddleware(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.status).not.toHaveBeenCalled();
  });

  it('rechaza API key faltante', () => {
    vi.stubEnv('SEMOVI_API_KEY', 'clave-secreta');
    const req = {
      header: vi.fn().mockReturnValue(undefined),
    } as unknown as Request;
    const res = buildMockResponse();
    const next = vi.fn() as NextFunction;

    apiKeyMiddleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      code: 'API_KEY_INVALID',
      error: 'API key inválida o ausente.',
    });
  });

  it('rechaza API key inválida', () => {
    vi.stubEnv('SEMOVI_API_KEY', 'clave-secreta');
    const req = {
      header: vi.fn().mockReturnValue('clave-incorrecta'),
    } as unknown as Request;
    const res = buildMockResponse();
    const next = vi.fn() as NextFunction;

    apiKeyMiddleware(req, res, next);

    expect(next).not.toHaveBeenCalled();
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'API_KEY_INVALID' }),
    );
  });
});
