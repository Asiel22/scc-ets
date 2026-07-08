// src/services/adminService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

/** Datos de depósito asociados a una infracción (HU006). */
export interface AdminDeposito {
  folio_ingreso: string;
  corralon_id: string;
  corralon_nombre: string | null;
  fecha_ingreso: string;
  fecha_salida: string | null;
}

/** Infracción devuelta por GET /admin (HU006). */
export interface AdminInfraccion {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: string;
  estado: string;
  created_at: string;
  fecha_hora: string;
  oficial_id: string;
  latitud?: string | number | null;
  longitud?: string | number | null;
  direccion_formateada?: string | null;
  en_deposito: boolean;
  deposito: AdminDeposito | null;
  edad_conductor: number | null;
}

/** Metadatos de paginación del listado admin. */
export interface AdminPagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_next_page: boolean;
  has_previous_page: boolean;
}

/** Filtros aplicados devueltos por el backend (eco de la búsqueda). */
export interface AdminFilters {
  placa_vehiculo?: string | null;
  estatus?: string | null;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
}

/** Parámetros de búsqueda aceptados por GET /admin. */
export interface AdminSearchParams {
  placa_vehiculo?: string;
  estatus?: string;
  fecha_inicio?: string;
  fecha_fin?: string;
  page?: number;
  limit?: number;
}

/** Payload de datos devuelto por buscarInfracciones. */
export interface AdminInfraccionesData {
  items: AdminInfraccion[];
  pagination: AdminPagination;
  filters: AdminFilters;
}

/** Payload permitido para PATCH /admin/:id (HU007). */
export interface ActualizarInfraccionPayload {
  placa_vehiculo?: string;
  motivo?: string;
  estatus?: string;
  motivo_anulacion?: string;
  autorizacion_anulacion?: boolean;
  edad_conductor?: number | null;
}

/** Resumen de KPIs del panel de estadísticas (HU010). */
export interface EstadisticasResumen {
  total_infracciones: number;
  registradas: number;
  esperando_grua: number;
  en_traslado: number;
  en_deposito: number;
  pagadas: number;
  anuladas: number;
  porcentaje_anuladas: number;
  porcentaje_en_deposito: number;
}

export interface EstadisticaEstatusItem {
  estatus: string;
  total: number;
}

export interface EstadisticaTipoItem {
  motivo: string;
  total: number;
}

export interface EstadisticaZonaItem {
  zona: string;
  total: number;
}

export interface EstadisticaEdadItem {
  rango: string;
  total: number;
}

export interface TendenciaDiariaItem {
  fecha: string;
  total: number;
}

export interface AdminEstadisticasData {
  resumen: EstadisticasResumen;
  por_estatus: EstadisticaEstatusItem[];
  por_tipo: EstadisticaTipoItem[];
  por_zona: EstadisticaZonaItem[];
  por_edad: EstadisticaEdadItem[];
  tendencia_diaria: TendenciaDiariaItem[];
  filters: {
    fecha_inicio?: string | null;
    fecha_fin?: string | null;
  };
}

export interface AdminEstadisticasResponse {
  success: boolean;
  data: AdminEstadisticasData;
}

export interface AdminEstadisticasParams {
  fecha_inicio?: string;
  fecha_fin?: string;
}

/** Cambios registrados en auditoría (formato nuevo u antiguo). */
export interface CambiosJsonAuditoria {
  antes?: Record<string, unknown>;
  despues?: Record<string, unknown>;
  campos_modificados?: string[];
  motivo_anulacion?: string;
  autorizacion_anulacion?: boolean;
  [key: string]: unknown;
}

/** Registro de auditoría de una infracción (HU008). */
export interface AuditoriaItem {
  id: string;
  infraccion_id: string;
  administrador_id: string;
  administrador_placa?: string;
  cambios_json: CambiosJsonAuditoria;
  created_at: string;
}

/** Respuesta de PATCH /admin/:id. */
export interface ActualizarInfraccionResponse {
  success: boolean;
  message: string;
  data: {
    infraccion: {
      id: string;
      placa_vehiculo: string;
      motivo: string;
      estatus: string;
      created_at: string;
      updated_at: string;
    };
    auditoria: AuditoriaItem;
  };
}

/** Respuesta de GET /admin/:id/auditoria. */
export interface AuditoriaResponse {
  success: boolean;
  data: {
    infraccion_id: string;
    items: AuditoriaItem[];
  };
}

interface ApiErrorBody {
  error?: string;
  code?: string;
  details?: Record<string, unknown>;
}

interface RawAdminDeposito {
  folio_ingreso?: string;
  corralon_id?: string;
  corralon_nombre?: string | null;
  fecha_ingreso?: string;
  fecha_salida?: string | null;
}

interface RawAdminInfraccion {
  id?: string;
  placa_vehiculo?: string;
  motivo?: string;
  estatus?: string;
  estado?: string;
  created_at?: string;
  fecha_hora?: string;
  oficial_id?: string;
  latitud?: string | number | null;
  longitud?: string | number | null;
  direccion_formateada?: string | null;
  en_deposito?: boolean;
  deposito?: RawAdminDeposito | null;
  edad_conductor?: number | null;
}

interface RawAdminResponse {
  success?: boolean;
  data?: {
    items?: RawAdminInfraccion[];
    pagination?: Partial<AdminPagination>;
    filters?: AdminFilters;
  };
  error?: string;
  code?: string;
}

const ERROR_MESSAGES: Record<string, string> = {
  PLACA_CORRECCION_EXCESIVA:
    'La corrección de placa excede el límite permitido de 3 caracteres.',
  ANULACION_REQUIERE_AUTORIZACION:
    'La anulación requiere autorización y un motivo válido.',
  SIN_CAMBIOS: 'No hay cambios para guardar.',
  VALIDATION_ERROR: 'Datos inválidos.',
};

function throwAdminApiError(
  _response: Response,
  result: ApiErrorBody | null,
  fallback: string,
): never {
  const code = result?.code;
  if (code && ERROR_MESSAGES[code]) {
    const msg = ERROR_MESSAGES[code];
    throw new Error(code === 'VALIDATION_ERROR' ? result?.error || msg : msg);
  }
  throw new Error(result?.error || fallback);
}

/** Arma el body del PATCH omitiendo campos vacíos. */
function buildUpdatePayload(
  payload: ActualizarInfraccionPayload,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  if (payload.placa_vehiculo?.trim()) {
    body.placa_vehiculo = payload.placa_vehiculo.trim();
  }
  if (payload.motivo?.trim()) {
    body.motivo = payload.motivo.trim();
  }
  if (payload.estatus?.trim()) {
    body.estatus = payload.estatus.trim();
  }
  if (payload.motivo_anulacion?.trim()) {
    body.motivo_anulacion = payload.motivo_anulacion.trim();
  }
  if (payload.autorizacion_anulacion !== undefined) {
    body.autorizacion_anulacion = payload.autorizacion_anulacion;
  }
  if (payload.edad_conductor !== undefined) {
    body.edad_conductor = payload.edad_conductor;
  }

  return body;
}

function parseZipFilename(
  disposition: string | null,
  infraccionId: string,
): string {
  if (disposition) {
    const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
      try {
        return decodeURIComponent(utf8Match[1]);
      } catch {
        // Continúa con otros formatos si la decodificación falla.
      }
    }

    const quotedMatch = disposition.match(/filename="([^"]+)"/i);
    if (quotedMatch?.[1]) return quotedMatch[1];

    const plainMatch = disposition.match(/filename=([^;]+)/i);
    if (plainMatch?.[1]) return plainMatch[1].trim();
  }

  return `evidencias-${infraccionId.slice(0, 8).toUpperCase()}.zip`;
}

function throwZipEvidenciasError(result: ApiErrorBody | null): never {
  const code = result?.code;

  if (code === 'EVIDENCIA_NOT_FOUND') {
    throw new Error('Esta infracción no tiene evidencias para descargar.');
  }
  if (code === 'FILE_NOT_FOUND') {
    throw new Error('La evidencia registrada no se encontró en el almacenamiento.');
  }
  if (code === 'INFRACCION_NOT_FOUND') {
    throw new Error('La infracción ya no existe.');
  }

  throw new Error(result?.error || 'No se pudo generar el ZIP de evidencias.');
}

function normalizeAuditoriaItem(raw: Partial<AuditoriaItem>): AuditoriaItem {
  return {
    id: raw.id ?? '',
    infraccion_id: raw.infraccion_id ?? '',
    administrador_id: raw.administrador_id ?? '',
    administrador_placa: raw.administrador_placa,
    cambios_json: (raw.cambios_json ?? {}) as CambiosJsonAuditoria,
    created_at: raw.created_at ?? '',
  };
}

function normalizeDeposito(raw: RawAdminDeposito | null | undefined): AdminDeposito | null {
  if (!raw?.folio_ingreso) return null;
  return {
    folio_ingreso: raw.folio_ingreso,
    corralon_id: raw.corralon_id ?? '',
    corralon_nombre: raw.corralon_nombre ?? null,
    fecha_ingreso: raw.fecha_ingreso ?? '',
    fecha_salida: raw.fecha_salida ?? null,
  };
}

/** Normaliza un ítem crudo del backend a la forma canónica AdminInfraccion. */
function normalizeAdminInfraccion(raw: RawAdminInfraccion): AdminInfraccion {
  const estatus = raw.estatus ?? raw.estado ?? 'registrada';
  const fecha = raw.fecha_hora ?? raw.created_at ?? '';

  return {
    id: raw.id ?? '',
    placa_vehiculo: raw.placa_vehiculo ?? '',
    motivo: raw.motivo ?? '',
    estatus,
    estado: raw.estado ?? estatus,
    created_at: raw.created_at ?? fecha,
    fecha_hora: fecha,
    oficial_id: raw.oficial_id ?? '',
    latitud: raw.latitud ?? null,
    longitud: raw.longitud ?? null,
    direccion_formateada: raw.direccion_formateada ?? null,
    en_deposito: Boolean(raw.en_deposito),
    deposito: normalizeDeposito(raw.deposito),
    edad_conductor: raw.edad_conductor ?? null,
  };
}

function normalizePagination(raw: Partial<AdminPagination> | undefined): AdminPagination {
  const page = raw?.page ?? 1;
  const limit = raw?.limit ?? 10;
  const total = raw?.total ?? 0;
  const total_pages = raw?.total_pages ?? (total > 0 ? Math.ceil(total / limit) : 1);

  return {
    page,
    limit,
    total,
    total_pages,
    has_next_page: raw?.has_next_page ?? page < total_pages,
    has_previous_page: raw?.has_previous_page ?? page > 1,
  };
}

function buildSearchParams(params: AdminSearchParams): URLSearchParams {
  const query = new URLSearchParams();

  if (params.placa_vehiculo?.trim()) {
    query.set('placa_vehiculo', params.placa_vehiculo.trim());
  }
  if (params.estatus?.trim()) {
    query.set('estatus', params.estatus.trim());
  }
  if (params.fecha_inicio?.trim()) {
    query.set('fecha_inicio', params.fecha_inicio.trim());
  }
  if (params.fecha_fin?.trim()) {
    query.set('fecha_fin', params.fecha_fin.trim());
  }
  if (params.page !== undefined) {
    query.set('page', String(params.page));
  }
  if (params.limit !== undefined) {
    query.set('limit', String(params.limit));
  }

  return query;
}

/** Usuario operativo del sistema SCC. */
export interface UsuarioOperativo {
  id: string;
  placa_empleado: string;
  rol: string;
  activo: boolean;
  requires_password_change: boolean;
  created_at: string;
}

export interface ListarUsuariosParams {
  rol?: string;
  activo?: boolean;
  page?: number;
  limit?: number;
}

export interface CrearUsuarioPayload {
  placa_empleado: string;
  rol: string;
  password_temporal: string;
  requires_password_change?: boolean;
}

export interface ActualizarUsuarioPayload {
  rol?: string;
  activo?: boolean;
  password_temporal?: string;
  requires_password_change?: boolean;
}

/** Corralón con datos administrativos completos. */
export interface CorralonAdmin {
  id: string;
  nombre: string;
  capacidad_maxima: number;
  ocupacion_actual: number;
  capacidad_disponible: number;
  porcentaje_ocupacion: number;
  latitud: number | string | null;
  longitud: number | string | null;
  direccion: string | null;
  zona: string | null;
  activo: boolean;
}

export interface CrearCorralonPayload {
  nombre: string;
  capacidad_maxima: number;
  latitud?: number | null;
  longitud?: number | null;
  direccion?: string | null;
  zona?: string | null;
  activo?: boolean;
}

export interface ActualizarCorralonPayload {
  nombre?: string;
  capacidad_maxima?: number;
  latitud?: number | null;
  longitud?: number | null;
  direccion?: string | null;
  zona?: string | null;
  activo?: boolean;
}

export interface AdminFieldError {
  field: string;
  message: string;
}

export class AdminConfigError extends Error {
  readonly code?: string;
  readonly fieldErrors: AdminFieldError[];

  constructor(
    message: string,
    options?: { code?: string; fieldErrors?: AdminFieldError[] },
  ) {
    super(message);
    this.name = 'AdminConfigError';
    this.code = options?.code;
    this.fieldErrors = options?.fieldErrors ?? [];
  }
}

const CORRALON_FIELD_LABELS: Record<string, string> = {
  latitud: 'Latitud',
  longitud: 'Longitud',
  capacidad_maxima: 'Capacidad máxima',
  nombre: 'Nombre',
  direccion: 'Dirección',
  zona: 'Zona',
};

const CONFIG_ERROR_MESSAGES: Record<string, string> = {
  USUARIO_DUPLICADO: 'Ya existe un usuario con esa placa de empleado.',
  USUARIO_NOT_FOUND: 'El usuario ya no existe.',
  CORRALON_DUPLICADO: 'Ya existe un corralón con ese nombre.',
  CORRALON_NOT_FOUND: 'El corralón ya no existe.',
  CORRALON_CAPACIDAD_INVALIDA:
    'La capacidad máxima no puede ser menor que la ocupación actual.',
  VALIDATION_ERROR: 'Datos inválidos.',
  FORBIDDEN: 'No tienes permisos para realizar esta acción.',
};

function parseFieldErrorsFromDetails(
  details?: Record<string, unknown>,
): AdminFieldError[] {
  if (!details) return [];

  const errors: AdminFieldError[] = [];
  for (const [key, value] of Object.entries(details)) {
    if (key === 'ocupacion_actual') continue;
    const field = CORRALON_FIELD_LABELS[key] ?? key;
    if (Array.isArray(value)) {
      for (const msg of value) {
        errors.push({ field, message: String(msg) });
      }
    } else if (typeof value === 'string' && value.trim()) {
      errors.push({ field, message: value });
    }
  }
  return errors;
}

function throwConfigApiError(
  result: ApiErrorBody | null,
  fallback: string,
): never {
  const code = result?.code;
  const fieldErrors = parseFieldErrorsFromDetails(
    result?.details as Record<string, unknown> | undefined,
  );

  if (code === 'CORRALON_CAPACIDAD_INVALIDA') {
    const ocupacion = result?.details?.ocupacion_actual;
    const message =
      ocupacion != null
        ? `La capacidad máxima no puede ser menor que la ocupación actual. Ocupación actual: ${ocupacion}.`
        : CONFIG_ERROR_MESSAGES.CORRALON_CAPACIDAD_INVALIDA;
    throw new AdminConfigError(message, { code, fieldErrors });
  }

  if (code === 'VALIDATION_ERROR') {
    throw new AdminConfigError(
      result?.error || CONFIG_ERROR_MESSAGES.VALIDATION_ERROR,
      { code, fieldErrors },
    );
  }

  if (code && CONFIG_ERROR_MESSAGES[code]) {
    throw new AdminConfigError(CONFIG_ERROR_MESSAGES[code], { code, fieldErrors });
  }

  throw new AdminConfigError(result?.error || fallback, { code, fieldErrors });
}

function buildCorralonCreateBody(
  payload: CrearCorralonPayload,
): Record<string, unknown> {
  const body: Record<string, unknown> = {
    nombre: payload.nombre.trim(),
    capacidad_maxima: payload.capacidad_maxima,
    activo: payload.activo ?? true,
    direccion: payload.direccion?.trim() || null,
    zona: payload.zona?.trim() || null,
  };

  if (payload.latitud != null) {
    body.latitud = payload.latitud;
  }
  if (payload.longitud != null) {
    body.longitud = payload.longitud;
  }

  return body;
}

function buildCorralonUpdateBody(
  payload: ActualizarCorralonPayload,
): Record<string, unknown> {
  const body: Record<string, unknown> = {};

  if (payload.nombre?.trim()) body.nombre = payload.nombre.trim();
  if (payload.capacidad_maxima !== undefined) {
    body.capacidad_maxima = payload.capacidad_maxima;
  }
  if (payload.latitud !== undefined) body.latitud = payload.latitud;
  if (payload.longitud !== undefined) body.longitud = payload.longitud;
  if (payload.direccion !== undefined) {
    body.direccion = payload.direccion?.trim() || null;
  }
  if (payload.zona !== undefined) {
    body.zona = payload.zona?.trim() || null;
  }
  if (payload.activo !== undefined) body.activo = payload.activo;

  return body;
}

function normalizeUsuarioOperativo(
  raw: Partial<UsuarioOperativo> & { usuario_id?: string },
): UsuarioOperativo {
  return {
    id: raw.id ?? raw.usuario_id ?? '',
    placa_empleado: raw.placa_empleado ?? '',
    rol: raw.rol ?? '',
    activo: raw.activo ?? true,
    requires_password_change: Boolean(raw.requires_password_change),
    created_at: raw.created_at ?? '',
  };
}

function normalizeCorralonAdmin(
  raw: Partial<CorralonAdmin> & { corralon_id?: string },
): CorralonAdmin {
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
    nombre: raw.nombre ?? '',
    capacidad_maxima: capacidadMaxima,
    ocupacion_actual: ocupacionActual,
    capacidad_disponible: capacidadDisponible,
    porcentaje_ocupacion: porcentajeOcupacion,
    latitud: raw.latitud ?? null,
    longitud: raw.longitud ?? null,
    direccion: raw.direccion ?? null,
    zona: raw.zona ?? null,
    activo: raw.activo ?? true,
  };
}

function buildUsuariosQuery(params: ListarUsuariosParams): URLSearchParams {
  const query = new URLSearchParams();
  if (params.rol?.trim()) query.set('rol', params.rol.trim());
  if (params.activo !== undefined) query.set('activo', String(params.activo));
  if (params.page !== undefined) query.set('page', String(params.page));
  if (params.limit !== undefined) query.set('limit', String(params.limit));
  return query;
}

export const adminService = {
  /**
   * Busca infracciones para el panel de administrador (HU006).
   * Combina filtros con AND en el backend y devuelve items paginados.
   */
  buscarInfracciones: async (
    params: AdminSearchParams = {},
  ): Promise<AdminInfraccionesData> => {
    const token = authService.getToken();
    const query = buildSearchParams(params);
    const suffix = query.toString();

    const response = await fetch(
      `${API_URL}/admin${suffix ? `?${suffix}` : ''}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const result = (await response.json().catch(() => null)) as RawAdminResponse | null;

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudieron cargar las infracciones. Intenta de nuevo.',
      );
    }

    const items = (result?.data?.items ?? []).map(normalizeAdminInfraccion);

    return {
      items,
      pagination: normalizePagination(result?.data?.pagination),
      filters: result?.data?.filters ?? {},
    };
  },

  /**
   * Actualiza una infracción con control administrativo (HU007).
   * Solo envía campos presentes y no vacíos en el body.
   */
  actualizarInfraccion: async (
    id: string,
    payload: ActualizarInfraccionPayload,
  ): Promise<ActualizarInfraccionResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/admin/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(buildUpdatePayload(payload)),
    });

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;

    if (!response.ok) {
      throwAdminApiError(
        response,
        result,
        'No se pudo actualizar la infracción. Intenta de nuevo.',
      );
    }

    return result as ActualizarInfraccionResponse;
  },

  /**
   * Obtiene el historial de auditoría de una infracción (HU008).
   */
  obtenerAuditoria: async (id: string): Promise<AuditoriaResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/admin/${id}/auditoria`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;

    if (!response.ok) {
      throwAdminApiError(
        response,
        result,
        'No se pudo cargar la auditoría. Intenta de nuevo.',
      );
    }

    const raw = result as AuditoriaResponse;
    const items = (raw?.data?.items ?? []).map((item) =>
      normalizeAuditoriaItem(item),
    );

    return {
      success: true,
      data: {
        infraccion_id: raw?.data?.infraccion_id ?? id,
        items: items.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        ),
      },
    };
  },

  /**
   * Obtiene estadísticas agregadas para el panel de KPIs (HU010).
   */
  obtenerEstadisticas: async (
    params: AdminEstadisticasParams = {},
  ): Promise<AdminEstadisticasData> => {
    const token = authService.getToken();
    const query = new URLSearchParams();

    if (params.fecha_inicio?.trim()) {
      query.set('fecha_inicio', params.fecha_inicio.trim());
    }
    if (params.fecha_fin?.trim()) {
      query.set('fecha_fin', params.fecha_fin.trim());
    }

    const suffix = query.toString();
    const response = await fetch(
      `${API_URL}/admin/estadisticas${suffix ? `?${suffix}` : ''}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const result = (await response.json().catch(() => null)) as
      | AdminEstadisticasResponse
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throw new Error(
        (result as ApiErrorBody | null)?.error ||
          'No se pudieron cargar las estadísticas. Intenta de nuevo.',
      );
    }

    return (result as AdminEstadisticasResponse).data;
  },

  /**
   * Descarga la carpeta ZIP de evidencias de una infracción (HU009).
   */
  descargarZipEvidencias: async (
    infraccionId: string,
  ): Promise<{ blob: Blob; filename: string }> => {
    const token = authService.getToken();
    if (!token) {
      throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
    }

    const response = await fetch(
      `${API_URL}/admin/${infraccionId}/evidencias/zip`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (response.ok) {
      const blob = await response.blob();
      const filename = parseZipFilename(
        response.headers.get('Content-Disposition'),
        infraccionId,
      );
      return { blob, filename };
    }

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;
    throwZipEvidenciasError(result);
  },

  listarUsuarios: async (
    params: ListarUsuariosParams = {},
  ): Promise<UsuarioOperativo[]> => {
    const token = authService.getToken();
    const suffix = buildUsuariosQuery(params).toString();

    const response = await fetch(
      `${API_URL}/admin/usuarios${suffix ? `?${suffix}` : ''}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<UsuarioOperativo>[] | { items?: Partial<UsuarioOperativo>[] } }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudieron cargar los usuarios.',
      );
    }

    const raw = (result as { data?: unknown })?.data;
    const list = Array.isArray(raw)
      ? raw
      : (raw as { items?: Partial<UsuarioOperativo>[] })?.items ?? [];
    return list.map(normalizeUsuarioOperativo);
  },

  crearUsuario: async (payload: CrearUsuarioPayload): Promise<UsuarioOperativo> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/admin/usuarios`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        placa_empleado: payload.placa_empleado.trim(),
        rol: payload.rol.trim(),
        password_temporal: payload.password_temporal,
        requires_password_change: payload.requires_password_change ?? true,
      }),
    });

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<UsuarioOperativo> }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudo crear el usuario.',
      );
    }

    const raw = (result as { data?: Partial<UsuarioOperativo> })?.data ?? {};
    return normalizeUsuarioOperativo(raw);
  },

  actualizarUsuario: async (
    id: string,
    payload: ActualizarUsuarioPayload,
  ): Promise<UsuarioOperativo> => {
    const token = authService.getToken();
    const body: Record<string, unknown> = {};

    if (payload.rol?.trim()) body.rol = payload.rol.trim();
    if (payload.activo !== undefined) body.activo = payload.activo;
    if (payload.password_temporal) body.password_temporal = payload.password_temporal;
    if (payload.requires_password_change !== undefined) {
      body.requires_password_change = payload.requires_password_change;
    }

    const response = await fetch(`${API_URL}/admin/usuarios/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<UsuarioOperativo> }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudo actualizar el usuario.',
      );
    }

    const raw = (result as { data?: Partial<UsuarioOperativo> })?.data ?? {};
    return normalizeUsuarioOperativo(raw);
  },

  listarCorralonesAdmin: async (): Promise<CorralonAdmin[]> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/admin/corralones`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<CorralonAdmin>[] | { items?: Partial<CorralonAdmin>[] } }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudieron cargar los corralones.',
      );
    }

    const raw = (result as { data?: unknown })?.data;
    const list = Array.isArray(raw)
      ? raw
      : (raw as { items?: Partial<CorralonAdmin>[] })?.items ?? [];
    return list.map(normalizeCorralonAdmin);
  },

  crearCorralon: async (payload: CrearCorralonPayload): Promise<CorralonAdmin> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/admin/corralones`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(buildCorralonCreateBody(payload)),
    });

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<CorralonAdmin> }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudo crear el corralón.',
      );
    }

    const raw = (result as { data?: Partial<CorralonAdmin> })?.data ?? {};
    return normalizeCorralonAdmin(raw);
  },

  actualizarCorralon: async (
    id: string,
    payload: ActualizarCorralonPayload,
  ): Promise<CorralonAdmin> => {
    const token = authService.getToken();
    const body = buildCorralonUpdateBody(payload);

    const response = await fetch(`${API_URL}/admin/corralones/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    const result = (await response.json().catch(() => null)) as
      | { data?: Partial<CorralonAdmin> }
      | ApiErrorBody
      | null;

    if (!response.ok) {
      throwConfigApiError(
        result as ApiErrorBody | null,
        'No se pudo actualizar el corralón.',
      );
    }

    const raw = (result as { data?: Partial<CorralonAdmin> })?.data ?? {};
    return normalizeCorralonAdmin(raw);
  },
};
