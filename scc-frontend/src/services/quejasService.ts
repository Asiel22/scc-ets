// src/services/quejasService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

export type QuejaTipo = 'general' | 'infraccion';
export type QuejaEstatus = 'recibida' | 'en_revision' | 'resuelta';

export interface Queja {
  id: string;
  tipo: QuejaTipo;
  infraccion_id: string | null;
  folio_infraccion: string | null;
  placa_vehiculo: string | null;
  motivo_queja: string;
  estatus: QuejaEstatus;
  respuesta_admin: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrearQuejaPayload {
  tipo: QuejaTipo;
  referencia_infraccion?: string;
  placa_vehiculo?: string;
  motivo_queja: string;
}

export interface ActualizarEstatusQuejaPayload {
  estatus: 'en_revision' | 'resuelta';
  respuesta_admin?: string;
}

export interface ListarQuejasParams {
  estatus?: string;
  page?: number;
  limit?: number;
}

export interface QuejasPagination {
  page: number;
  limit: number;
  total: number;
  total_pages?: number;
}

export interface ListarQuejasResponse {
  items: Queja[];
  pagination?: QuejasPagination;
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
  items?: Partial<Queja>[];
  pagination?: Partial<QuejasPagination>;
}

const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_ERROR: 'Datos inválidos.',
  INFRACCION_NOT_FOUND: 'No encontramos una infracción con esa referencia.',
  PLACA_NO_COINCIDE: 'La placa no coincide con la infracción indicada.',
  FOLIO_AMBIGUO:
    'El folio corto coincide con más de una infracción. Agrega la placa del vehículo.',
  QUEJA_NOT_FOUND: 'No encontramos una queja con ese identificador.',
  INVALID_STATUS: 'La queja no puede cambiar a ese estado.',
  FORBIDDEN: 'No cuentas con permisos para esta acción.',
};

function requireToken(): string {
  const token = authService.getToken();
  if (!token) {
    throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
  }
  return token;
}

function throwQuejasError(result: ApiErrorBody | null, fallback: string): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizeReferenciaInfraccion(value: string): string {
  return value.replace(/#/g, '').replace(/\s+/g, '').trim();
}

function normalizePlaca(value: string): string {
  return value.replace(/\s+/g, '').trim().toUpperCase();
}

function normalizeQueja(raw: Partial<Queja> | null | undefined): Queja {
  return {
    id: raw?.id ?? '',
    tipo: (raw?.tipo ?? 'general') as QuejaTipo,
    infraccion_id: raw?.infraccion_id ?? null,
    folio_infraccion: raw?.folio_infraccion ?? null,
    placa_vehiculo: raw?.placa_vehiculo ?? null,
    motivo_queja: raw?.motivo_queja ?? '',
    estatus: (raw?.estatus ?? 'recibida') as QuejaEstatus,
    respuesta_admin: raw?.respuesta_admin ?? null,
    created_at: raw?.created_at ?? '',
    updated_at: raw?.updated_at ?? raw?.created_at ?? '',
  };
}

function normalizeListData(
  raw: RawListData | Partial<Queja>[] | null | undefined,
): ListarQuejasResponse {
  if (Array.isArray(raw)) {
    return { items: raw.map(normalizeQueja) };
  }

  const items = (raw?.items ?? []).map(normalizeQueja);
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

function buildListQuery(params: ListarQuejasParams): string {
  const query = new URLSearchParams();
  if (params.estatus?.trim()) query.set('estatus', params.estatus.trim());
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  const suffix = query.toString();
  return suffix ? `?${suffix}` : '';
}

function buildCrearQuejaBody(payload: CrearQuejaPayload): Record<string, string> {
  const body: Record<string, string> = {
    tipo: payload.tipo,
    motivo_queja: payload.motivo_queja.trim(),
  };

  if (payload.placa_vehiculo?.trim()) {
    body.placa_vehiculo = normalizePlaca(payload.placa_vehiculo);
  }

  if (payload.tipo === 'infraccion') {
    body.referencia_infraccion = normalizeReferenciaInfraccion(
      payload.referencia_infraccion ?? '',
    );
  }

  return body;
}

function buildActualizarEstatusBody(
  payload: ActualizarEstatusQuejaPayload,
): ActualizarEstatusQuejaPayload {
  const body: ActualizarEstatusQuejaPayload = {
    estatus: payload.estatus,
  };

  if (payload.estatus === 'resuelta' && payload.respuesta_admin?.trim()) {
    body.respuesta_admin = payload.respuesta_admin.trim();
  }

  return body;
}

async function parseJsonResponse(response: Response): Promise<ApiErrorBody | null> {
  return (await response.json().catch(() => null)) as ApiErrorBody | null;
}

export const quejasService = {
  /** HU019: registro público de queja ciudadana. */
  crearQueja: async (payload: CrearQuejaPayload): Promise<Queja> => {
    const response = await fetch(`${API_URL}/quejas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildCrearQuejaBody(payload)),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwQuejasError(result, 'No se pudo registrar la queja.');
    }

    const apiResult = result as ApiSuccessBody<Partial<Queja>>;
    const queja = normalizeQueja(apiResult?.data);

    if (!queja.id) {
      throw new Error('La queja se registró, pero no se recibió el identificador.');
    }

    return queja;
  },

  /** HU019: consulta pública de seguimiento por ID. */
  consultarQueja: async (id: string): Promise<Queja> => {
    const response = await fetch(`${API_URL}/quejas/${id.trim()}`, {
      method: 'GET',
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwQuejasError(result, 'No se pudo consultar la queja.');
    }

    const apiResult = result as ApiSuccessBody<Partial<Queja>>;
    const queja = normalizeQueja(apiResult?.data);

    if (!queja.id) {
      throw new Error('No se recibió información de la queja.');
    }

    return queja;
  },

  /** HU019: listado admin con filtros opcionales. */
  listarQuejas: async (params: ListarQuejasParams = {}): Promise<ListarQuejasResponse> => {
    const token = requireToken();
    const query = buildListQuery(params);

    const response = await fetch(`${API_URL}/quejas${query}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwQuejasError(result, 'No se pudieron cargar las quejas.');
    }

    const body = result as ApiSuccessBody<RawListData | Partial<Queja>[]>;
    return normalizeListData(body?.data);
  },

  /** HU019: actualiza estatus de queja (admin). */
  actualizarEstatusQueja: async (
    id: string,
    payload: ActualizarEstatusQuejaPayload,
  ): Promise<Queja> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/quejas/${id}/estatus`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(buildActualizarEstatusBody(payload)),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwQuejasError(result, 'No se pudo actualizar el estatus de la queja.');
    }

    const body = result as ApiSuccessBody<Partial<Queja>>;
    const queja = normalizeQueja(body?.data);

    if (!queja.id) {
      throw new Error('El estatus se actualizó, pero no se recibió el registro.');
    }

    return queja;
  },
};

export { normalizeReferenciaInfraccion, normalizePlaca };
