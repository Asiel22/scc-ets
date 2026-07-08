import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import { usuarios, type Usuario } from '../db/schema.js';

const TOKEN_EXPIRATION: SignOptions['expiresIn'] = '8h';
const BCRYPT_SALT_ROUNDS = 10;

export const loginSchema = z.object({
  placa_empleado: z.string().min(1, 'placa_empleado es requerida.'),
  password: z.string().min(1, 'password es requerida.'),
});

export const passwordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .regex(/[A-Z]/, 'La contraseña debe contener al menos una mayúscula.')
  .regex(
    /[!@#$%^&*(),.?":{}|<>_\-\\/\[\]~`+=;']/,
    'La contraseña debe contener al menos un carácter especial.',
  );

export type LoginInput = z.infer<typeof loginSchema>;

export interface AuthenticatedUser {
  id: string;
  placa_empleado: string;
  rol: Usuario['rol'];
  requires_password_change: boolean;
}

export interface LoginResult {
  token: string;
  expiresIn: SignOptions['expiresIn'];
  usuario: AuthenticatedUser;
}

export interface UpdatePasswordResult {
  updated: true;
}

export interface LogoutResult {
  loggedOut: true;
}

export type AuthErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_CREDENTIALS'
  | 'USER_INACTIVE'
  | 'USER_NOT_FOUND'
  | 'INVALID_SESSION'
  | 'CONFIG_ERROR';

export type AuthErrorDetails = Record<string, string[] | undefined>;

export class AuthError extends Error {
  public readonly code: AuthErrorCode;
  public readonly details?: AuthErrorDetails;

  constructor(
    code: AuthErrorCode,
    message: string,
    details?: AuthErrorDetails,
  ) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
    this.details = details;
  }
}

export interface AuthServiceOptions {
  db?: DB;
  tokenExpiration?: SignOptions['expiresIn'];
  bcryptSaltRounds?: number;
}

export class AuthService {
  private readonly db: DB;
  private readonly tokenExpiration: SignOptions['expiresIn'];
  private readonly bcryptSaltRounds: number;

  constructor(options: AuthServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
    this.tokenExpiration = options.tokenExpiration ?? TOKEN_EXPIRATION;
    this.bcryptSaltRounds = options.bcryptSaltRounds ?? BCRYPT_SALT_ROUNDS;
  }

  public async login(data: unknown): Promise<LoginResult> {
    const parsed = loginSchema.safeParse(data);
    if (!parsed.success) {
      throw new AuthError(
        'VALIDATION_ERROR',
        'Datos inválidos.',
        parsed.error.flatten().fieldErrors,
      );
    }

    const secret = this.getJwtSecret();
    const { placa_empleado, password } = parsed.data;

    const [usuario] = await this.db
      .select()
      .from(usuarios)
      .where(eq(usuarios.placa_empleado, placa_empleado))
      .limit(1);

    if (!usuario) {
      throw new AuthError('INVALID_CREDENTIALS', 'Credenciales inválidas.');
    }

    if (!usuario.activo) {
      throw new AuthError('USER_INACTIVE', 'Credenciales inválidas.');
    }

    const passwordOk = await bcrypt.compare(password, usuario.password_hash);
    if (!passwordOk) {
      throw new AuthError('INVALID_CREDENTIALS', 'Credenciales inválidas.');
    }

    const newDeviceId = randomUUID();

    await this.db
      .update(usuarios)
      .set({ device_id: newDeviceId })
      .where(eq(usuarios.id, usuario.id));

    // Claims del JWT:
    //  - id / rol / requires_password_change: los consume el frontend (RBAC + HU002).
    //  - userId / device_id: los usa authMiddleware para resolver al usuario y
    //    validar la regla de sesión única. Mantenemos `userId` por compatibilidad
    //    con el middleware; `id` es el alias que espera el cliente.
    const token = jwt.sign(
      {
        id: usuario.id,
        userId: usuario.id,
        device_id: newDeviceId,
        rol: usuario.rol,
        requires_password_change: usuario.requires_password_change,
      },
      secret,
      { expiresIn: this.tokenExpiration },
    );

    return {
      token,
      expiresIn: this.tokenExpiration,
      usuario: {
        id: usuario.id,
        placa_empleado: usuario.placa_empleado,
        rol: usuario.rol,
        requires_password_change: usuario.requires_password_change,
      },
    };
  }

  public async updatePassword(
    userId: string,
    currentDeviceId: string,
    newPassword: unknown,
  ): Promise<UpdatePasswordResult> {
    const parsed = passwordSchema.safeParse(newPassword);
    if (!parsed.success) {
      throw new AuthError('VALIDATION_ERROR', 'Contraseña inválida.', {
        new_password: parsed.error.flatten().formErrors,
      });
    }

    const [usuario] = await this.db
      .select()
      .from(usuarios)
      .where(eq(usuarios.id, userId))
      .limit(1);

    if (!usuario) {
      throw new AuthError('USER_NOT_FOUND', 'Usuario no encontrado.');
    }

    if (!usuario.activo) {
      throw new AuthError('USER_INACTIVE', 'Usuario inactivo.');
    }

    if (usuario.device_id !== currentDeviceId) {
      throw new AuthError(
        'INVALID_SESSION',
        'Sesión inválida: se inició sesión desde otro dispositivo.',
      );
    }

    const newHash = await bcrypt.hash(parsed.data, this.bcryptSaltRounds);

    await this.db
      .update(usuarios)
      .set({ password_hash: newHash })
      .where(eq(usuarios.id, usuario.id));

    return { updated: true };
  }

  /**
   * Cambio de contraseña obligatorio (HU002). A diferencia de `updatePassword`,
   * este flujo corre justo tras el primer login: `authMiddleware` ya validó el
   * JWT y la regla de sesión única, así que aquí solo re-hasheamos la nueva
   * contraseña y bajamos la bandera `requires_password_change` a false.
   */
  public async cambiarPassword(
    userId: string,
    nuevaContrasena: unknown,
  ): Promise<UpdatePasswordResult> {
    const parsed = passwordSchema.safeParse(nuevaContrasena);
    if (!parsed.success) {
      throw new AuthError('VALIDATION_ERROR', 'Contraseña inválida.', {
        nuevaContrasena: parsed.error.flatten().formErrors,
      });
    }

    const [usuario] = await this.db
      .select()
      .from(usuarios)
      .where(eq(usuarios.id, userId))
      .limit(1);

    if (!usuario) {
      throw new AuthError('USER_NOT_FOUND', 'Usuario no encontrado.');
    }

    if (!usuario.activo) {
      throw new AuthError('USER_INACTIVE', 'Usuario inactivo.');
    }

    const newHash = await bcrypt.hash(parsed.data, this.bcryptSaltRounds);

    await this.db
      .update(usuarios)
      .set({ password_hash: newHash, requires_password_change: false })
      .where(eq(usuarios.id, usuario.id));

    return { updated: true };
  }

  /**
   * Cierra la sesión invalidando el `device_id` del usuario. Al quedar en NULL,
   * cualquier token previo deja de validar contra la regla de sesión única.
   */
  public async logout(userId: string): Promise<LogoutResult> {
    await this.db
      .update(usuarios)
      .set({ device_id: null })
      .where(eq(usuarios.id, userId));

    return { loggedOut: true };
  }

  private getJwtSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new AuthError(
        'CONFIG_ERROR',
        'Configuración del servidor incompleta.',
      );
    }
    return secret;
  }
}

export const authService = new AuthService();
