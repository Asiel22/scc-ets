import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

const crearNotificacionMock = vi.fn().mockResolvedValue({ creada: true });

vi.mock('../notificaciones-ciudadanas.service.js', () => ({
  crearNotificacionNuevaInfraccion: (...args: unknown[]) =>
    crearNotificacionMock(...args),
}));

import type { DB } from '../../db/index.js';
import type { Infraccion } from '../../db/schema.js';
import {
  construirOfflineSyncIdSemovi,
  normalizarPlacaVehiculo,
  SEMOVI_OFICIAL_ID,
  SemoviError,
  SemoviService,
} from '../semovi.service.js';

const CAPTURADA_EN = new Date('2026-07-08T02:15:00.000Z');

const payloadBase = {
  placa_vehiculo: 'abc-123',
  motivo: 'Exceso de velocidad',
  latitud: 19.4326,
  longitud: -99.1332,
  camara_id: 'CAM-INSURGENTES-001',
  capturada_en: CAPTURADA_EN.toISOString(),
};

function buildInfraccion(overrides: Partial<Infraccion> = {}): Infraccion {
  const now = new Date('2026-07-08T02:15:00.000Z');
  return {
    id: randomUUID(),
    placa_vehiculo: 'ABC123',
    motivo: 'Exceso de velocidad',
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion_formateada: 'Ubicación capturada por cámara',
    edad_conductor: null,
    oficial_id: SEMOVI_OFICIAL_ID,
    estatus: 'registrada',
    offline_sync_id: construirOfflineSyncIdSemovi({
      camaraId: 'CAM-INSURGENTES-001',
      placaNormalizada: 'ABC123',
      capturadaEn: CAPTURADA_EN,
    }),
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

interface SemoviDbMockOptions {
  oficialPorPlaca?: Array<{ id: string }>;
  oficialPorId?: Array<{ id: string }>;
  insertInfraccionRows?: Infraccion[];
  selectInfraccionRows?: Infraccion[];
  insertEvidenciaRows?: Array<{ id: string }>;
  selectEvidenciaRows?: Array<{ id: string }>;
}

function createSemoviDbMock({
  oficialPorPlaca = [{ id: SEMOVI_OFICIAL_ID }],
  oficialPorId = [{ id: SEMOVI_OFICIAL_ID }],
  insertInfraccionRows = [],
  selectInfraccionRows = [],
  insertEvidenciaRows = [{ id: randomUUID() }],
  selectEvidenciaRows = [],
}: SemoviDbMockOptions = {}) {
  let selectCall = 0;

  const select = vi.fn(() => {
    selectCall += 1;

    let rows: unknown[] = [];
    if (selectCall === 1) {
      rows = oficialPorPlaca;
    } else if (oficialPorPlaca.length === 0 && selectCall === 2) {
      rows = oficialPorId;
    } else if (
      (oficialPorPlaca.length > 0 && selectCall === 2) ||
      (oficialPorPlaca.length === 0 && selectCall === 3)
    ) {
      rows = selectInfraccionRows;
    } else {
      rows = selectEvidenciaRows;
    }

    const limit = vi.fn().mockResolvedValue(rows);
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    return { from };
  });

  const insertInfraccionReturning = vi
    .fn()
    .mockResolvedValue(insertInfraccionRows);
  const onConflictDoNothing = vi.fn(() => ({
    returning: insertInfraccionReturning,
  }));
  const insertInfraccionValues = vi.fn(() => ({
    onConflictDoNothing,
  }));

  const insertEvidenciaReturning = vi
    .fn()
    .mockResolvedValue(insertEvidenciaRows);
  const insertEvidenciaValues = vi.fn(() => ({
    returning: insertEvidenciaReturning,
  }));

  let insertCall = 0;
  const insert = vi.fn(() => {
    insertCall += 1;
    if (insertCall === 1) {
      return { values: insertInfraccionValues };
    }
    return { values: insertEvidenciaValues };
  });

  const db = { select, insert } as unknown as DB;

  return {
    db,
    select,
    insert,
    insertInfraccionValues,
    insertEvidenciaValues,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SemoviService.recibirInfraccion (HU011)', () => {
  it('registra infracción automática nueva', async () => {
    const infraccion = buildInfraccion();
    const { db } = createSemoviDbMock({
      insertInfraccionRows: [infraccion],
    });
    const service = new SemoviService({ db });
    crearNotificacionMock.mockClear();

    const result = await service.recibirInfraccion(payloadBase);

    expect(result.idempotente).toBe(false);
    expect(result.infraccion.placa_vehiculo).toBe('ABC123');
    expect(result.camara_id).toBe('CAM-INSURGENTES-001');
    expect(crearNotificacionMock).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ id: infraccion.id, placa_vehiculo: 'ABC123' }),
    );
  });

  it('normaliza placa a uppercase sin espacios ni guiones', () => {
    expect(normalizarPlacaVehiculo(' ab-c 12 ')).toBe('ABC12');
  });

  it('guarda edad_conductor válida', async () => {
    const infraccion = buildInfraccion({ edad_conductor: 32 });
    const { db } = createSemoviDbMock({
      insertInfraccionRows: [infraccion],
    });
    const service = new SemoviService({ db });

    const result = await service.recibirInfraccion({
      ...payloadBase,
      edad_conductor: 32,
    });

    expect(result.infraccion.edad_conductor).toBe(32);
  });

  it('rechaza edad_conductor fuera de rango', async () => {
    const { db } = createSemoviDbMock();
    const service = new SemoviService({ db });

    const error = await service
      .recibirInfraccion({ ...payloadBase, edad_conductor: 10 })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SemoviError);
    expect((error as SemoviError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza latitud o longitud inválidas', async () => {
    const { db } = createSemoviDbMock();
    const service = new SemoviService({ db });

    const errorLat = await service
      .recibirInfraccion({ ...payloadBase, latitud: 120 })
      .catch((e: unknown) => e);
    const errorLng = await service
      .recibirInfraccion({ ...payloadBase, longitud: 200 })
      .catch((e: unknown) => e);

    expect(errorLat).toBeInstanceOf(SemoviError);
    expect(errorLng).toBeInstanceOf(SemoviError);
  });

  it('usa dirección default si falta direccion_formateada', async () => {
    const infraccion = buildInfraccion({
      direccion_formateada: 'Ubicación capturada por cámara',
    });
    const { db, insertInfraccionValues } = createSemoviDbMock({
      insertInfraccionRows: [infraccion],
    });
    const service = new SemoviService({ db });

    await service.recibirInfraccion(payloadBase);

    expect(insertInfraccionValues).toHaveBeenCalledWith(
      expect.objectContaining({
        direccion_formateada: 'Ubicación capturada por cámara',
      }),
    );
  });

  it('registra evidencia_url si viene', async () => {
    const infraccion = buildInfraccion();
    const { db, insertEvidenciaValues } = createSemoviDbMock({
      insertInfraccionRows: [infraccion],
    });
    const service = new SemoviService({ db });

    const result = await service.recibirInfraccion({
      ...payloadBase,
      evidencia_url: 'https://cdn.semovi.gob.mx/evidencias/001.jpg',
    });

    expect(result.evidencia_registrada).toBe(true);
    expect(insertEvidenciaValues).toHaveBeenCalledWith({
      infraccion_id: infraccion.id,
      url_archivo: 'https://cdn.semovi.gob.mx/evidencias/001.jpg',
    });
  });

  it('idempotencia no duplica mismo camara_id + placa + capturada_en', async () => {
    const infraccion = buildInfraccion();
    const { db, insert } = createSemoviDbMock({
      insertInfraccionRows: [],
      selectInfraccionRows: [infraccion],
      selectEvidenciaRows: [{ id: randomUUID() }],
    });
    const service = new SemoviService({ db });
    crearNotificacionMock.mockClear();

    const result = await service.recibirInfraccion(payloadBase);

    expect(result.idempotente).toBe(true);
    expect(result.infraccion.id).toBe(infraccion.id);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(crearNotificacionMock).not.toHaveBeenCalled();
  });

  it('devuelve idempotente=true en duplicado', async () => {
    const infraccion = buildInfraccion();
    const { db } = createSemoviDbMock({
      insertInfraccionRows: [],
      selectInfraccionRows: [infraccion],
      selectEvidenciaRows: [],
    });
    const service = new SemoviService({ db });

    const result = await service.recibirInfraccion(payloadBase);

    expect(result.idempotente).toBe(true);
    expect(result.evidencia_registrada).toBe(false);
  });

  it('rechaza si no existe usuario SISTEMA-SEMOVI', async () => {
    const { db } = createSemoviDbMock({
      oficialPorPlaca: [],
      oficialPorId: [],
    });
    const service = new SemoviService({ db });

    const error = await service
      .recibirInfraccion(payloadBase)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SemoviError);
    expect((error as SemoviError).code).toBe('SISTEMA_NO_DISPONIBLE');
  });

  it('acepta payload legado con folio_semovi sin camara_id', async () => {
    const infraccion = buildInfraccion({
      offline_sync_id: 'SEMOVI-FOLIO-LEGACY-001',
    });
    const { db } = createSemoviDbMock({
      insertInfraccionRows: [infraccion],
    });
    const service = new SemoviService({ db });

    const result = await service.recibirInfraccion({
      placa_vehiculo: 'XYZ789',
      motivo: 'Invasión de cajón',
      latitud: '19.4',
      longitud: '-99.1',
      folio_semovi: 'FOLIO-LEGACY-001',
    });

    expect(result.idempotente).toBe(false);
    expect(result.camara_id).toBeNull();
  });
});

function createEstadisticasSemoviDbMock(rows: unknown[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const from = vi.fn(() => ({ where }));
  const select = vi.fn(() => ({ from }));
  const db = { select } as unknown as DB;
  return { db, select, where };
}

describe('SemoviService.obtenerEstadisticas (HU016)', () => {
  const filasBase = [
    {
      estatus: 'registrada' as const,
      motivo: 'Exceso de velocidad',
      direccion_formateada: 'Calle 1, Alcaldía Iztapalapa, CDMX',
      edad_conductor: 22,
      created_at: new Date('2026-07-08T10:00:00.000Z'),
      offline_sync_id: 'semovi:CAM-001:ABC123:2026',
    },
    {
      estatus: 'pagada' as const,
      motivo: 'Parquímetro vencido',
      direccion_formateada: 'Calle 2, Alcaldía Coyoacán, CDMX',
      edad_conductor: 40,
      created_at: new Date('2026-07-08T12:00:00.000Z'),
      offline_sync_id: 'manual-sync-001',
    },
    {
      estatus: 'anulada' as const,
      motivo: 'Doble fila',
      direccion_formateada: null,
      edad_conductor: null,
      created_at: new Date('2026-07-08T08:00:00.000Z'),
      offline_sync_id: 'SEMOVI-FOLIO-LEGACY',
    },
  ];

  it('1. calcula resumen SEMOVI con datos', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.resumen.total_infracciones).toBe(3);
    expect(result.resumen.registradas).toBe(1);
    expect(result.resumen.pagadas).toBe(1);
    expect(result.resumen.porcentaje_pagadas).toBeCloseTo(33.33, 1);
    expect(result.generated_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('2. incluye por_estatus', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_estatus).toEqual(
      expect.arrayContaining([
        { estatus: 'registrada', total: 1 },
        { estatus: 'pagada', total: 1 },
        { estatus: 'anulada', total: 1 },
      ]),
    );
  });

  it('3. incluye por_tipo', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_tipo.length).toBeGreaterThan(0);
    expect(result.por_tipo[0]?.motivo).toBeTruthy();
  });

  it('4. incluye por_zona', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_zona.some((z) => z.zona === 'Iztapalapa')).toBe(true);
  });

  it('5. incluye por_edad', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.por_edad).toHaveLength(6);
    expect(result.por_edad.find((e) => e.rango === 'No registrada')?.total).toBe(
      1,
    );
  });

  it('6. incluye tendencia_diaria', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.tendencia_diaria).toEqual([
      { fecha: '2026-07-08', total: 3 },
    ]);
  });

  it('7. calcula origen manuales/semovi', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});

    expect(result.origen).toEqual({ semovi: 2, manuales: 1 });
  });

  it('8. respeta filtros fecha_inicio/fecha_fin', async () => {
    const { db, where } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-08',
    });

    expect(where).toHaveBeenCalled();
    expect(result.filters).toEqual({
      fecha_inicio: '2026-07-01',
      fecha_fin: '2026-07-08',
    });
  });

  it('9. rechaza fecha_inicio > fecha_fin', async () => {
    const { db, select } = createEstadisticasSemoviDbMock([]);
    const service = new SemoviService({ db });

    const error = await service
      .obtenerEstadisticas({
        fecha_inicio: '2026-07-10',
        fecha_fin: '2026-07-01',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(SemoviError);
    expect((error as SemoviError).code).toBe('VALIDATION_ERROR');
    expect(select).not.toHaveBeenCalled();
  });

  it('10. no incluye campos sensibles', async () => {
    const { db } = createEstadisticasSemoviDbMock(filasBase);
    const service = new SemoviService({ db });

    const result = await service.obtenerEstadisticas({});
    const serializado = JSON.stringify(result);

    expect(serializado).not.toContain('oficial_id');
    expect(serializado).not.toContain('administrador_id');
    expect(serializado).not.toContain('offline_sync_id');
    expect(serializado).not.toContain('evidencia');
  });
});
