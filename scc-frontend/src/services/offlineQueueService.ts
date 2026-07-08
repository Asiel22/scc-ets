// src/services/offlineQueueService.ts

const DB_NAME = 'scc_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'infracciones_pendientes';

export type InfraccionPendienteStatus = 'pendiente' | 'sincronizando' | 'error';

export interface InfraccionPendiente {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  latitud: number;
  longitud: number;
  direccion_formateada?: string | null;
  foto?: Blob | null;
  foto_nombre?: string;
  foto_tipo?: string;
  created_at: string;
  status: InfraccionPendienteStatus;
  error?: string | null;
  backend_infraccion_id?: string | null;
  evidencia_subida?: boolean;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no está disponible en este dispositivo.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(request.error ?? new Error('No se pudo abrir la cola offline.'));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

function runTransaction<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T> | void,
): Promise<T | void> {
  return openDb().then(
    (db) =>
      new Promise<T | void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, mode);
        const store = tx.objectStore(STORE_NAME);
        const request = fn(store);

        tx.oncomplete = () => {
          if (request && 'result' in request) {
            resolve((request as IDBRequest<T>).result);
          } else {
            resolve(undefined);
          }
        };

        tx.onerror = () => {
          reject(tx.error ?? new Error('Error en la cola offline.'));
        };
      }),
  );
}

function normalizeItem(raw: InfraccionPendiente): InfraccionPendiente {
  return {
    ...raw,
    status: raw.status ?? 'pendiente',
    error: raw.error ?? null,
    backend_infraccion_id: raw.backend_infraccion_id ?? null,
    evidencia_subida: Boolean(raw.evidencia_subida),
    direccion_formateada: raw.direccion_formateada ?? null,
    foto: raw.foto ?? null,
  };
}

export const offlineQueueService = {
  guardarInfraccionPendiente: async (item: InfraccionPendiente): Promise<void> => {
    await runTransaction('readwrite', (store) => store.put(normalizeItem(item)));
  },

  listarPendientes: async (): Promise<InfraccionPendiente[]> => {
    const items = (await runTransaction<InfraccionPendiente[]>('readonly', (store) =>
      store.getAll(),
    )) as InfraccionPendiente[] | void;

    const list = (items ?? []).map(normalizeItem);
    return list.sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
    );
  },

  obtenerPendiente: async (id: string): Promise<InfraccionPendiente | null> => {
    const item = (await runTransaction<InfraccionPendiente | undefined>('readonly', (store) =>
      store.get(id),
    )) as InfraccionPendiente | undefined | void;

    return item ? normalizeItem(item) : null;
  },

  actualizarPendiente: async (
    id: string,
    patch: Partial<InfraccionPendiente>,
  ): Promise<void> => {
    const current = await offlineQueueService.obtenerPendiente(id);
    if (!current) {
      throw new Error('No se encontró la infracción pendiente.');
    }
    await offlineQueueService.guardarInfraccionPendiente({
      ...current,
      ...patch,
      id: current.id,
    });
  },

  eliminarPendiente: async (id: string): Promise<void> => {
    await runTransaction('readwrite', (store) => store.delete(id));
  },

  contarPendientes: async (): Promise<number> => {
    const items = await offlineQueueService.listarPendientes();
    return items.filter((item) => item.status !== 'sincronizando').length;
  },

  limpiarSincronizadas: async (): Promise<number> => {
    const items = await offlineQueueService.listarPendientes();
    let removed = 0;
    for (const item of items) {
      if (item.evidencia_subida && item.backend_infraccion_id) {
        await offlineQueueService.eliminarPendiente(item.id);
        removed += 1;
      }
    }
    return removed;
  },
};
