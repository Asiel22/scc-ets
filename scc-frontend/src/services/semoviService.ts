// src/services/semoviService.ts

import { API_URL } from '@/config/api';
const SEMOVI_API_KEY = 'semovi-demo-key-2026';

export interface SemoviInfraccionPayload {
  placa_vehiculo: string;
  motivo: string;
  edad_conductor?: number;
  latitud: number;
  longitud: number;
  direccion_formateada?: string;
  camara_id: string;
  capturada_en: string;
  evidencia_url?: string;
}

export interface SemoviInfraccion {
  id?: string;
  placa_vehiculo?: string;
  motivo?: string;
  edad_conductor?: number | null;
  estatus?: string;
  estado?: string;
  camara_id?: string;
  [key: string]: unknown;
}

export interface SemoviResponseData {
  infraccion: SemoviInfraccion;
  camara_id: string;
  idempotente: boolean;
  evidencia_registrada: boolean;
}

export interface SemoviInfraccionResponse {
  message: string;
  data: SemoviResponseData;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
  message?: string;
}

interface ApiSuccessBody {
  success?: boolean;
  message?: string;
  data?: SemoviResponseData;
}

const ERROR_MESSAGES: Record<string, string> = {
  API_KEY_INVALID: 'API key SEMOVI inválida o ausente.',
  VALIDATION_ERROR: 'Datos inválidos.',
  SISTEMA_NO_DISPONIBLE: 'Usuario SISTEMA-SEMOVI no disponible.',
};

function throwSemoviError(result: ApiErrorBody | null, fallback: string): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizeResponseData(raw: SemoviResponseData | undefined): SemoviResponseData {
  return {
    infraccion: raw?.infraccion ?? {},
    camara_id: raw?.camara_id ?? '',
    idempotente: Boolean(raw?.idempotente),
    evidencia_registrada: Boolean(raw?.evidencia_registrada),
  };
}

export const semoviService = {
  /**
   * Registra una infracción automática desde cámara SEMOVI (HU011).
   * Usa x-api-key; no requiere JWT.
   */
  registrarInfraccionAutomatica: async (
    payload: SemoviInfraccionPayload,
  ): Promise<SemoviInfraccionResponse> => {
    const response = await fetch(`${API_URL}/semovi/infracciones`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': SEMOVI_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    const result = (await response.json().catch(() => null)) as
      | ApiSuccessBody
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwSemoviError(result, 'No se pudo registrar la infracción automática.');
    }

    return {
      message: (result as ApiSuccessBody)?.message ?? '',
      data: normalizeResponseData((result as ApiSuccessBody)?.data),
    };
  },
};
