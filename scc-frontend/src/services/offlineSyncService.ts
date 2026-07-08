// src/services/offlineSyncService.ts

import { authService } from '@/services/authService';
import {
  infraccionesService,
  type InfraccionPayload,
} from '@/services/infraccionesService';
import {
  offlineQueueService,
  type InfraccionPendiente,
} from '@/services/offlineQueueService';

export interface OfflineSyncResult {
  sincronizadas: number;
  errores: number;
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(error);
}

function errorName(error: unknown): string {
  if (error && typeof error === 'object' && 'name' in error) {
    return String((error as { name: unknown }).name);
  }
  return '';
}

/** Safari iOS a veces rechaza fetch con objetos que no pasan instanceof Error/TypeError. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof GeolocationPositionError) return false;

  const message = errorMessage(error).toLowerCase();
  const name = errorName(error).toLowerCase();

  if (
    message.includes('load failed') ||
    message.includes('failed to fetch') ||
    message.includes('network request failed') ||
    message.includes('networkerror') ||
    message.includes('the internet connection appears to be offline') ||
    message.includes('fetch failed')
  ) {
    return true;
  }

  if (name === 'networkerror' || name === 'aborterror') {
    return true;
  }

  // WebKit suele usar TypeError en fallos de red; no confiar sólo en instanceof.
  if (name === 'typeerror' && (message.includes('load') || message.includes('fetch') || message === '')) {
    return true;
  }

  if (error instanceof TypeError) return true;

  return false;
}

export function shouldQueueOffline(error: unknown): boolean {
  if (!navigator.onLine) return true;
  return isNetworkError(error);
}

function buildSyncPayload(item: InfraccionPendiente): InfraccionPayload {
  const payload: InfraccionPayload = {
    placa_vehiculo: item.placa_vehiculo,
    motivo: item.motivo,
    latitud: String(item.latitud),
    longitud: String(item.longitud),
    offline_sync_id: item.id,
    edad_conductor: item.edad_conductor,
  };

  if (item.direccion_formateada?.trim()) {
    payload.direccion_formateada = item.direccion_formateada.trim();
  }

  return payload;
}

async function syncSingleItem(item: InfraccionPendiente): Promise<void> {
  await offlineQueueService.actualizarPendiente(item.id, {
    status: 'sincronizando',
    error: null,
  });

  let infraccionId = item.backend_infraccion_id?.trim() || null;

  if (!infraccionId) {
    const syncResult = await infraccionesService.syncInfracciones(buildSyncPayload(item));
    infraccionId =
      syncResult.data.sincronizadas.find((row) => row.offline_sync_id === item.id)?.id ??
      syncResult.data.sincronizadas[0]?.id ??
      null;

    if (!infraccionId) {
      throw new Error('No se recibió el folio de la infracción sincronizada.');
    }

    await offlineQueueService.actualizarPendiente(item.id, {
      backend_infraccion_id: infraccionId,
    });
  }

  if (item.foto && !item.evidencia_subida) {
    await infraccionesService.uploadEvidencia(infraccionId, item.foto);
  }

  await offlineQueueService.eliminarPendiente(item.id);
}

export const offlineSyncService = {
  syncPendingInfracciones: async (): Promise<OfflineSyncResult> => {
    const token = authService.getToken();
    if (!token) {
      throw new Error('Sesión expirada. Vuelve a iniciar sesión.');
    }

    if (!navigator.onLine) {
      return { sincronizadas: 0, errores: 0 };
    }

    const items = await offlineQueueService.listarPendientes();
    const queue = items.filter(
      (item) => item.status === 'pendiente' || item.status === 'error',
    );

    let sincronizadas = 0;
    let errores = 0;

    for (const item of queue) {
      try {
        await syncSingleItem(item);
        sincronizadas += 1;
      } catch (err) {
        errores += 1;
        const message =
          err instanceof Error ? err.message : 'No se pudo sincronizar la infracción.';

        const latest = await offlineQueueService.obtenerPendiente(item.id);
        await offlineQueueService.actualizarPendiente(item.id, {
          status: 'error',
          error: message,
          backend_infraccion_id: latest?.backend_infraccion_id ?? item.backend_infraccion_id,
        });
      }
    }

    return { sincronizadas, errores };
  },
};
