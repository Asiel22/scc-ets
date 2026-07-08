// src/services/finanzasService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

export type LineaCapturaEstatus = 'pendiente' | 'pagada' | 'vencida' | 'cancelada';

export interface LineaCaptura {
  id: string;
  infraccion_id: string;
  folio_infraccion: string | null;
  placa_vehiculo: string | null;
  linea_captura: string;
  monto: number;
  estatus: LineaCapturaEstatus;
  fecha_vencimiento: string;
  pagada_at: string | null;
  referencia_pago: string | null;
  created_at: string;
}

export interface InfraccionLineaResumen {
  folio_infraccion: string | null;
  placa_vehiculo: string | null;
  motivo: string | null;
  estatus: string | null;
}

export interface CrearLineaCapturaPayload {
  infraccion_id: string;
  monto: number;
  dias_vigencia: number;
}

export interface CrearLineaCapturaResponse {
  message?: string;
  linea: LineaCaptura;
  idempotente: boolean;
}

export interface ConsultaLineaCapturaPublica {
  linea: LineaCaptura;
  infraccion: InfraccionLineaResumen;
}

export interface ListarPagosParams {
  estatus?: string;
  placa_vehiculo?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  page?: number;
  limit?: number;
}

export interface HistorialPagosParams {
  placa_vehiculo?: string;
  infraccion_id?: string;
  page?: number;
  limit?: number;
}

export interface FinanzasPagination {
  page: number;
  limit: number;
  total: number;
  total_pages?: number;
}

export interface ListarPagosResponse {
  items: LineaCaptura[];
  pagination?: FinanzasPagination;
}

export interface HistorialPagosResponse {
  items: LineaCaptura[];
  pagination?: FinanzasPagination;
}

export interface SimularPagoPayload {
  referencia_pago?: string;
}

export interface SimularPagoResponse {
  message?: string;
  linea: LineaCaptura;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
  message?: string;
}

interface ApiSuccessBody<T> {
  success?: boolean;
  data?: T;
  message?: string;
  error?: string;
  code?: string;
}

interface RawListData {
  items?: Partial<LineaCaptura>[];
  pagination?: Partial<FinanzasPagination>;
}

interface RawCrearLineaData {
  linea?: Partial<LineaCaptura>;
  idempotente?: boolean;
}

interface RawConsultaPublicaData {
  linea?: Partial<LineaCaptura>;
  infraccion?: Partial<InfraccionLineaResumen>;
  folio_infraccion?: string | null;
  placa_vehiculo?: string | null;
  motivo?: string | null;
  estatus?: string | null;
}

interface RawSimularPagoData {
  linea?: Partial<LineaCaptura>;
}

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Datos inválidos.',
  INFRACCION_NOT_FOUND: 'No encontramos la infracción.',
  LINEA_NOT_FOUND: 'No encontramos la línea de captura.',
  INVALID_STATUS: 'La línea no puede pagarse en su estado actual.',
  FORBIDDEN: 'No cuentas con permisos para esta acción.',
};

function requireToken(): string {
  const token = authService.getToken();
  if (!token) {
    throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
  }
  return token;
}

function throwFinanzasError(result: ApiErrorBody | null, fallback: string): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizeLineaCaptura(raw: Partial<LineaCaptura> | null | undefined): LineaCaptura {
  return {
    id: raw?.id ?? '',
    infraccion_id: raw?.infraccion_id ?? '',
    folio_infraccion: raw?.folio_infraccion ?? null,
    placa_vehiculo: raw?.placa_vehiculo ?? null,
    linea_captura: raw?.linea_captura ?? '',
    monto: Number(raw?.monto ?? 0),
    estatus: (raw?.estatus ?? 'pendiente') as LineaCapturaEstatus,
    fecha_vencimiento: raw?.fecha_vencimiento ?? '',
    pagada_at: raw?.pagada_at ?? null,
    referencia_pago: raw?.referencia_pago ?? null,
    created_at: raw?.created_at ?? '',
  };
}

function normalizeInfraccionResumen(
  raw: Partial<InfraccionLineaResumen> | RawConsultaPublicaData | null | undefined,
  linea?: LineaCaptura,
): InfraccionLineaResumen {
  return {
    folio_infraccion:
      raw?.folio_infraccion ?? linea?.folio_infraccion ?? null,
    placa_vehiculo:
      raw?.placa_vehiculo ?? linea?.placa_vehiculo ?? null,
    motivo: raw?.motivo ?? null,
    estatus: raw?.estatus ?? null,
  };
}

function normalizeListData(
  raw: RawListData | Partial<LineaCaptura>[] | null | undefined,
): ListarPagosResponse {
  if (Array.isArray(raw)) {
    return { items: raw.map(normalizeLineaCaptura) };
  }

  const items = (raw?.items ?? []).map(normalizeLineaCaptura);
  const pagination = raw?.pagination;

  return {
    items,
    pagination: pagination
      ? {
          page: pagination.page ?? 1,
          limit: pagination.limit ?? items.length,
          total: pagination.total ?? items.length,
          total_pages: pagination.total_pages,
        }
      : undefined,
  };
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    const text = String(value).trim();
    if (text !== '') query.set(key, text);
  }
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

async function parseJsonResponse(response: Response): Promise<ApiErrorBody | null> {
  return (await response.json().catch(() => null)) as ApiErrorBody | null;
}

export const finanzasService = {
  /** HU017: genera línea de captura para una infracción (admin). */
  crearLineaCaptura: async (
    payload: CrearLineaCapturaPayload,
  ): Promise<CrearLineaCapturaResponse> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/finanzas/lineas-captura`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        infraccion_id: payload.infraccion_id.trim(),
        monto: payload.monto,
        dias_vigencia: payload.dias_vigencia,
      }),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwFinanzasError(result, 'No se pudo generar la línea de captura.');
    }

    const body = result as ApiSuccessBody<RawCrearLineaData>;
    const linea = normalizeLineaCaptura(body?.data?.linea);

    if (!linea.linea_captura) {
      throw new Error('La línea se generó, pero no se recibió el registro.');
    }

    return {
      message: body?.message,
      linea,
      idempotente: Boolean(body?.data?.idempotente),
    };
  },

  /** HU018: consulta pública de línea de captura (sin auth). */
  consultarLineaCapturaPublica: async (
    linea: string,
  ): Promise<ConsultaLineaCapturaPublica> => {
    const encoded = encodeURIComponent(linea.trim());
    const response = await fetch(`${API_URL}/finanzas/lineas-captura/${encoded}`, {
      method: 'GET',
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwFinanzasError(result, 'No se pudo consultar la línea de captura.');
    }

    const body = result as ApiSuccessBody<RawConsultaPublicaData | Partial<LineaCaptura>>;
    const raw = body?.data;

    const lineaNormalizada = normalizeLineaCaptura(
      (raw as RawConsultaPublicaData)?.linea ?? (raw as Partial<LineaCaptura>),
    );

    if (!lineaNormalizada.linea_captura) {
      throw new Error('No se recibió información de la línea de captura.');
    }

    const infraccionRaw =
      (raw as RawConsultaPublicaData)?.infraccion ?? (raw as RawConsultaPublicaData);

    return {
      linea: lineaNormalizada,
      infraccion: normalizeInfraccionResumen(infraccionRaw, lineaNormalizada),
    };
  },

  /** HU018: lista pagos/líneas (admin). */
  listarPagos: async (params: ListarPagosParams = {}): Promise<ListarPagosResponse> => {
    const token = requireToken();
    const query = buildQuery({
      estatus: params.estatus,
      placa_vehiculo: params.placa_vehiculo,
      fecha_inicio: params.fecha_inicio,
      fecha_fin: params.fecha_fin,
      page: params.page,
      limit: params.limit,
    });

    const response = await fetch(`${API_URL}/finanzas/pagos${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwFinanzasError(result, 'No se pudieron cargar los pagos.');
    }

    const body = result as ApiSuccessBody<RawListData | Partial<LineaCaptura>[]>;
    return normalizeListData(body?.data);
  },

  /** HU017: simula pago de línea de captura (admin_scc). No hay endpoint público equivalente. */
  simularPago: async (
    lineaCaptura: string,
    payload: SimularPagoPayload = {},
  ): Promise<SimularPagoResponse> => {
    const token = requireToken();
    const encoded = encodeURIComponent(lineaCaptura.trim());
    const body: SimularPagoPayload = {};

    if (payload.referencia_pago?.trim()) {
      body.referencia_pago = payload.referencia_pago.trim();
    }

    const response = await fetch(
      `${API_URL}/finanzas/lineas-captura/${encoded}/simular-pago`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwFinanzasError(result, 'No se pudo simular el pago.');
    }

    const apiResult = result as ApiSuccessBody<RawSimularPagoData | Partial<LineaCaptura>>;
    const raw = apiResult?.data;
    const linea = normalizeLineaCaptura(
      (raw as RawSimularPagoData)?.linea ?? (raw as Partial<LineaCaptura>),
    );

    if (!linea.linea_captura) {
      throw new Error('El pago se registró, pero no se recibió la línea actualizada.');
    }

    return {
      message: apiResult?.message,
      linea,
    };
  },

  /** HU018: historial de pagos/líneas (admin). */
  consultarHistorial: async (
    params: HistorialPagosParams = {},
  ): Promise<HistorialPagosResponse> => {
    const token = requireToken();
    const query = buildQuery({
      placa_vehiculo: params.placa_vehiculo,
      infraccion_id: params.infraccion_id,
      page: params.page,
      limit: params.limit,
    });

    const response = await fetch(`${API_URL}/finanzas/historial${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwFinanzasError(result, 'No se pudo consultar el historial.');
    }

    const body = result as ApiSuccessBody<RawListData | Partial<LineaCaptura>[]>;
    return normalizeListData(body?.data);
  },
};
