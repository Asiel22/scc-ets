// src/services/medioAmbienteService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

export type SolicitudApoyoEstatus = 'pendiente' | 'en_camino' | 'completada';

export interface SolicitudApoyo {
  id: string;
  oficial_solicitante_placa: string;
  oficial_asignado_placa: string | null;
  latitud: string;
  longitud: string;
  estatus: SolicitudApoyoEstatus;
  created_at: string;
}

export interface CrearSolicitudApoyoPayload {
  latitud: number;
  longitud: number;
}

export interface SolicitudesApoyoPagination {
  page: number;
  limit: number;
  total: number;
  total_pages?: number;
}

export interface SolicitudesApoyoResponse {
  items: SolicitudApoyo[];
  pagination?: SolicitudesApoyoPagination;
}

export interface CrearSolicitudApoyoResult {
  message: string;
  solicitud?: SolicitudApoyo;
}

export interface ApoyoNotificacion {
  tipo?: string;
  mensaje?: string;
  destinatario_placa?: string;
}

export interface ApoyoRuta {
  destino_latitud?: string;
  destino_longitud?: string;
}

export interface AtenderSolicitudApoyoResponse {
  message?: string;
  solicitud?: SolicitudApoyo;
  ruta?: ApoyoRuta;
  notificacion?: ApoyoNotificacion;
}

export interface ListarSolicitudesApoyoParams {
  estatus?: string;
  page?: number;
  limit?: number;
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
  items?: Partial<SolicitudApoyo>[];
  pagination?: Partial<SolicitudesApoyoPagination>;
}

interface RawCrearSolicitudData {
  solicitud?: Partial<SolicitudApoyo>;
}

interface RawAtenderSolicitudData {
  solicitud?: Partial<SolicitudApoyo>;
  ruta?: ApoyoRuta;
  notificacion?: ApoyoNotificacion;
}

interface RawActualizarEstatusData {
  solicitud?: Partial<SolicitudApoyo>;
}

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Datos inválidos.',
  FORBIDDEN: 'No cuentas con permisos para esta acción.',
  SOLICITUD_NOT_FOUND: 'La solicitud ya no existe.',
  INVALID_STATUS: 'La solicitud no puede cambiar a ese estado.',
};

function requireToken(): string {
  const token = authService.getToken();
  if (!token) {
    throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
  }
  return token;
}

function throwMedioAmbienteError(
  result: ApiErrorBody | null,
  fallback: string,
): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizeSolicitud(raw: Partial<SolicitudApoyo>): SolicitudApoyo {
  return {
    id: raw.id ?? '',
    oficial_solicitante_placa: raw.oficial_solicitante_placa ?? '',
    oficial_asignado_placa: raw.oficial_asignado_placa ?? null,
    latitud: String(raw.latitud ?? ''),
    longitud: String(raw.longitud ?? ''),
    estatus: (raw.estatus ?? 'pendiente') as SolicitudApoyoEstatus,
    created_at: raw.created_at ?? '',
  };
}

function normalizeListData(raw: RawListData | Partial<SolicitudApoyo>[] | null | undefined): SolicitudesApoyoResponse {
  if (Array.isArray(raw)) {
    return { items: raw.map(normalizeSolicitud) };
  }

  const items = (raw?.items ?? []).map(normalizeSolicitud);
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

function buildListQuery(params: ListarSolicitudesApoyoParams): string {
  const query = new URLSearchParams();
  if (params.estatus?.trim()) query.set('estatus', params.estatus.trim());
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

async function parseJsonResponse(response: Response): Promise<ApiErrorBody | null> {
  return (await response.json().catch(() => null)) as ApiErrorBody | null;
}

export const medioAmbienteService = {
  /** HU021: crea solicitud de apoyo desde ubicación. */
  crearSolicitudApoyo: async (
    payload: CrearSolicitudApoyoPayload,
  ): Promise<CrearSolicitudApoyoResult> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/medio-ambiente/solicitudes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwMedioAmbienteError(result, 'No se pudo crear la solicitud de apoyo.');
    }

    const body = result as ApiSuccessBody<RawCrearSolicitudData>;
    const solicitudRaw = body?.data?.solicitud;

    return {
      message:
        body?.message ??
        'Tu solicitud de apoyo fue enviada y está en espera de asignación.',
      solicitud: solicitudRaw?.id ? normalizeSolicitud(solicitudRaw) : undefined,
    };
  },

  /** HU021/HU005: lista solicitudes según rol del token. */
  listarSolicitudesApoyo: async (
    params: ListarSolicitudesApoyoParams = {},
  ): Promise<SolicitudesApoyoResponse> => {
    const token = requireToken();
    const query = buildListQuery(params);

    const response = await fetch(`${API_URL}/medio-ambiente/solicitudes${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwMedioAmbienteError(result, 'No se pudieron cargar las solicitudes.');
    }

    const body = result as ApiSuccessBody<RawListData | Partial<SolicitudApoyo>[]>;
    return normalizeListData(body?.data);
  },

  /** HU005: tránsito acepta una solicitud pendiente. */
  atenderSolicitudApoyo: async (id: string): Promise<AtenderSolicitudApoyoResponse> => {
    const token = requireToken();

    const response = await fetch(
      `${API_URL}/medio-ambiente/solicitudes/${id}/atender`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwMedioAmbienteError(result, 'No se pudo aceptar la solicitud.');
    }

    const body = result as ApiSuccessBody<RawAtenderSolicitudData>;
    const solicitudRaw = body?.data?.solicitud;

    return {
      message: body?.message,
      solicitud: solicitudRaw?.id ? normalizeSolicitud(solicitudRaw) : undefined,
      ruta: body?.data?.ruta,
      notificacion: body?.data?.notificacion,
    };
  },

  /** Actualiza estatus de una solicitud (transiciones controladas). */
  actualizarEstatusSolicitudApoyo: async (
    id: string,
    estatus: SolicitudApoyoEstatus,
  ): Promise<SolicitudApoyo> => {
    const token = requireToken();

    const response = await fetch(
      `${API_URL}/medio-ambiente/solicitudes/${id}/estatus`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ estatus }),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwMedioAmbienteError(result, 'No se pudo actualizar el estatus.');
    }

    const body = result as ApiSuccessBody<RawActualizarEstatusData | Partial<SolicitudApoyo>>;
    const raw =
      (body?.data as RawActualizarEstatusData | undefined)?.solicitud ??
      (body?.data as Partial<SolicitudApoyo> | undefined);

    if (!raw?.id) {
      throw new Error('El estatus se actualizó, pero no se recibió el registro.');
    }

    return normalizeSolicitud(raw);
  },
};
