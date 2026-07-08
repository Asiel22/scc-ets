import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('bcryptjs', () => ({
  default: {
    hash: vi.fn().mockResolvedValue('hashed-password'),
  },
}));

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { Usuario } from '../../db/schema.js';
import {
  AdminUsuariosError,
  AdminUsuariosService,
} from '../admin-usuarios.service.js';

function buildUsuario(overrides: Partial<Usuario> = {}): Usuario {
  return {
    id: randomUUID(),
    placa_empleado: 'TRANS-001',
    password_hash: 'hashed-password',
    rol: 'transito',
    device_id: 'device-abc',
    requires_password_change: true,
    activo: true,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

interface UsuariosDbMockOptions {
  selectRows?: Usuario[];
  selectByPlaca?: Usuario | null;
  selectById?: Usuario | null;
  insertRow?: Usuario | null;
  updateRow?: Usuario | null;
  totalCount?: number;
}

function createUsuariosDbMock(options: UsuariosDbMockOptions = {}) {
  let selectCall = 0;

  const select = vi.fn(() => {
    selectCall += 1;

    if (selectCall === 1 && options.selectRows !== undefined) {
      const offset = vi.fn().mockResolvedValue(options.selectRows);
      const limit = vi.fn(() => ({ offset }));
      const orderBy = vi.fn(() => ({ limit }));
      const where = vi.fn(() => ({ orderBy }));
      const from = vi.fn(() => ({ where }));
      return { from };
    }

    if (selectCall === 2 && options.totalCount !== undefined) {
      const where = vi
        .fn()
        .mockResolvedValue([{ total: options.totalCount }]);
      const from = vi.fn(() => ({ where }));
      return { from };
    }

    const limit = vi
      .fn()
      .mockResolvedValue(
        options.selectByPlaca !== undefined
          ? options.selectByPlaca
            ? [options.selectByPlaca]
            : []
          : options.selectById !== undefined
            ? options.selectById
              ? [options.selectById]
              : []
            : [],
      );
    const where = vi.fn(() => ({ limit }));
    const from = vi.fn(() => ({ where }));
    return { from };
  });

  const returningInsert = vi
    .fn()
    .mockResolvedValue(options.insertRow ? [options.insertRow] : []);
  const values = vi.fn(() => ({ returning: returningInsert }));
  const insert = vi.fn(() => ({ values }));

  const returningUpdate = vi
    .fn()
    .mockResolvedValue(options.updateRow ? [options.updateRow] : []);
  const whereUpdate = vi.fn(() => ({ returning: returningUpdate }));
  const set = vi.fn(() => ({ where: whereUpdate }));
  const update = vi.fn(() => ({ set }));

  const db = { select, insert, update } as unknown as DB;
  return { db, insert, update, set, whereUpdate };
}

describe('AdminUsuariosService', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('admin crea usuario operativo', async () => {
    const insertado = buildUsuario({
      placa_empleado: 'GRUA-002',
      rol: 'operador_grua',
    });
    const { db } = createUsuariosDbMock({
      selectByPlaca: null,
      insertRow: insertado,
    });
    const service = new AdminUsuariosService({ db });

    const result = await service.crearUsuario({
      placa_empleado: 'grua-002',
      rol: 'operador_grua',
      password_temporal: 'Grua1234$$',
    });

    expect(result.placa_empleado).toBe('GRUA-002');
    expect(result.rol).toBe('operador_grua');
    expect(result.activo).toBe(true);
  });

  it('no expone password_hash al crear usuario', async () => {
    const insertado = buildUsuario({ placa_empleado: 'TRANS-002' });
    const { db } = createUsuariosDbMock({
      selectByPlaca: null,
      insertRow: insertado,
    });
    const service = new AdminUsuariosService({ db });

    const result = await service.crearUsuario({
      placa_empleado: 'TRANS-002',
      rol: 'transito',
      password_temporal: 'Trans1234$$',
    });

    expect(result).not.toHaveProperty('password_hash');
    expect(result).not.toHaveProperty('device_id');
  });

  it('rechaza rol inválido', async () => {
    const { db } = createUsuariosDbMock();
    const service = new AdminUsuariosService({ db });

    const error = await service
      .crearUsuario({
        placa_empleado: 'BAD-001',
        rol: 'superadmin',
        password_temporal: 'Bad1234$$',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminUsuariosError);
    expect((error as AdminUsuariosError).code).toBe('VALIDATION_ERROR');
  });

  it('rechaza placa duplicada', async () => {
    const existente = buildUsuario({ placa_empleado: 'GRUA-002' });
    const { db } = createUsuariosDbMock({ selectByPlaca: existente });
    const service = new AdminUsuariosService({ db });

    const error = await service
      .crearUsuario({
        placa_empleado: 'GRUA-002',
        rol: 'operador_grua',
        password_temporal: 'Grua1234$$',
      })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AdminUsuariosError);
    expect((error as AdminUsuariosError).code).toBe('USUARIO_DUPLICADO');
  });

  it('actualiza usuario operativo', async () => {
    const actual = buildUsuario({ rol: 'transito', activo: true });
    const actualizado = buildUsuario({
      ...actual,
      rol: 'operador_grua',
      activo: false,
    });
    const { db } = createUsuariosDbMock({
      selectById: actual,
      updateRow: actualizado,
    });
    const service = new AdminUsuariosService({ db });

    const result = await service.actualizarUsuario(actual.id, {
      rol: 'operador_grua',
      activo: false,
    });

    expect(result.rol).toBe('operador_grua');
    expect(result.activo).toBe(false);
  });

  it('resetea password y limpia device_id al actualizar password_temporal', async () => {
    const actual = buildUsuario({ device_id: 'device-viejo' });
    const actualizado = buildUsuario({
      ...actual,
      device_id: null,
      requires_password_change: false,
    });
    const { db, set } = createUsuariosDbMock({
      selectById: actual,
      updateRow: actualizado,
    });
    const service = new AdminUsuariosService({ db });

    await service.actualizarUsuario(actual.id, {
      password_temporal: 'Nueva1234$$',
      requires_password_change: false,
    });

    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({
        device_id: null,
        password_hash: 'hashed-password',
      }),
    );
  });
});
