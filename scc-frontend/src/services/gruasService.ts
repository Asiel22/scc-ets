// src/services/gruasService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

/**
 * Payload para solicitar una grúa (HU003). El backend espera snake_case y las
 * coordenadas como string.
 */
export interface SolicitarGruaPayload {
  infraccion_id: string;
  latitud: string;
  longitud: string;
  tipo_infraccion: string;
}

/** Solicitud de grúa tal como la crea/persiste el backend. */
export interface SolicitudGrua {
  id: string;
  infraccion_id: string;
  estatus: string;
  prioridad: number;
  recordatorio_activo: boolean;
  created_at: string;
}

/** Respuesta de éxito de POST /gruas/solicitar. */
export interface SolicitarGruaResponse {
  success: boolean;
  message: string;
  data: {
    solicitud: SolicitudGrua;
    /** Etiqueta legible de la prioridad (p. ej. 'ALTA', 'NORMAL'). */
    prioridad_label: string;
    posicion_en_cola: number;
    total_en_cola: number;
    requiere_recordatorio: boolean;
  };
}

/** Seguimiento operativo de la solicitud (HU004). */
export interface SeguimientoGrua {
  estatus_operativo: string;
  minutos_transcurridos: number;
  umbral_recordatorio_minutos: number;
}

/** Estado del recordatorio de 2 horas (HU004). */
export interface RecordatorioGrua {
  activo: boolean;
  disponible: boolean;
  disponible_en_minutos: number | null;
  inicio_at: string | null;
  fin_at: string | null;
  vencido: boolean;
}

/** Infracción asociada al seguimiento de grúa. */
export interface InfraccionGruaEstado {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
}

/** Solicitud con campos extendidos devueltos por GET /gruas/:id/estado. */
export interface SolicitudGruaEstado extends SolicitudGrua {
  updated_at: string;
}

/** Payload de datos de GET /gruas/:id/estado. */
export interface EstadoSolicitudGruaData {
  solicitud: SolicitudGruaEstado;
  infraccion: InfraccionGruaEstado;
  seguimiento: SeguimientoGrua;
  recordatorio: RecordatorioGrua;
}

/** Respuesta de GET /gruas/:id/estado. */
export interface EstadoSolicitudGruaResponse {
  success: boolean;
  data: EstadoSolicitudGruaData;
}

/** Respuesta de POST /gruas/:id/recordatorio. */
export interface ActivarRecordatorioResponse {
  success: boolean;
  message: string;
  data: {
    solicitud_id: string;
    recordatorio_activo: boolean;
    recordatorio_inicio_at: string;
    recordatorio_fin_at: string;
    duracion_minutos: number;
    notificacion: {
      tipo: string;
      mensaje: string;
    };
  };
}

interface ApiErrorDetails {
  disponible_en_minutos?: number;
  [key: string]: unknown;
}

interface ApiErrorBody {
  error?: string;
  code?: string;
  details?: ApiErrorDetails;
}

/** Lanza un Error legible a partir de una respuesta fallida del API de grúas. */
function throwGruaApiError(
  response: Response,
  result: ApiErrorBody | null,
  fallback: string,
): never {
  if (
    response.status === 409 &&
    result?.code === 'RECORDATORIO_NO_DISPONIBLE' &&
    result.details?.disponible_en_minutos !== undefined
  ) {
    const mins = result.details.disponible_en_minutos;
    const label = mins === 1 ? 'minuto' : 'minutos';
    throw new Error(
      `El recordatorio estará disponible en ${mins} ${label}.`,
    );
  }

  throw new Error(result?.error || fallback);
}

export const gruasService = {
  /**
   * Solicita una grúa para una infracción ya registrada (HU003).
   * Inyecta el JWT del oficial en el header Authorization y envía el cuerpo en
   * snake_case como espera el backend. Devuelve la respuesta completa para que
   * la UI muestre prioridad y posición en la cola.
   */
  solicitarGrua: async (
    payload: SolicitarGruaPayload,
  ): Promise<SolicitarGruaResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/gruas/solicitar`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;

    if (!response.ok) {
      throwGruaApiError(
        response,
        result,
        'No se pudo solicitar la grúa. Intenta de nuevo.',
      );
    }

    return result as SolicitarGruaResponse;
  },

  /**
   * Consulta el estado operativo y el recordatorio de una solicitud (HU004).
   */
  obtenerEstadoSolicitud: async (
    solicitudId: string,
  ): Promise<EstadoSolicitudGruaResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/gruas/${solicitudId}/estado`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;

    if (!response.ok) {
      throwGruaApiError(
        response,
        result,
        'No se pudo consultar el estado de la grúa. Intenta de nuevo.',
      );
    }

    return result as EstadoSolicitudGruaResponse;
  },

  /**
   * Activa el recordatorio de seguimiento de 2 horas (HU004).
   * Si `duracionMinutos` se omite, el backend usa su valor por defecto.
   */
  activarRecordatorio: async (
    solicitudId: string,
    duracionMinutos?: number,
  ): Promise<ActivarRecordatorioResponse> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/gruas/${solicitudId}/recordatorio`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(
        duracionMinutos !== undefined ? { duracion_minutos: duracionMinutos } : {},
      ),
    });

    const result = (await response.json().catch(() => null)) as ApiErrorBody | null;

    if (!response.ok) {
      throwGruaApiError(
        response,
        result,
        'No se pudo activar el recordatorio. Intenta de nuevo.',
      );
    }

    return result as ActivarRecordatorioResponse;
  },
};
