// src/services/ciudadanoService.ts

import { normalizePlaca } from '@/services/quejasService';
import type { LineaCapturaEstatus } from '@/services/finanzasService';

import { API_URL } from '@/config/api';

export interface CiudadanoPagoResumen {
  linea_captura: string | null;
  monto: number | null;
  estatus: LineaCapturaEstatus | null;
  fecha_vencimiento: string | null;
  pagada_at: string | null;
  referencia_pago: string | null;
}

export interface CiudadanoInfraccion {
  folio_ciudadano: string;
  motivo: string;
  estatus: string;
  fecha: string;
  ubicacion: string | null;
  pago: CiudadanoPagoResumen | null;
  nueva?: boolean;
}

export interface CiudadanoNotificacionesResumen {
  total_no_vistas: number;
}

export interface NotificacionCiudadana {
  id: string;
  mensaje: string;
  folio_ciudadano: string | null;
  motivo: string | null;
  fecha: string;
  vista: boolean;
}

export interface ListarNotificacionesParams {
  solo_no_vistas?: boolean;
  limit?: number;
}

export interface NotificacionesCiudadanasResponse {
  placa: string;
  total_no_vistas: number;
  items: NotificacionCiudadana[];
}

export interface MarcarNotificacionesVistasResponse {
  message?: string;
  marcadas: number;
}

export interface CiudadanoConsultaPlacaParams {
  page?: number;
  limit?: number;
}

export interface CiudadanoConsultaPlacaResponse {
  placa: string;
  total: number;
  infracciones: CiudadanoInfraccion[];
  notificaciones?: CiudadanoNotificacionesResumen;
}

export interface CrearLineaCiudadanaPayload {
  folio_ciudadano: string;
  monto: number;
  dias_vigencia: number;
}

export interface CrearLineaCiudadanaResponse {
  message?: string;
  linea_captura: string;
  monto: number;
  estatus: LineaCapturaEstatus;
  fecha_vencimiento: string;
  idempotente: boolean;
}

export type CiudadanoQuejaTipo = 'general' | 'infraccion';

export interface CrearQuejaCiudadanaPayload {
  tipo: CiudadanoQuejaTipo;
  folio_ciudadano?: string;
  motivo_queja: string;
}

export interface CrearQuejaCiudadanaResponse {
  id: string;
  tipo: CiudadanoQuejaTipo;
  folio_ciudadano: string | null;
  motivo_queja: string;
  estatus: string;
  created_at: string;
}

export interface PagarLineaDemoPayload {
  referencia_pago?: string;
}

export interface PagarLineaDemoResponse {
  message?: string;
  linea_captura: string;
  estatus: LineaCapturaEstatus;
  pagada_at: string | null;
  referencia_pago: string | null;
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

interface RawPagoResumen {
  linea_captura?: string | null;
  monto?: number | null;
  estatus?: string | null;
  fecha_vencimiento?: string | null;
  pagada_at?: string | null;
  referencia_pago?: string | null;
}

interface RawInfraccion {
  folio_ciudadano?: string;
  motivo?: string;
  estatus?: string;
  fecha?: string;
  created_at?: string;
  ubicacion?: string | null;
  pago?: RawPagoResumen | null;
  nueva?: boolean;
}

interface RawNotificacion {
  id?: string;
  mensaje?: string;
  folio_ciudadano?: string | null;
  motivo?: string | null;
  fecha?: string;
  created_at?: string;
  vista?: boolean;
}

interface RawNotificacionesData {
  placa?: string;
  total_no_vistas?: number;
  items?: RawNotificacion[];
  notificaciones?: RawNotificacion[];
}

interface RawConsultaData {
  placa?: string;
  total?: number;
  infracciones?: RawInfraccion[];
  items?: RawInfraccion[];
  notificaciones?: { total_no_vistas?: number };
}

interface RawLineaData {
  linea?: RawPagoResumen & { linea_captura?: string };
  linea_captura?: string;
  monto?: number;
  estatus?: string;
  fecha_vencimiento?: string;
  idempotente?: boolean;
}

interface RawQuejaData {
  id?: string;
  tipo?: string;
  folio_ciudadano?: string | null;
  motivo_queja?: string;
  estatus?: string;
  created_at?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Datos inválidos.',
  INFRACCION_NOT_FOUND: 'No encontramos la infracción.',
  PLACA_NO_COINCIDE: 'La placa no coincide con la infracción indicada.',
  FOLIO_AMBIGUO:
    'El folio coincide con más de una infracción. Intenta de nuevo desde tu placa.',
  LINEA_NOT_FOUND: 'No encontramos la línea de captura.',
  INVALID_STATUS: 'La línea no puede generarse en su estado actual.',
  FORBIDDEN: 'No cuentas con permisos para esta acción.',
  VEHICULO_NOT_FOUND: 'No encontramos infracciones para esta placa.',
  RATE_LIMIT: 'Demasiadas consultas. Espera un momento e intenta de nuevo.',
};

function throwCiudadanoError(result: ApiErrorBody | null, fallback: string): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizePagoResumen(
  raw: RawPagoResumen | null | undefined,
): CiudadanoPagoResumen | null {
  if (!raw) return null;

  const hasLinea = Boolean(raw.linea_captura?.trim());
  if (
    !hasLinea &&
    raw.monto == null &&
    !raw.estatus &&
    !raw.fecha_vencimiento &&
    !raw.pagada_at &&
    !raw.referencia_pago
  ) {
    return null;
  }

  return {
    linea_captura: raw.linea_captura?.trim() || null,
    monto: raw.monto != null ? Number(raw.monto) : null,
    estatus: raw.estatus ? (raw.estatus as LineaCapturaEstatus) : null,
    fecha_vencimiento: raw.fecha_vencimiento ?? null,
    pagada_at: raw.pagada_at ?? null,
    referencia_pago: raw.referencia_pago ?? null,
  };
}

function normalizeInfraccion(raw: RawInfraccion): CiudadanoInfraccion {
  return {
    folio_ciudadano: raw.folio_ciudadano ?? '',
    motivo: raw.motivo ?? '',
    estatus: raw.estatus ?? '',
    fecha: raw.fecha ?? raw.created_at ?? '',
    ubicacion: raw.ubicacion ?? null,
    pago: normalizePagoResumen(raw.pago),
    nueva: raw.nueva === true,
  };
}

function normalizeNotificacion(raw: RawNotificacion): NotificacionCiudadana {
  return {
    id: raw.id ?? '',
    mensaje: raw.mensaje ?? '',
    folio_ciudadano: raw.folio_ciudadano ?? null,
    motivo: raw.motivo ?? null,
    fecha: raw.fecha ?? raw.created_at ?? '',
    vista: Boolean(raw.vista),
  };
}

function buildQuery(
  params: Record<string, string | number | boolean | undefined>,
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (typeof value === 'boolean') {
      query.set(key, value ? 'true' : 'false');
      continue;
    }
    const text = String(value).trim();
    if (text !== '') query.set(key, text);
  }
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

function buildConsultaQuery(params: CiudadanoConsultaPlacaParams): string {
  return buildQuery({
    page: params.page,
    limit: params.limit,
  });
}

function encodePlaca(placa: string): string {
  return encodeURIComponent(normalizePlaca(placa));
}

async function parseJsonResponse(response: Response): Promise<ApiErrorBody | null> {
  return (await response.json().catch(() => null)) as ApiErrorBody | null;
}

function normalizeLineaResponse(
  raw: RawLineaData | null | undefined,
  message?: string,
): CrearLineaCiudadanaResponse {
  const linea = raw?.linea ?? raw;
  const lineaCaptura = linea?.linea_captura?.trim() ?? '';

  if (!lineaCaptura) {
    throw new Error('La línea se generó, pero no se recibió el registro.');
  }

  return {
    message,
    linea_captura: lineaCaptura,
    monto: Number(linea?.monto ?? 0),
    estatus: (linea?.estatus ?? 'pendiente') as LineaCapturaEstatus,
    fecha_vencimiento: linea?.fecha_vencimiento ?? '',
    idempotente: Boolean(raw?.idempotente),
  };
}

function normalizeQuejaResponse(raw: RawQuejaData | null | undefined): CrearQuejaCiudadanaResponse {
  const id = raw?.id?.trim() ?? '';
  if (!id) {
    throw new Error('La queja se registró, pero no se recibió el identificador.');
  }

  return {
    id,
    tipo: (raw?.tipo ?? 'general') as CiudadanoQuejaTipo,
    folio_ciudadano: raw?.folio_ciudadano ?? null,
    motivo_queja: raw?.motivo_queja ?? '',
    estatus: raw?.estatus ?? 'recibida',
    created_at: raw?.created_at ?? '',
  };
}

function normalizePagoDemoResponse(
  raw: RawPagoResumen | null | undefined,
  message?: string,
): PagarLineaDemoResponse {
  const lineaCaptura = raw?.linea_captura?.trim() ?? '';
  if (!lineaCaptura) {
    throw new Error('El pago se registró, pero no se recibió la línea actualizada.');
  }

  return {
    message,
    linea_captura: lineaCaptura,
    estatus: (raw?.estatus ?? 'pagada') as LineaCapturaEstatus,
    pagada_at: raw?.pagada_at ?? null,
    referencia_pago: raw?.referencia_pago ?? null,
  };
}

export const ciudadanoService = {
  /** Consulta infracciones públicas por placa (sin auth). */
  consultarInfraccionesPorPlaca: async (
    placa: string,
    params: CiudadanoConsultaPlacaParams = {},
  ): Promise<CiudadanoConsultaPlacaResponse> => {
    const encoded = encodePlaca(placa);
    const query = buildConsultaQuery(params);

    const response = await fetch(
      `${API_URL}/ciudadano/vehiculos/${encoded}/infracciones${query}`,
      { method: 'GET' },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudieron consultar las infracciones.');
    }

    const body = result as ApiSuccessBody<RawConsultaData>;
    const raw = body?.data;
    const items = raw?.infracciones ?? raw?.items ?? [];

    return {
      placa: raw?.placa ?? normalizePlaca(placa),
      total: raw?.total ?? items.length,
      infracciones: items.map(normalizeInfraccion).filter((item) => item.folio_ciudadano),
      notificaciones: raw?.notificaciones
        ? { total_no_vistas: raw.notificaciones.total_no_vistas ?? 0 }
        : undefined,
    };
  },

  /** HU020: lista notificaciones ciudadanas por placa (sin auth). */
  listarNotificacionesPorPlaca: async (
    placa: string,
    params: ListarNotificacionesParams = {},
  ): Promise<NotificacionesCiudadanasResponse> => {
    const encoded = encodePlaca(placa);
    const query = buildQuery({
      solo_no_vistas: params.solo_no_vistas,
      limit: params.limit,
    });

    const response = await fetch(
      `${API_URL}/ciudadano/vehiculos/${encoded}/notificaciones${query}`,
      { method: 'GET' },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudieron cargar las notificaciones.');
    }

    const body = result as ApiSuccessBody<RawNotificacionesData>;
    const raw = body?.data;
    const items = (raw?.items ?? raw?.notificaciones ?? [])
      .map(normalizeNotificacion)
      .filter((item) => item.id);

    return {
      placa: raw?.placa ?? normalizePlaca(placa),
      total_no_vistas: raw?.total_no_vistas ?? items.filter((n) => !n.vista).length,
      items,
    };
  },

  /** HU020: marca notificaciones como vistas (sin auth). */
  marcarNotificacionesVistas: async (
    placa: string,
    ids?: string[],
  ): Promise<MarcarNotificacionesVistasResponse> => {
    const encoded = encodePlaca(placa);
    const body: { ids?: string[] } = {};

    if (ids?.length) {
      body.ids = ids.map((id) => id.trim()).filter(Boolean);
    }

    const response = await fetch(
      `${API_URL}/ciudadano/vehiculos/${encoded}/notificaciones/marcar-vistas`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudieron marcar las notificaciones.');
    }

    const apiResult = result as ApiSuccessBody<{ marcadas?: number }>;
    return {
      message: apiResult?.message,
      marcadas: apiResult?.data?.marcadas ?? ids?.length ?? 0,
    };
  },

  /** Genera línea de captura ciudadana por placa (sin auth). */
  generarLineaPorPlaca: async (
    placa: string,
    payload: CrearLineaCiudadanaPayload,
  ): Promise<CrearLineaCiudadanaResponse> => {
    const encoded = encodePlaca(placa);

    const response = await fetch(
      `${API_URL}/ciudadano/vehiculos/${encoded}/lineas-captura`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folio_ciudadano: payload.folio_ciudadano.trim(),
          monto: payload.monto,
          dias_vigencia: payload.dias_vigencia,
        }),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudo generar la línea de captura.');
    }

    const body = result as ApiSuccessBody<RawLineaData>;
    return normalizeLineaResponse(body?.data, body?.message);
  },

  /** Registra queja ciudadana por placa (sin auth). */
  crearQuejaPorPlaca: async (
    placa: string,
    payload: CrearQuejaCiudadanaPayload,
  ): Promise<CrearQuejaCiudadanaResponse> => {
    const encoded = encodePlaca(placa);
    const body: Record<string, string> = {
      tipo: payload.tipo,
      motivo_queja: payload.motivo_queja.trim(),
    };

    if (payload.tipo === 'infraccion' && payload.folio_ciudadano?.trim()) {
      body.folio_ciudadano = payload.folio_ciudadano.trim();
    }

    const response = await fetch(`${API_URL}/ciudadano/vehiculos/${encoded}/quejas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudo registrar la queja.');
    }

    const apiResult = result as ApiSuccessBody<RawQuejaData>;
    return normalizeQuejaResponse(apiResult?.data);
  },

  /** Simula pago ciudadano de línea de captura (sin auth, demo ETS). */
  pagarLineaDemoCiudadano: async (
    linea: string,
    payload: PagarLineaDemoPayload = {},
  ): Promise<PagarLineaDemoResponse> => {
    const encoded = encodeURIComponent(linea.trim());
    const body: PagarLineaDemoPayload = {};

    if (payload.referencia_pago?.trim()) {
      body.referencia_pago = payload.referencia_pago.trim();
    }

    const response = await fetch(
      `${API_URL}/ciudadano/lineas-captura/${encoded}/pago-demo`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwCiudadanoError(result, 'No se pudo registrar el pago demo.');
    }

    const apiResult = result as ApiSuccessBody<RawPagoResumen & { linea?: RawPagoResumen }>;
    const raw = apiResult?.data?.linea ?? apiResult?.data;
    return normalizePagoDemoResponse(raw, apiResult?.message);
  },
};

export { normalizePlaca };
