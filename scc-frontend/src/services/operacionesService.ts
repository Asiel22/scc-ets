// src/services/operacionesService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

export type ChecklistCristales = 'sin_danos' | 'danados' | 'no_aplica';
export type ChecklistCarroceria = 'sin_danos' | 'danada' | 'no_aplica';
export type ChecklistLuces = 'funcionando' | 'danadas' | 'no_aplica';

export interface ChecklistVehiculo {
  cristales: ChecklistCristales;
  carroceria: ChecklistCarroceria;
  luces: ChecklistLuces;
  objetos_visibles: string;
  observaciones?: string;
}

export interface CorralonRecomendado {
  id: string;
  nombre: string;
  capacidad_disponible: number;
  distancia_km: number;
}

export interface SolicitudGruaPendiente {
  solicitud_id: string;
  infraccion_id: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  estatus_infraccion: string;
  estatus_solicitud: string;
  prioridad: number;
  created_at: string;
  corralon_recomendado?: CorralonRecomendado | null;
}

export interface TrasladoActivoGrua {
  solicitud_id: string;
  infraccion_id: string;
  folio_corto: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  estatus_infraccion: string;
  estatus_solicitud: string;
  prioridad: number;
  operador_placa: string;
  created_at: string;
  updated_at: string;
  corralon_recomendado?: CorralonRecomendado | null;
}

export interface Corralon {
  id: string;
  nombre: string;
  capacidad_maxima: number;
  ocupacion_actual: number;
  capacidad_disponible: number;
  porcentaje_ocupacion: number;
  distancia_km?: number | null;
  sugerido?: boolean;
  latitud?: number | string | null;
  longitud?: number | string | null;
}

export interface ListarCorralonesParams {
  latitud?: string | number;
  longitud?: string | number;
}

export interface IngresoDeposito {
  id: string;
  folio_ingreso: string;
  infraccion_id: string;
  placa_vehiculo: string | null;
  corralon_id: string;
  corralon_nombre: string | null;
  fecha_ingreso: string;
  fecha_salida: string | null;
  activo: boolean;
}

/** Vehículo en traslado listo para ingreso a depósito (HU014). */
export interface PendienteIngresoDeposito {
  infraccion_id: string;
  folio_corto: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  estatus: string;
  latitud: string | null;
  longitud: string | null;
  direccion_formateada: string | null;
  created_at: string;
  updated_at: string;
}

export interface IniciarTrasladoPayload {
  checklist: ChecklistVehiculo;
}

export interface CrearIngresoDepositoPayload {
  infraccion_id: string;
  corralon_id: string;
  estado_vehiculo: ChecklistVehiculo;
}

export interface RegistrarEgresoPayload {
  motivo_egreso?: string;
}

export interface CrearIngresoDepositoIngreso {
  id: string;
  folio_ingreso: string;
  infraccion_id: string;
  corralon_id: string;
  created_at: string;
}

export interface CrearIngresoDepositoInfraccion {
  id: string;
  estatus: string;
}

export interface CrearIngresoDepositoCorralon {
  id: string;
  ocupacion_actual?: number;
  nombre?: string | null;
}

export interface CrearIngresoDepositoResult {
  message?: string;
  ingreso: CrearIngresoDepositoIngreso;
  infraccion?: CrearIngresoDepositoInfraccion;
  corralon?: CrearIngresoDepositoCorralon;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
  message?: string;
  details?: OperadorGruaOcupadoDetails;
}

interface OperadorGruaOcupadoDetails {
  infraccion_id?: string;
  placa_vehiculo?: string;
  folio_corto?: string;
}

interface ApiSuccessBody<T> {
  success?: boolean;
  data?: T;
  error?: string;
  code?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_STATUS:
    'La infracción no está en un estatus válido para esta operación.',
  CORRALON_SIN_CAPACIDAD:
    'Este corralón ya no tiene espacios disponibles. Selecciona otro.',
  INGRESO_DUPLICADO:
    'Este vehículo ya tiene un ingreso activo registrado.',
  EGRESO_YA_REGISTRADO: 'El egreso de este ingreso ya fue registrado.',
  VALIDATION_ERROR: 'Datos inválidos. Revisa los campos e intenta de nuevo.',
};

function requireToken(): string {
  const token = authService.getToken();
  if (!token) {
    throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
  }
  return token;
}

function formatOperadorGruaOcupadoMessage(
  details?: OperadorGruaOcupadoDetails,
): string {
  const base =
    'Ya tienes un traslado activo. Debes ingresar ese vehículo a depósito antes de iniciar otro.';
  const placa = details?.placa_vehiculo?.trim();
  const folio = details?.folio_corto?.trim();

  if (placa && folio) {
    return `${base} Traslado activo: ${placa} (#${folio.toUpperCase()}).`;
  }
  if (placa) {
    return `${base} Traslado activo: ${placa}.`;
  }
  if (folio) {
    return `${base} Traslado activo: (#${folio.toUpperCase()}).`;
  }

  return base;
}

function throwOperacionesError(
  result: ApiErrorBody | null,
  fallback: string,
): never {
  const code = result?.code;
  if (code === 'OPERADOR_GRUA_OCUPADO') {
    throw new Error(formatOperadorGruaOcupadoMessage(result?.details));
  }
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || result?.message || fallback);
}

function normalizeCorralonRecomendado(
  raw: Partial<CorralonRecomendado> | null | undefined,
): CorralonRecomendado | null {
  if (!raw?.id) return null;

  return {
    id: raw.id,
    nombre: raw.nombre ?? 'Sin nombre',
    capacidad_disponible: raw.capacidad_disponible ?? 0,
    distancia_km: raw.distancia_km ?? 0,
  };
}

function normalizeSolicitud(raw: Partial<SolicitudGruaPendiente>): SolicitudGruaPendiente {
  return {
    solicitud_id: raw.solicitud_id ?? '',
    infraccion_id: raw.infraccion_id ?? '',
    placa_vehiculo: raw.placa_vehiculo ?? '',
    motivo: raw.motivo ?? '',
    edad_conductor: raw.edad_conductor ?? null,
    latitud: String(raw.latitud ?? ''),
    longitud: String(raw.longitud ?? ''),
    direccion_formateada: raw.direccion_formateada ?? null,
    estatus_infraccion: raw.estatus_infraccion ?? 'esperando_grua',
    estatus_solicitud: raw.estatus_solicitud ?? 'pendiente',
    prioridad: raw.prioridad ?? 0,
    created_at: raw.created_at ?? '',
    corralon_recomendado: normalizeCorralonRecomendado(raw.corralon_recomendado),
  };
}

function normalizeTrasladoActivo(raw: Partial<TrasladoActivoGrua>): TrasladoActivoGrua {
  const infraccionId = raw.infraccion_id ?? '';
  return {
    solicitud_id: raw.solicitud_id ?? '',
    infraccion_id: infraccionId,
    folio_corto:
      raw.folio_corto ?? infraccionId.slice(0, 8).toUpperCase(),
    placa_vehiculo: raw.placa_vehiculo ?? '',
    motivo: raw.motivo ?? '',
    edad_conductor: raw.edad_conductor ?? null,
    latitud: String(raw.latitud ?? ''),
    longitud: String(raw.longitud ?? ''),
    direccion_formateada: raw.direccion_formateada ?? null,
    estatus_infraccion: raw.estatus_infraccion ?? 'en_traslado',
    estatus_solicitud: raw.estatus_solicitud ?? 'en_curso',
    prioridad: raw.prioridad ?? 0,
    operador_placa: raw.operador_placa ?? '',
    created_at: raw.created_at ?? '',
    updated_at: raw.updated_at ?? raw.created_at ?? '',
    corralon_recomendado: normalizeCorralonRecomendado(raw.corralon_recomendado),
  };
}

function normalizeCorralon(raw: Partial<Corralon> & { corralon_id?: string }): Corralon {
  const capacidadMaxima = raw.capacidad_maxima ?? 0;
  const ocupacionActual = raw.ocupacion_actual ?? 0;
  const capacidadDisponible =
    raw.capacidad_disponible ?? Math.max(capacidadMaxima - ocupacionActual, 0);
  const porcentajeOcupacion =
    raw.porcentaje_ocupacion ??
    (capacidadMaxima > 0
      ? Math.round((ocupacionActual / capacidadMaxima) * 100)
      : 0);

  return {
    id: raw.id ?? raw.corralon_id ?? '',
    nombre: raw.nombre ?? 'Sin nombre',
    capacidad_maxima: capacidadMaxima,
    ocupacion_actual: ocupacionActual,
    capacidad_disponible: capacidadDisponible,
    porcentaje_ocupacion: porcentajeOcupacion,
    distancia_km: raw.distancia_km ?? null,
    sugerido: Boolean(raw.sugerido),
    latitud: raw.latitud ?? null,
    longitud: raw.longitud ?? null,
  };
}

function normalizeIngreso(
  raw: Partial<IngresoDeposito> & { ingreso_id?: string },
): IngresoDeposito {
  return {
    id: raw.id ?? raw.ingreso_id ?? '',
    folio_ingreso: raw.folio_ingreso ?? '',
    infraccion_id: raw.infraccion_id ?? '',
    placa_vehiculo: raw.placa_vehiculo ?? null,
    corralon_id: raw.corralon_id ?? '',
    corralon_nombre: raw.corralon_nombre ?? null,
    fecha_ingreso: raw.fecha_ingreso ?? '',
    fecha_salida: raw.fecha_salida ?? null,
    activo: raw.activo ?? raw.fecha_salida == null,
  };
}

function normalizePendienteIngreso(
  raw: Partial<PendienteIngresoDeposito>,
): PendienteIngresoDeposito {
  return {
    infraccion_id: raw.infraccion_id ?? '',
    folio_corto: raw.folio_corto ?? raw.infraccion_id?.slice(0, 8).toUpperCase() ?? '',
    placa_vehiculo: raw.placa_vehiculo ?? '',
    motivo: raw.motivo ?? '',
    edad_conductor: raw.edad_conductor ?? null,
    estatus: raw.estatus ?? 'en_traslado',
    latitud: raw.latitud ?? null,
    longitud: raw.longitud ?? null,
    direccion_formateada: raw.direccion_formateada ?? null,
    created_at: raw.created_at ?? '',
    updated_at: raw.updated_at ?? raw.created_at ?? '',
  };
}

async function parseJsonResponse(response: Response): Promise<ApiErrorBody | null> {
  return (await response.json().catch(() => null)) as ApiErrorBody | null;
}

interface RawCrearIngresoDepositoData {
  ingreso?: Partial<CrearIngresoDepositoIngreso>;
  infraccion?: Partial<CrearIngresoDepositoInfraccion>;
  corralon?: Partial<CrearIngresoDepositoCorralon> & { corralon_nombre?: string | null };
  folio_ingreso?: string;
  infraccion_id?: string;
  corralon_id?: string;
  corralon_nombre?: string | null;
}

function normalizeCrearIngresoDepositoResult(
  raw: RawCrearIngresoDepositoData | null | undefined,
  payload: CrearIngresoDepositoPayload,
  message?: string,
): CrearIngresoDepositoResult {
  const ingresoRaw = raw?.ingreso;

  return {
    message,
    ingreso: {
      id: ingresoRaw?.id ?? '',
      folio_ingreso: ingresoRaw?.folio_ingreso ?? raw?.folio_ingreso ?? '',
      infraccion_id:
        ingresoRaw?.infraccion_id ??
        raw?.infraccion_id ??
        raw?.infraccion?.id ??
        payload.infraccion_id,
      corralon_id:
        ingresoRaw?.corralon_id ??
        raw?.corralon_id ??
        raw?.corralon?.id ??
        payload.corralon_id,
      created_at: ingresoRaw?.created_at ?? '',
    },
    infraccion: raw?.infraccion?.id
      ? {
          id: raw.infraccion.id,
          estatus: raw.infraccion.estatus ?? 'en_deposito',
        }
      : undefined,
    corralon: raw?.corralon?.id
      ? {
          id: raw.corralon.id,
          ocupacion_actual: raw.corralon.ocupacion_actual,
          nombre: raw.corralon.nombre ?? raw.corralon.corralon_nombre ?? null,
        }
      : undefined,
  };
}

export const operacionesService = {
  /** HU012: solicitudes de grúa pendientes de atención. */
  listarSolicitudesGruaPendientes: async (): Promise<SolicitudGruaPendiente[]> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/operaciones/grua/pendientes`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(
        result,
        'No se pudieron cargar las solicitudes de grúa.',
      );
    }

    const list = (result as ApiSuccessBody<SolicitudGruaPendiente[]> | null)?.data;
    return Array.isArray(list) ? list.map(normalizeSolicitud) : [];
  },

  /** HU012: traslados activos del operador de grúa. */
  listarTrasladosActivosGrua: async (): Promise<TrasladoActivoGrua[]> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/operaciones/grua/activos`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(result, 'No se pudieron cargar los traslados activos.');
    }

    const list = (result as ApiSuccessBody<TrasladoActivoGrua[]> | null)?.data;
    return Array.isArray(list) ? list.map(normalizeTrasladoActivo) : [];
  },

  /** HU012: inicia traslado con checklist obligatorio. */
  iniciarTraslado: async (
    infraccionId: string,
    checklist: ChecklistVehiculo,
  ): Promise<void> => {
    const token = requireToken();

    const response = await fetch(
      `${API_URL}/operaciones/grua/${infraccionId}/iniciar-traslado`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ checklist } satisfies IniciarTrasladoPayload),
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(result, 'No se pudo iniciar el traslado.');
    }
  },

  /** HU013: capacidad y ocupación de corralones. */
  listarCorralones: async (
    params?: ListarCorralonesParams,
  ): Promise<Corralon[]> => {
    const token = requireToken();
    const query = new URLSearchParams();
    if (params?.latitud !== undefined && String(params.latitud).trim() !== '') {
      query.set('latitud', String(params.latitud));
    }
    if (params?.longitud !== undefined && String(params.longitud).trim() !== '') {
      query.set('longitud', String(params.longitud));
    }
    const suffix = query.toString() ? `?${query.toString()}` : '';

    const response = await fetch(`${API_URL}/operaciones/corralones${suffix}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(result, 'No se pudieron cargar los corralones.');
    }

    const list = (result as ApiSuccessBody<Corralon[]> | null)?.data;
    return Array.isArray(list) ? list.map(normalizeCorralon) : [];
  },

  /** HU014: vehículos en traslado pendientes de ingreso a depósito. */
  listarPendientesIngresoDeposito: async (): Promise<PendienteIngresoDeposito[]> => {
    const token = requireToken();

    const response = await fetch(
      `${API_URL}/operaciones/deposito/pendientes-ingreso`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(
        result,
        'No se pudieron cargar los vehículos pendientes de ingreso.',
      );
    }

    const list = (result as ApiSuccessBody<PendienteIngresoDeposito[]> | null)?.data;
    return Array.isArray(list) ? list.map(normalizePendienteIngreso) : [];
  },

  /** HU014: registra ingreso a depósito. */
  crearIngresoDeposito: async (
    payload: CrearIngresoDepositoPayload,
  ): Promise<CrearIngresoDepositoResult> => {
    const token = requireToken();

    const response = await fetch(`${API_URL}/operaciones/deposito/ingresos`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(result, 'No se pudo registrar el ingreso.');
    }

    const body = result as ApiSuccessBody<RawCrearIngresoDepositoData> & {
      message?: string;
    };

    return normalizeCrearIngresoDepositoResult(
      body?.data,
      payload,
      body?.message,
    );
  },

  /** HU015: lista ingresos de depósito, opcionalmente solo activos. */
  listarIngresosDeposito: async (
    activos?: boolean,
  ): Promise<IngresoDeposito[]> => {
    const token = requireToken();
    const query =
      activos === undefined ? '' : `?activos=${activos ? 'true' : 'false'}`;

    const response = await fetch(
      `${API_URL}/operaciones/deposito/ingresos${query}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    const result = await parseJsonResponse(response);

    if (!response.ok) {
      throwOperacionesError(result, 'No se pudieron cargar los ingresos.');
    }

    const list = (result as ApiSuccessBody<IngresoDeposito[]> | null)?.data;
    return Array.isArray(list) ? list.map(normalizeIngreso) : [];
  },

  /** HU015: registra egreso de un ingreso activo. */
  registrarEgreso: async (
    ingresoId: string,
    payload: RegistrarEgresoPayload = {},
  ): Promise<void> => {
    const token = requireToken();

    const body: RegistrarEgresoPayload = {};
    if (payload.motivo_egreso?.trim()) {
      body.motivo_egreso = payload.motivo_egreso.trim();
    }

    const response = await fetch(
      `${API_URL}/operaciones/deposito/${ingresoId}/egreso`,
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
      throwOperacionesError(result, 'No se pudo registrar el egreso.');
    }
  },
};
