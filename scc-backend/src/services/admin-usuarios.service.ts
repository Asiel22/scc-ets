import bcrypt from 'bcryptjs';
import { and, count, desc, eq, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  roleEnum,
  usuarios,
  type Role,
  type Usuario,
} from '../db/schema.js';

const idSchema = z.uuid();
const BCRYPT_SALT_ROUNDS = 10;

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

export const listarUsuariosQuerySchema = z.object({
  rol: z.enum(roleEnum.enumValues).optional(),
  activo: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((valor) => {
      if (valor === undefined) {
        return undefined;
      }
      if (typeof valor === 'boolean') {
        return valor;
      }
      return valor === 'true';
    }),
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export const crearUsuarioBodySchema = z.object({
  placa_empleado: z.string().trim().min(1).max(50),
  rol: z.enum(roleEnum.enumValues),
  password_temporal: z.string().min(8, 'La contraseña temporal debe tener al menos 8 caracteres.'),
  requires_password_change: z.boolean().default(true),
});

export const actualizarUsuarioBodySchema = z
  .object({
    rol: z.enum(roleEnum.enumValues).optional(),
    activo: z.boolean().optional(),
    requires_password_change: z.boolean().optional(),
    password_temporal: z
      .string()
      .min(8, 'La contraseña temporal debe tener al menos 8 caracteres.')
      .optional(),
  })
  .refine(
    (data) =>
      data.rol !== undefined ||
      data.activo !== undefined ||
      data.requires_password_change !== undefined ||
      data.password_temporal !== undefined,
    { message: 'Debe enviar al menos un campo para actualizar.' },
  );

export interface UsuarioOperativoItem {
  id: string;
  placa_empleado: string;
  rol: Role;
  activo: boolean;
  requires_password_change: boolean;
  created_at: Date;
}

export interface ListarUsuariosPaginacion {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_next_page: boolean;
  has_previous_page: boolean;
}

export interface ListarUsuariosResult {
  items: UsuarioOperativoItem[];
  pagination: ListarUsuariosPaginacion;
}

export type AdminUsuariosErrorCode =
  | 'VALIDATION_ERROR'
  | 'USUARIO_DUPLICADO'
  | 'USUARIO_NOT_FOUND';

export type AdminUsuariosErrorDetails = Record<string, unknown>;

export class AdminUsuariosError extends Error {
  public readonly code: AdminUsuariosErrorCode;
  public readonly details?: AdminUsuariosErrorDetails;

  constructor(
    code: AdminUsuariosErrorCode,
    message: string,
    details?: AdminUsuariosErrorDetails,
  ) {
    super(message);
    this.name = 'AdminUsuariosError';
    this.code = code;
    this.details = details;
  }
}

export interface AdminUsuariosServiceOptions {
  db?: DB;
  bcryptSaltRounds?: number;
}

function sanitizarUsuario(usuario: Usuario): UsuarioOperativoItem {
  return {
    id: usuario.id,
    placa_empleado: usuario.placa_empleado,
    rol: usuario.rol,
    activo: usuario.activo,
    requires_password_change: usuario.requires_password_change,
    created_at: usuario.created_at,
  };
}

export class AdminUsuariosService {
  private readonly db: DB;
  private readonly bcryptSaltRounds: number;

  constructor(options: AdminUsuariosServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
    this.bcryptSaltRounds = options.bcryptSaltRounds ?? BCRYPT_SALT_ROUNDS;
  }

  public async listarUsuarios(query: unknown): Promise<ListarUsuariosResult> {
    const parsed = listarUsuariosQuerySchema.safeParse(query ?? {});
    if (!parsed.success) {
      throw new AdminUsuariosError(
        'VALIDATION_ERROR',
        'Parámetros de consulta inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const { rol, activo, page, limit } = parsed.data;
    const conditions: SQL[] = [];

    if (rol) {
      conditions.push(eq(usuarios.rol, rol));
    }
    if (activo !== undefined) {
      conditions.push(eq(usuarios.activo, activo));
    }

    const whereClause =
      conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (page - 1) * limit;

    const [filas, totalRow] = await Promise.all([
      this.db
        .select()
        .from(usuarios)
        .where(whereClause)
        .orderBy(desc(usuarios.created_at))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(usuarios).where(whereClause),
    ]);

    const total = totalRow[0]?.total ?? 0;
    const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

    return {
      items: filas.map(sanitizarUsuario),
      pagination: {
        page,
        limit,
        total,
        total_pages: totalPages,
        has_next_page: page < totalPages,
        has_previous_page: page > 1,
      },
    };
  }

  public async crearUsuario(body: unknown): Promise<UsuarioOperativoItem> {
    const parsed = crearUsuarioBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new AdminUsuariosError(
        'VALIDATION_ERROR',
        'Datos de creación de usuario inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const placaNormalizada = parsed.data.placa_empleado.trim().toUpperCase();

    const [existente] = await this.db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(eq(usuarios.placa_empleado, placaNormalizada))
      .limit(1);

    if (existente) {
      throw new AdminUsuariosError(
        'USUARIO_DUPLICADO',
        'Ya existe un usuario con esa placa de empleado.',
        { placa_empleado: placaNormalizada },
      );
    }

    const passwordHash = await bcrypt.hash(
      parsed.data.password_temporal,
      this.bcryptSaltRounds,
    );

    const [insertado] = await this.db
      .insert(usuarios)
      .values({
        placa_empleado: placaNormalizada,
        password_hash: passwordHash,
        rol: parsed.data.rol,
        activo: true,
        requires_password_change: parsed.data.requires_password_change,
        device_id: null,
      })
      .returning();

    if (!insertado) {
      throw new AdminUsuariosError(
        'VALIDATION_ERROR',
        'No se pudo crear el usuario operativo.',
      );
    }

    return sanitizarUsuario(insertado);
  }

  public async actualizarUsuario(
    usuarioId: string,
    body: unknown,
  ): Promise<UsuarioOperativoItem> {
    if (!idSchema.safeParse(usuarioId).success) {
      throw new AdminUsuariosError(
        'USUARIO_NOT_FOUND',
        'El usuario especificado no existe.',
        { usuario_id: usuarioId },
      );
    }

    const parsed = actualizarUsuarioBodySchema.safeParse(body ?? {});
    if (!parsed.success) {
      throw new AdminUsuariosError(
        'VALIDATION_ERROR',
        'Datos de actualización inválidos.',
        { issues: parsed.error.flatten() },
      );
    }

    const [actual] = await this.db
      .select()
      .from(usuarios)
      .where(eq(usuarios.id, usuarioId))
      .limit(1);

    if (!actual) {
      throw new AdminUsuariosError(
        'USUARIO_NOT_FOUND',
        'El usuario especificado no existe.',
        { usuario_id: usuarioId },
      );
    }

    const updatePayload: Partial<
      Pick<
        Usuario,
        | 'rol'
        | 'activo'
        | 'requires_password_change'
        | 'password_hash'
        | 'device_id'
      >
    > = {};

    if (parsed.data.rol !== undefined) {
      updatePayload.rol = parsed.data.rol;
    }
    if (parsed.data.activo !== undefined) {
      updatePayload.activo = parsed.data.activo;
    }
    if (parsed.data.requires_password_change !== undefined) {
      updatePayload.requires_password_change =
        parsed.data.requires_password_change;
    }
    if (parsed.data.password_temporal !== undefined) {
      updatePayload.password_hash = await bcrypt.hash(
        parsed.data.password_temporal,
        this.bcryptSaltRounds,
      );
      updatePayload.device_id = null;
    }

    const [actualizado] = await this.db
      .update(usuarios)
      .set(updatePayload)
      .where(eq(usuarios.id, usuarioId))
      .returning();

    if (!actualizado) {
      throw new AdminUsuariosError(
        'USUARIO_NOT_FOUND',
        'No se pudo actualizar el usuario.',
        { usuario_id: usuarioId },
      );
    }

    return sanitizarUsuario(actualizado);
  }
}

export const adminUsuariosService = new AdminUsuariosService();
