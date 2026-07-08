// src/services/infraccionesService.ts

import { authService } from '@/services/authService';

import { API_URL } from '@/config/api';

export interface InfraccionPayload {
  placa_vehiculo: string;
  motivo: string;
  // El backend acepta las coordenadas como string.
  latitud: number | string;
  longitud: number | string;
  offline_sync_id: string;
  edad_conductor?: number | null;
  direccion_formateada?: string | null;
}

/** Registro creado por la base de datos, devuelto por /sync. */
export interface InfraccionSincronizada {
  id: string;
  offline_sync_id: string;
}

/**
 * Alerta de seguridad devuelta por el backend tras registrar una infracción
 * (p. ej. reporte de robo, adeudos o ameritar inmovilizador). El contrato puede
 * variar: a veces llega como texto simple y a veces como objeto con metadatos,
 * así que la tipamos de forma tolerante y la normalizamos en la UI.
 */
export interface AlertaObjeto {
  tipo?: string;
  mensaje?: string;
  descripcion?: string;
  nivel?: string;
  severidad?: string;
  gravedad?: string;
  [key: string]: unknown;
}

export type Alerta = string | AlertaObjeto;

/** Forma de la respuesta de éxito de /infracciones/sync. */
export interface SyncInfraccionesResponse {
  data: {
    sincronizadas: InfraccionSincronizada[];
    /**
     * Alertas del vehículo detonadas al guardar la infracción. Permiten avisar
     * al oficial si debe llamar a la grúa o colocar un inmovilizador (HU001).
     */
    alertas?: Alerta[];
  };
}

/**
 * Estados posibles del ciclo de vida de una infracción. Cubre tanto los
 * estados históricos (`pendiente`/`procesada`) como los del flujo de grúas y
 * depósito (HU003 y siguientes).
 */
export type InfraccionEstado =
  | 'registrada'
  | 'esperando_grua'
  | 'en_traslado'
  | 'en_deposito'
  | 'pagada'
  | 'anulada'
  | 'pendiente'
  | 'procesada';

/** Infracción tal como la devuelve el listado del backend (GET /infracciones). */
export interface Infraccion {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  fecha_hora: string;
  oficial_id: string;
  estado: InfraccionEstado;
  /** Dirección legible geocodificada por el backend (nuevo campo, HU006). */
  direccion_formateada?: string;
  /** Coordenadas originales; usadas para el enlace a Google Maps. */
  latitud?: string | number;
  longitud?: string | number;
  edad_conductor?: number | null;
}

/**
 * Forma cruda y tolerante de una infracción del backend. Los nombres de campos
 * pueden variar entre versiones del API (p. ej. `fecha_hora` vs `created_at`,
 * `estado` vs `estatus`), por eso los tratamos todos como opcionales.
 */
interface RawInfraccion {
  id?: string;
  placa_vehiculo?: string;
  motivo?: string;
  fecha_hora?: string;
  created_at?: string;
  updated_at?: string;
  oficial_id?: string;
  estado?: string;
  estatus?: string;
  direccion_formateada?: string;
  latitud?: string | number;
  longitud?: string | number;
  edad_conductor?: number | null;
}

/**
 * Normaliza una infracción cruda a nuestra forma canónica `Infraccion`,
 * conciliando los distintos nombres de campo que puede devolver el backend.
 */
function normalizeInfraccion(raw: RawInfraccion): Infraccion {
  return {
    id: raw.id ?? '',
    placa_vehiculo: raw.placa_vehiculo ?? '',
    motivo: raw.motivo ?? '',
    fecha_hora: raw.fecha_hora ?? raw.created_at ?? raw.updated_at ?? '',
    oficial_id: raw.oficial_id ?? '',
    estado: (raw.estado ?? raw.estatus ?? 'registrada') as InfraccionEstado,
    direccion_formateada: raw.direccion_formateada,
    latitud: raw.latitud,
    longitud: raw.longitud,
    edad_conductor: raw.edad_conductor ?? null,
  };
}

export const infraccionesService = {
  /**
   * Obtiene el listado completo de infracciones para el panel de supervisión.
   * Inyecta el JWT del usuario en el header Authorization.
   *
   * El backend puede devolver el arreglo directamente o envuelto en `{ data }`,
   * así que normalizamos ambos casos y siempre resolvemos un `Infraccion[]`.
   */
  getInfracciones: async (): Promise<Infraccion[]> => {
    const token = authService.getToken();

    const response = await fetch(`${API_URL}/infracciones`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudieron cargar las infracciones. Intenta de nuevo.',
      );
    }

    // Toleramos tanto `[...]` como `{ data: [...] }` y normalizamos cada
    // registro para conciliar los distintos nombres de campo del backend.
    const list: RawInfraccion[] = Array.isArray(result)
      ? result
      : Array.isArray(result?.data)
        ? result.data
        : [];

    return list.map(normalizeInfraccion);
  },

  /**
   * Descarga la evidencia fotográfica de una infracción de forma segura.
   *
   * El endpoint exige el JWT en el header, así que no podemos usar `<img src>`
   * directamente (no adjunta headers). En su lugar hacemos el fetch autenticado
   * y devolvemos el Blob para que el componente arme un object URL efímero.
   *
   * Lanza un error si la respuesta no es OK o si no es una imagen, para que la
   * UI muestre el placeholder de "sin evidencia".
   */
  getEvidenciaBlob: async (infraccionId: string): Promise<Blob> => {
    const token = authService.getToken();

    const response = await fetch(
      `${API_URL}/infracciones/${infraccionId}/evidencias`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!response.ok) {
      throw new Error('No se pudo cargar la evidencia fotográfica.');
    }

    const blob = await response.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error('El recurso devuelto no es una imagen.');
    }

    return blob;
  },

  /**
   * Envía una o varias infracciones al endpoint de sincronización.
   * El backend espera SIEMPRE un arreglo, por eso envolvemos el payload en `[ data ]`.
   * Inyecta el JWT del oficial en el header Authorization.
   *
   * Devuelve el objeto completo de la respuesta (registro creado + alertas
   * detonadas) para que el llamador pueda extraer el ID de la infracción.
   */
  syncInfracciones: async (
    data: InfraccionPayload,
  ): Promise<SyncInfraccionesResponse> => {
    const token = authService.getToken();

    let response: Response;
    try {
      response = await fetch(`${API_URL}/infracciones/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        // El endpoint /sync espera un arreglo de objetos.
        body: JSON.stringify([data]),
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error de red al registrar la infracción.';
      throw new Error(message);
    }

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudo registrar la infracción. Intenta de nuevo.',
      );
    }

    return result;
  },

  /**
   * Sube la evidencia fotográfica de una infracción ya creada.
   * Usa multipart/form-data con el archivo bajo la llave 'foto' (así lo espera
   * Multer en el backend).
   *
   * OJO: NO seteamos Content-Type manualmente; el navegador debe calcularlo
   * junto con el boundary del multipart automáticamente.
   */
  uploadEvidencia: async (infraccionId: string, imageBlob: Blob) => {
    const token = authService.getToken();

    const formData = new FormData();
    formData.append('foto', imageBlob);

    let response: Response;
    try {
      response = await fetch(
        `${API_URL}/infracciones/${infraccionId}/evidencias`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        },
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Error de red al subir la evidencia.';
      throw new Error(message);
    }

    const result = await response.json().catch(() => null);

    if (!response.ok) {
      throw new Error(
        result?.error || 'No se pudo subir la evidencia fotográfica.',
      );
    }

    return result;
  },
};
