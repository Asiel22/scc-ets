import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { InfraccionStatus, LineaCaptura } from '../../db/schema.js';
import {
  FinanzasError,
  FinanzasService,
  generarCodigoLineaCaptura,
} from '../finanzas.service.js';

const INFRACCION_ID = '173ac5fb-1234-5678-9abc-def012345678';
const CODIGO_LINEA = 'SCC-20260708-123456';

function buildInfraccion(
  overrides: Partial<{
    id: string;
    placa_vehiculo: string;
    motivo: string;
    estatus: InfraccionStatus;
  }> = {},
) {
  return {
    id: INFRACCION_ID,
    placa_vehiculo: 'ABC123',
    motivo: 'Estacionamiento prohibido',
    estatus: 'en_deposito' as InfraccionStatus,
    ...overrides,
  };
}

function buildLinea(overrides: Partial<LineaCaptura> = {}): LineaCaptura {
  const now = new Date('2026-07-08T00:00:00.000Z');
  const vencimiento = new Date('2026-07-18T00:00:00.000Z');
  return {
    id: randomUUID(),
    infraccion_id: INFRACCION_ID,
    linea_captura: CODIGO_LINEA,
    monto: 1500,
    estatus: 'pendiente',
    fecha_vencimiento: vencimiento,
    pagada_at: null,
    referencia_pago: null,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

interface DbMockOptions {
  selectSteps?: unknown[][];
  insertRows?: LineaCaptura[];
  updateQueue?: LineaCaptura[][];
  listRows?: Array<{ linea: LineaCaptura; infraccion: ReturnType<typeof buildInfraccion> }>;
  countTotal?: number;
}

function createDbMock(options: DbMockOptions = {}) {
  let selectStep = 0;
  let updateStep = 0;

  const resolveSelectRows = () => {
    if (options.listRows) {
      return options.listRows;
    }
    const rows = options.selectSteps?.[selectStep] ?? [];
    selectStep += 1;
    return rows;
  };

    const buildWhereResult = () => {
      const rows = resolveSelectRows();
      return {
        limit: vi.fn().mockResolvedValue(rows),
        offset: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn(() => ({
          limit: vi.fn(() => {
            const chain = {
              offset: vi.fn().mockResolvedValue(rows),
              then(
                onFulfilled: (value: unknown) => unknown,
                onRejected?: (reason: unknown) => unknown,
              ) {
                return Promise.resolve(rows).then(onFulfilled, onRejected);
              },
            };
            return chain;
          }),
        })),
      };
    };

  const select = vi.fn(() => {
    const where = vi.fn(() => buildWhereResult());
    const innerJoin = vi.fn(() => ({ where }));
    const from = vi.fn(() => ({ where, innerJoin }));
    return { from };
  });

  const countWhere = vi
    .fn()
    .mockResolvedValue([{ total: options.countTotal ?? 0 }]);
  const countFrom = vi.fn(() => ({ innerJoin: vi.fn(() => ({ where: countWhere })) }));

  const originalSelect = select;
  const selectWithCount = vi.fn((arg?: unknown) => {
    if (arg && typeof arg === 'object' && 'total' in (arg as object)) {
      return { from: countFrom };
    }
    return originalSelect();
  });

  const updateReturning = vi.fn().mockImplementation(() => {
    const rows = options.updateQueue?.[updateStep] ?? [];
    updateStep += 1;
    return Promise.resolve(rows);
  });
  const updateWhere = vi.fn(() => ({ returning: updateReturning }));
  const set = vi.fn(() => ({ where: updateWhere }));
  const update = vi.fn(() => ({ set }));

  const insertReturning = vi.fn().mockResolvedValue(options.insertRows ?? []);
  const values = vi.fn(() => ({ returning: insertReturning }));
  const insert = vi.fn(() => ({ values }));

  const tx = { select: selectWithCount, update, insert };
  const transaction = vi.fn(
    async (cb: (txArg: typeof tx) => Promise<unknown>) => cb(tx),
  );

  const db = {
    select: selectWithCount,
    insert,
    update,
    transaction,
  } as unknown as DB;

  return { db, transaction, insert, update };
}

const adminActor = { id: randomUUID(), rol: 'admin_scc' as const };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('generarCodigoLineaCaptura', () => {
  it('respeta formato SCC-YYYYMMDD-XXXXXX', () => {
    const codigo = generarCodigoLineaCaptura(new Date('2026-07-08T12:00:00.000Z'));
    expect(codigo).toMatch(/^SCC-20260708-\d{6}$/);
  });
});

describe('generarReferenciaPagoPortalDemo', () => {
  it('respeta formato PORTAL-DEMO-XXXXXX', async () => {
    const { generarReferenciaPagoPortalDemo } = await import(
      '../finanzas.service.js'
    );
    expect(generarReferenciaPagoPortalDemo()).toMatch(/^PORTAL-DEMO-\d{6}$/);
  });
});

describe('FinanzasService.generarLineaCaptura', () => {
  it('genera línea nueva', async () => {
    const infraccion = buildInfraccion();
    const linea = buildLinea();
    const { db } = createDbMock({
      selectSteps: [[infraccion], []],
      insertRows: [linea],
    });
    const service = new FinanzasService({ db });

    const result = await service.generarLineaCaptura(adminActor, {
      infraccion_id: INFRACCION_ID,
      monto: 1500,
    });

    expect(result.idempotente).toBe(false);
    expect(result.linea.monto).toBe(1500);
    expect(result.linea.estatus).toBe('pendiente');
    expect(result.linea.folio_infraccion).toBe('173AC5FB');
  });

  it('no genera para infracción anulada', async () => {
    const { db } = createDbMock({
      selectSteps: [[buildInfraccion({ estatus: 'anulada' })]],
    });
    const service = new FinanzasService({ db });

    const error = await service
      .generarLineaCaptura(adminActor, {
        infraccion_id: INFRACCION_ID,
        monto: 1500,
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(FinanzasError);
    expect((error as FinanzasError).code).toBe('INVALID_STATUS');
  });

  it('devuelve línea pendiente vigente idempotente', async () => {
    const infraccion = buildInfraccion();
    const linea = buildLinea();
    const { db } = createDbMock({
      selectSteps: [
        [infraccion],
        [{ linea, infraccion }],
      ],
    });
    const service = new FinanzasService({ db });

    const result = await service.generarLineaCaptura(adminActor, {
      infraccion_id: INFRACCION_ID,
      monto: 1500,
    });

    expect(result.idempotente).toBe(true);
    expect(result.linea.linea_captura).toBe(CODIGO_LINEA);
  });

  it('rechaza validaciones de monto, días e UUID', async () => {
    const { db } = createDbMock();
    const service = new FinanzasService({ db });

    const errorUuid = await service
      .generarLineaCaptura(adminActor, {
        infraccion_id: 'no-es-uuid',
        monto: 1500,
      })
      .catch((e: unknown) => e);
    expect((errorUuid as FinanzasError).code).toBe('VALIDATION_ERROR');

    const errorMonto = await service
      .generarLineaCaptura(adminActor, {
        infraccion_id: INFRACCION_ID,
        monto: 0,
      })
      .catch((e: unknown) => e);
    expect((errorMonto as FinanzasError).code).toBe('VALIDATION_ERROR');

    const errorDias = await service
      .generarLineaCaptura(adminActor, {
        infraccion_id: INFRACCION_ID,
        monto: 1500,
        dias_vigencia: 90,
      })
      .catch((e: unknown) => e);
    expect((errorDias as FinanzasError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza infracción inexistente', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new FinanzasService({ db });

    const error = await service
      .generarLineaCaptura(adminActor, {
        infraccion_id: INFRACCION_ID,
        monto: 1500,
      })
      .catch((e: unknown) => e);

    expect((error as FinanzasError).code).toBe('INFRACCION_NOT_FOUND');
  });
});

describe('FinanzasService.consultarLineaCaptura', () => {
  it('consulta pública por línea', async () => {
    const infraccion = buildInfraccion();
    const linea = buildLinea();
    const { db } = createDbMock({
      selectSteps: [[{ linea, infraccion }]],
    });
    const service = new FinanzasService({ db });

    const result = await service.consultarLineaCaptura(CODIGO_LINEA);

    expect(result.linea.linea_captura).toBe(CODIGO_LINEA);
    expect(result.infraccion.placa_vehiculo).toBe('ABC123');
    expect(result.infraccion.folio_infraccion).toBe('173AC5FB');
  });

  it('rechaza línea inexistente', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new FinanzasService({ db });

    const error = await service
      .consultarLineaCaptura('SCC-00000000-000000')
      .catch((e: unknown) => e);

    expect((error as FinanzasError).code).toBe('LINEA_NOT_FOUND');
  });
});

describe('FinanzasService.simularPago', () => {
  it('simula pago exitoso y actualiza infracción', async () => {
    const infraccion = buildInfraccion();
    const linea = buildLinea();
    const lineaPagada = buildLinea({
      estatus: 'pagada',
      pagada_at: new Date('2026-07-09T00:00:00.000Z'),
      referencia_pago: 'BANCO-123456',
    });
    const { db, transaction } = createDbMock({
      selectSteps: [[{ linea, infraccion }]],
      updateQueue: [[lineaPagada]],
    });
    const service = new FinanzasService({ db });

    const result = await service.simularPago(adminActor, CODIGO_LINEA, {
      referencia_pago: 'BANCO-123456',
    });

    expect(transaction).toHaveBeenCalled();
    expect(result.idempotente).toBe(false);
    expect(result.linea.estatus).toBe('pagada');
    expect(result.linea.referencia_pago).toBe('BANCO-123456');
  });

  it('simular pago dos veces devuelve idempotente=true', async () => {
    const infraccion = buildInfraccion({ estatus: 'pagada' });
    const linea = buildLinea({
      estatus: 'pagada',
      pagada_at: new Date('2026-07-09T00:00:00.000Z'),
      referencia_pago: 'BANCO-123456',
    });
    const { db } = createDbMock({
      selectSteps: [[{ linea, infraccion }]],
    });
    const service = new FinanzasService({ db });

    const result = await service.simularPago(adminActor, CODIGO_LINEA, {});

    expect(result.idempotente).toBe(true);
    expect(result.linea.estatus).toBe('pagada');
  });

  it('rechaza pago de línea vencida o cancelada', async () => {
    const infraccion = buildInfraccion();
    const lineaVencida = buildLinea({ estatus: 'vencida' });
    const { db } = createDbMock({
      selectSteps: [[{ linea: lineaVencida, infraccion }]],
    });
    const service = new FinanzasService({ db });

    const errorVencida = await service
      .simularPago(adminActor, CODIGO_LINEA, {})
      .catch((e: unknown) => e);
    expect((errorVencida as FinanzasError).code).toBe('INVALID_STATUS');

    const lineaCancelada = buildLinea({ estatus: 'cancelada' });
    const { db: dbCancelada } = createDbMock({
      selectSteps: [[{ linea: lineaCancelada, infraccion }]],
    });
    const serviceCancelada = new FinanzasService({ db: dbCancelada });

    const errorCancelada = await serviceCancelada
      .simularPago(adminActor, CODIGO_LINEA, {})
      .catch((e: unknown) => e);
    expect((errorCancelada as FinanzasError).code).toBe('INVALID_STATUS');
  });

  it('rechaza línea inexistente al simular pago', async () => {
    const { db } = createDbMock({ selectSteps: [[]] });
    const service = new FinanzasService({ db });

    const error = await service
      .simularPago(adminActor, CODIGO_LINEA, {})
      .catch((e: unknown) => e);

    expect((error as FinanzasError).code).toBe('LINEA_NOT_FOUND');
  });
});

describe('FinanzasService.listarPagos', () => {
  it('lista pagos con filtro estatus', async () => {
    const infraccion = buildInfraccion();
    const linea = buildLinea({ estatus: 'pagada', pagada_at: new Date() });
    const { db } = createDbMock({
      listRows: [{ linea, infraccion }],
      countTotal: 1,
    });
    const service = new FinanzasService({ db });

    const result = await service.listarPagos(adminActor, {
      estatus: 'pagada',
      page: 1,
      limit: 10,
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.estatus).toBe('pagada');
  });

  it('lista pagos con filtro placa', async () => {
    const infraccion = buildInfraccion({ placa_vehiculo: 'XYZ999' });
    const linea = buildLinea();
    const { db } = createDbMock({
      listRows: [{ linea, infraccion }],
      countTotal: 1,
    });
    const service = new FinanzasService({ db });

    const result = await service.listarPagos(adminActor, {
      placa_vehiculo: 'xyz 999',
      page: 1,
      limit: 10,
    });

    expect(result.items[0]?.placa_vehiculo).toBe('XYZ999');
  });
});

describe('FinanzasService.listarHistorial', () => {
  it('historial por placa', async () => {
    const infraccion = buildInfraccion({ placa_vehiculo: 'ASEL22' });
    const linea = buildLinea();
    const { db } = createDbMock({
      listRows: [{ linea, infraccion }],
      countTotal: 1,
    });
    const service = new FinanzasService({ db });

    const result = await service.listarHistorial(adminActor, {
      placa_vehiculo: 'ASEL22',
      page: 1,
      limit: 10,
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.placa_vehiculo).toBe('ASEL22');
  });
});
