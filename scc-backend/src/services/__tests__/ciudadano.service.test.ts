import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { LineaCaptura } from '../../db/schema.js';
import {
  CiudadanoError,
  CiudadanoService,
} from '../ciudadano.service.js';
import {
  FinanzasError,
  FinanzasService,
} from '../finanzas.service.js';
import { QuejasError, QuejasService } from '../quejas.service.js';
import {
  NotificacionesCiudadanasService,
} from '../notificaciones-ciudadanas.service.js';
import { construirFolioCiudadano } from '../../utils/folio-ciudadano.js';

const INFRACCION_ID = '8ac1c654-1234-5678-9abc-def012345678';
const FOLIO_CIUDADANO = '8AC1C654';
const PLACA = 'CARL12';
const MOTIVO_VALIDO =
  'Quiero reportar maltrato durante el proceso de revisión vehicular.';

function buildInfraccionRow() {
  return {
    id: INFRACCION_ID,
    placa_vehiculo: PLACA,
    motivo: 'Cajón de servicios especiales',
    edad_conductor: 32,
    estatus: 'esperando_grua' as const,
    direccion_formateada: 'Av. Principal 123',
    created_at: new Date('2026-07-01T00:00:00.000Z'),
  };
}

function buildLinea(overrides: Partial<LineaCaptura> = {}): LineaCaptura {
  return {
    id: randomUUID(),
    infraccion_id: INFRACCION_ID,
    linea_captura: 'SCC-20260708-123456',
    monto: 1500,
    estatus: 'pendiente',
    fecha_vencimiento: new Date('2026-07-18T00:00:00.000Z'),
    pagada_at: null,
    referencia_pago: null,
    created_at: new Date('2026-07-08T00:00:00.000Z'),
    updated_at: new Date('2026-07-08T00:00:00.000Z'),
    ...overrides,
  };
}

interface DbMockOptions {
  selectSteps?: unknown[][];
  countTotal?: number;
}

function createDbMock(options: DbMockOptions = {}) {
  let selectStep = 0;

  const resolveRows = () => {
    const rows = options.selectSteps?.[selectStep] ?? [];
    selectStep += 1;
    return rows;
  };

  const buildWhereResult = () => {
    const rows = resolveRows();
    const orderBy = vi.fn(() => {
      const chain = {
        limit: vi.fn(() => ({
          offset: vi.fn().mockResolvedValue(rows),
        })),
        then(
          onFulfilled: (value: unknown) => unknown,
          onRejected?: (reason: unknown) => unknown,
        ) {
          return Promise.resolve(rows).then(onFulfilled, onRejected);
        },
      };
      return chain;
    });

    return {
      limit: vi.fn(() => ({
        offset: vi.fn().mockResolvedValue(rows),
      })),
      orderBy,
      then(
        onFulfilled: (value: unknown) => unknown,
        onRejected?: (reason: unknown) => unknown,
      ) {
        return Promise.resolve(rows).then(onFulfilled, onRejected);
      },
    };
  };

  const select = vi.fn(() => {
    const where = vi.fn(() => buildWhereResult());
    const from = vi.fn(() => ({ where }));
    return { from };
  });

  const countWhere = vi
    .fn()
    .mockResolvedValue([{ total: options.countTotal ?? 0 }]);
  const countFrom = vi.fn(() => ({ where: countWhere }));

  const originalSelect = select;
  const selectWithCount = vi.fn((arg?: unknown) => {
    if (arg && typeof arg === 'object' && 'total' in (arg as object)) {
      return { from: countFrom };
    }
    return originalSelect();
  });

  const db = { select: selectWithCount } as unknown as DB;
  return { db };
}

function buildNotificacionesMock(
  overrides: Partial<{
    contarNoVistasPorPlaca: ReturnType<typeof vi.fn>;
    obtenerInfraccionIdsConNotificacionNoVista: ReturnType<typeof vi.fn>;
    listarNotificacionesPorPlaca: ReturnType<typeof vi.fn>;
    marcarNotificacionesVistas: ReturnType<typeof vi.fn>;
  }> = {},
) {
  return {
    contarNoVistasPorPlaca: vi.fn().mockResolvedValue(0),
    obtenerInfraccionIdsConNotificacionNoVista: vi
      .fn()
      .mockResolvedValue(new Set<string>()),
    listarNotificacionesPorPlaca: vi.fn(),
    marcarNotificacionesVistas: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CiudadanoService.listarInfraccionesPorPlaca', () => {
  it('1. consulta infracciones por placa', async () => {
    const infraccion = buildInfraccionRow();
    const linea = buildLinea();
    const { db } = createDbMock({
      selectSteps: [[infraccion], [linea]],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock();
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca(PLACA, {
      page: 1,
      limit: 10,
    });

    expect(result.placa_vehiculo).toBe(PLACA);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.folio_ciudadano).toBe(FOLIO_CIUDADANO);
    expect(result.notificaciones.total_no_vistas).toBe(0);
  });

  it('2. normaliza placa en path', async () => {
    const infraccion = buildInfraccionRow();
    const { db } = createDbMock({
      selectSteps: [[infraccion], []],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock();
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca('ca rl-12', {});

    expect(result.placa_vehiculo).toBe(PLACA);
  });

  it('3. no expone UUID completo en respuesta pública', async () => {
    const infraccion = buildInfraccionRow();
    const { db } = createDbMock({
      selectSteps: [[infraccion], []],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock();
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca(PLACA, {});
    const serializado = JSON.stringify(result);

    expect(serializado).not.toContain(INFRACCION_ID);
    expect(result.items[0]?.folio_ciudadano).toBe(
      construirFolioCiudadano(INFRACCION_ID),
    );
  });

  it('4. incluye pago si existe línea vigente o pagada', async () => {
    const infraccion = buildInfraccionRow();
    const linea = buildLinea();
    const { db } = createDbMock({
      selectSteps: [[infraccion], [linea]],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock();
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca(PLACA, {});

    expect(result.items[0]?.pago).toEqual({
      linea_captura: 'SCC-20260708-123456',
      monto: 1500,
      estatus: 'pendiente',
      fecha_vencimiento: linea.fecha_vencimiento,
    });
  });

  it('10. incluye total_no_vistas en respuesta', async () => {
    const infraccion = buildInfraccionRow();
    const { db } = createDbMock({
      selectSteps: [[infraccion], []],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock({
      contarNoVistasPorPlaca: vi.fn().mockResolvedValue(2),
    });
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca(PLACA, {});

    expect(result.notificaciones.total_no_vistas).toBe(2);
  });

  it('11. infracción incluye nueva=true si tiene notificación no vista', async () => {
    const infraccion = buildInfraccionRow();
    const { db } = createDbMock({
      selectSteps: [[infraccion], []],
      countTotal: 1,
    });
    const notificacionesMock = buildNotificacionesMock({
      obtenerInfraccionIdsConNotificacionNoVista: vi
        .fn()
        .mockResolvedValue(new Set([INFRACCION_ID])),
    });
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarInfraccionesPorPlaca(PLACA, {});

    expect(result.items[0]?.nueva).toBe(true);
  });
});

describe('CiudadanoService.generarLineaCapturaPorPlaca', () => {
  it('5. genera línea por placa + folio_ciudadano', async () => {
    const infraccion = {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
      motivo: 'Cajón de servicios especiales',
      estatus: 'en_deposito' as const,
    };
    const { db } = createDbMock({
      selectSteps: [[infraccion]],
    });

    const finanzasMock = {
      generarLineaCapturaPorInfraccion: vi.fn().mockResolvedValue({
        idempotente: false,
        linea: {
          id: randomUUID(),
          infraccion_id: INFRACCION_ID,
          folio_infraccion: FOLIO_CIUDADANO,
          placa_vehiculo: PLACA,
          linea_captura: 'SCC-20260708-123456',
          monto: 1500,
          estatus: 'pendiente',
          fecha_vencimiento: new Date('2026-07-18T00:00:00.000Z'),
          pagada_at: null,
          referencia_pago: null,
          created_at: new Date(),
          updated_at: new Date(),
        },
      }),
    };

    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const result = await service.generarLineaCapturaPorPlaca(PLACA, {
      folio_ciudadano: FOLIO_CIUDADANO,
    });

    expect(result.idempotente).toBe(false);
    expect(result.linea.folio_ciudadano).toBe(FOLIO_CIUDADANO);
    expect(result.linea.linea_captura).toBe('SCC-20260708-123456');
    expect(JSON.stringify(result)).not.toContain(INFRACCION_ID);
  });

  it('6. línea idempotente si ya existe vigente', async () => {
    const infraccion = {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
      motivo: 'Cajón de servicios especiales',
      estatus: 'en_deposito' as const,
    };
    const { db } = createDbMock({ selectSteps: [[infraccion]] });

    const finanzasMock = {
      generarLineaCapturaPorInfraccion: vi.fn().mockResolvedValue({
        idempotente: true,
        linea: {
          folio_infraccion: FOLIO_CIUDADANO,
          placa_vehiculo: PLACA,
          linea_captura: 'SCC-20260708-123456',
          monto: 1500,
          estatus: 'pendiente',
          fecha_vencimiento: new Date('2026-07-18T00:00:00.000Z'),
        },
      }),
    };

    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const result = await service.generarLineaCapturaPorPlaca(PLACA, {
      folio_ciudadano: FOLIO_CIUDADANO,
    });

    expect(result.idempotente).toBe(true);
  });

  it('7. rechaza folio inexistente para placa', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new CiudadanoService({ db });

    const error = await service
      .generarLineaCapturaPorPlaca(PLACA, {
        folio_ciudadano: '00000000',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(CiudadanoError);
    expect((error as CiudadanoError).code).toBe('INFRACCION_NOT_FOUND');
  });

  it('rechaza infracción anulada vía finanzas', async () => {
    const infraccion = {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
      motivo: 'Cajón de servicios especiales',
      estatus: 'anulada' as const,
    };
    const { db } = createDbMock({ selectSteps: [[infraccion]] });
    const finanzasMock = {
      generarLineaCapturaPorInfraccion: vi
        .fn()
        .mockRejectedValue(
          new FinanzasError(
            'INVALID_STATUS',
            'No se puede generar línea de captura para una infracción anulada.',
          ),
        ),
    };
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const error = await service
      .generarLineaCapturaPorPlaca(PLACA, { folio_ciudadano: FOLIO_CIUDADANO })
      .catch((e: unknown) => e);

    expect((error as CiudadanoError).code).toBe('INVALID_STATUS');
  });
});

describe('CiudadanoService.crearQuejaPorPlaca', () => {
  it('8. crea queja general por placa', async () => {
    const quejasMock = {
      crearQueja: vi.fn().mockResolvedValue({
        id: randomUUID(),
        tipo: 'general',
        infraccion_id: null,
        folio_infraccion: null,
        placa_vehiculo: PLACA,
        motivo_queja: MOTIVO_VALIDO,
        respuesta_admin: null,
        estatus: 'recibida',
        created_at: new Date(),
        updated_at: new Date(),
      }),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      quejasService: quejasMock as unknown as QuejasService,
    });

    const result = await service.crearQuejaPorPlaca(PLACA, {
      tipo: 'general',
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.tipo).toBe('general');
    expect(result.placa_vehiculo).toBe(PLACA);
    expect(result.folio_infraccion).toBeNull();
  });

  it('9. crea queja vinculada por placa + folio_ciudadano', async () => {
    const infraccion = {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
      motivo: 'Cajón de servicios especiales',
      estatus: 'en_deposito' as const,
    };
    const { db } = createDbMock({ selectSteps: [[infraccion]] });
    const quejasMock = {
      crearQueja: vi.fn().mockResolvedValue({
        id: randomUUID(),
        tipo: 'infraccion',
        infraccion_id: INFRACCION_ID,
        folio_infraccion: FOLIO_CIUDADANO,
        placa_vehiculo: PLACA,
        motivo_queja: MOTIVO_VALIDO,
        respuesta_admin: null,
        estatus: 'recibida',
        created_at: new Date(),
        updated_at: new Date(),
      }),
    };
    const service = new CiudadanoService({
      db,
      quejasService: quejasMock as unknown as QuejasService,
    });

    const result = await service.crearQuejaPorPlaca(PLACA, {
      tipo: 'infraccion',
      folio_ciudadano: FOLIO_CIUDADANO,
      motivo_queja: MOTIVO_VALIDO,
    });

    expect(result.tipo).toBe('infraccion');
    expect(result.folio_infraccion).toBe(FOLIO_CIUDADANO);
    expect(quejasMock.crearQueja).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'infraccion',
        referencia_infraccion: FOLIO_CIUDADANO,
        placa_vehiculo: PLACA,
      }),
    );
  });

  it('10. rechaza queja vinculada sin folio', async () => {
    const { db } = createDbMock();
    const service = new CiudadanoService({ db });

    const error = await service
      .crearQuejaPorPlaca(PLACA, {
        tipo: 'infraccion',
        motivo_queja: MOTIVO_VALIDO,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(CiudadanoError);
    expect((error as CiudadanoError).code).toBe('VALIDATION_ERROR');
  });

  it('propaga error de quejas cuando folio no existe', async () => {
    const infraccion = {
      id: INFRACCION_ID,
      placa_vehiculo: PLACA,
      motivo: 'Cajón de servicios especiales',
      estatus: 'en_deposito' as const,
    };
    const { db } = createDbMock({ selectSteps: [[infraccion]] });
    const quejasMock = {
      crearQueja: vi
        .fn()
        .mockRejectedValue(
          new QuejasError(
            'INFRACCION_NOT_FOUND',
            'La infracción asociada a la queja no existe.',
          ),
        ),
    };
    const service = new CiudadanoService({
      db,
      quejasService: quejasMock as unknown as QuejasService,
    });

    const error = await service
      .crearQuejaPorPlaca(PLACA, {
        tipo: 'infraccion',
        folio_ciudadano: FOLIO_CIUDADANO,
        motivo_queja: MOTIVO_VALIDO,
      })
      .catch((e: unknown) => e);

    expect((error as CiudadanoError).code).toBe('INFRACCION_NOT_FOUND');
  });
});

describe('CiudadanoService.registrarPagoDemo', () => {
  const CODIGO_LINEA = 'SCC-20260708-123456';

  it('1. pago demo público exitoso', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi.fn().mockResolvedValue({
        idempotente: false,
        linea: {
          linea_captura: CODIGO_LINEA,
          estatus: 'pagada',
          pagada_at: new Date('2026-07-09T00:00:00.000Z'),
          referencia_pago: 'PORTAL-DEMO-123456',
          monto: 1500,
        },
      }),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const result = await service.registrarPagoDemo(CODIGO_LINEA, {
      referencia_pago: 'PORTAL-DEMO-123456',
    });

    expect(result.idempotente).toBe(false);
    expect(result.linea.estatus).toBe('pagada');
    expect(result.linea.referencia_pago).toBe('PORTAL-DEMO-123456');
    expect(finanzasMock.registrarPagoLineaCaptura).toHaveBeenCalledWith(
      CODIGO_LINEA,
      expect.objectContaining({
        referencia_pago: 'PORTAL-DEMO-123456',
      }),
    );
  });

  it('2. delega actualización de infracción a finanzas', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi.fn().mockResolvedValue({
        idempotente: false,
        linea: {
          linea_captura: CODIGO_LINEA,
          estatus: 'pagada',
          pagada_at: new Date(),
          referencia_pago: 'PORTAL-DEMO-999999',
          monto: 1500,
        },
      }),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    await service.registrarPagoDemo(CODIGO_LINEA, {});

    expect(finanzasMock.registrarPagoLineaCaptura).toHaveBeenCalledOnce();
  });

  it('3. pago demo idempotente si ya pagada', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi.fn().mockResolvedValue({
        idempotente: true,
        linea: {
          linea_captura: CODIGO_LINEA,
          estatus: 'pagada',
          pagada_at: new Date('2026-07-09T00:00:00.000Z'),
          referencia_pago: 'PORTAL-DEMO-123456',
          monto: 1500,
        },
      }),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const result = await service.registrarPagoDemo(CODIGO_LINEA, {});

    expect(result.idempotente).toBe(true);
  });

  it('4. rechaza línea inexistente', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi
        .fn()
        .mockRejectedValue(
          new FinanzasError('LINEA_NOT_FOUND', 'La línea de captura no existe.'),
        ),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const error = await service
      .registrarPagoDemo('SCC-00000000-000000', {})
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(CiudadanoError);
    expect((error as CiudadanoError).code).toBe('LINEA_NOT_FOUND');
  });

  it('5. rechaza línea vencida o cancelada', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi
        .fn()
        .mockRejectedValue(
          new FinanzasError(
            'INVALID_STATUS',
            "No se puede registrar el pago de una línea con estatus 'vencida'.",
          ),
        ),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    const error = await service
      .registrarPagoDemo(CODIGO_LINEA, {})
      .catch((e: unknown) => e);

    expect((error as CiudadanoError).code).toBe('INVALID_STATUS');
  });
});

describe('CiudadanoService acceso público', () => {
  it('11. no requiere actor admin para operaciones ciudadanas', async () => {
    const { db } = createDbMock({ selectSteps: [[], []], countTotal: 0 });
    const notificacionesMock = buildNotificacionesMock();
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    await expect(
      service.listarInfraccionesPorPlaca(PLACA, {}),
    ).resolves.toBeDefined();
  });

  it('6. pago demo no requiere JWT ni rol admin', async () => {
    const finanzasMock = {
      registrarPagoLineaCaptura: vi.fn().mockResolvedValue({
        idempotente: false,
        linea: {
          linea_captura: 'SCC-20260708-123456',
          estatus: 'pagada',
          pagada_at: new Date(),
          referencia_pago: 'PORTAL-DEMO-123456',
          monto: 1500,
        },
      }),
    };
    const { db } = createDbMock();
    const service = new CiudadanoService({
      db,
      finanzasService: finanzasMock as unknown as FinanzasService,
    });

    await expect(
      service.registrarPagoDemo('SCC-20260708-123456', {}),
    ).resolves.toBeDefined();
  });
});

describe('CiudadanoService notificaciones (HU020)', () => {
  it('delega listarNotificacionesPorPlaca al servicio de notificaciones', async () => {
    const { db } = createDbMock();
    const notificacionesMock = buildNotificacionesMock({
      listarNotificacionesPorPlaca: vi.fn().mockResolvedValue({
        placa_vehiculo: PLACA,
        total_no_vistas: 1,
        items: [],
      }),
    });
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.listarNotificacionesPorPlaca(PLACA, {
      solo_no_vistas: true,
    });

    expect(result.total_no_vistas).toBe(1);
    expect(notificacionesMock.listarNotificacionesPorPlaca).toHaveBeenCalledWith(
      PLACA,
      { solo_no_vistas: true },
    );
  });

  it('delega marcarNotificacionesVistas al servicio de notificaciones', async () => {
    const { db } = createDbMock();
    const notificacionesMock = buildNotificacionesMock({
      marcarNotificacionesVistas: vi.fn().mockResolvedValue({ marcadas: 2 }),
    });
    const service = new CiudadanoService({
      db,
      notificacionesService:
        notificacionesMock as unknown as NotificacionesCiudadanasService,
    });

    const result = await service.marcarNotificacionesVistas(PLACA, {});

    expect(result.marcadas).toBe(2);
    expect(notificacionesMock.marcarNotificacionesVistas).toHaveBeenCalledWith(
      PLACA,
      {},
    );
  });
});
