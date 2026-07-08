import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, pool } from './index.js';
import { usuarios, type Role } from './schema.js';
import { SEMOVI_OFICIAL_ID } from '../services/semovi.service.js';

const BCRYPT_SALT_ROUNDS = 10;

interface DemoUserDefinition {
  placa_empleado: string;
  rol: Role;
  requires_password_change: boolean;
  password_demo?: string;
  id?: string;
}

const DEMO_USERS: readonly DemoUserDefinition[] = [
  {
    placa_empleado: 'TRANS-001',
    rol: 'transito',
    password_demo: 'Trans1234$$',
    requires_password_change: false,
  },
  {
    placa_empleado: 'ADMIN-001',
    rol: 'admin_scc',
    password_demo: 'Admin1234$$',
    requires_password_change: false,
  },
  {
    placa_empleado: 'GRUA-001',
    rol: 'operador_grua',
    password_demo: 'Grua1234$$',
    requires_password_change: false,
  },
  {
    placa_empleado: 'DEPOSITO-001',
    rol: 'encargado_deposito',
    password_demo: 'Deposito1234$$',
    requires_password_change: false,
  },
  {
    placa_empleado: 'AMB-001',
    rol: 'medio_ambiente',
    password_demo: 'Amb1234$$',
    requires_password_change: false,
  },
  {
    placa_empleado: 'SISTEMA-SEMOVI',
    rol: 'admin_scc',
    requires_password_change: false,
    id: SEMOVI_OFICIAL_ID,
  },
] as const;

interface DemoUserResult {
  placa_empleado: string;
  rol: Role;
  password_demo: string | null;
  requires_password_change: boolean;
  estado: 'creado' | 'actualizado';
}

function generateSystemPassword(): string {
  return randomBytes(32).toString('base64url');
}

async function upsertDemoUser(
  definition: DemoUserDefinition,
  passwordHash: string,
  passwordDemo: string | null,
): Promise<DemoUserResult> {
  const [existente] = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.placa_empleado, definition.placa_empleado))
    .limit(1);

  const valores = {
    password_hash: passwordHash,
    rol: definition.rol,
    activo: true,
    device_id: null,
    requires_password_change: definition.requires_password_change,
  };

  if (existente) {
    await db
      .update(usuarios)
      .set(valores)
      .where(eq(usuarios.id, existente.id));

    return {
      placa_empleado: definition.placa_empleado,
      rol: definition.rol,
      password_demo: passwordDemo,
      requires_password_change: definition.requires_password_change,
      estado: 'actualizado',
    };
  }

  await db.insert(usuarios).values({
    placa_empleado: definition.placa_empleado,
    ...valores,
    ...(definition.id ? { id: definition.id } : {}),
  });

  return {
    placa_empleado: definition.placa_empleado,
    rol: definition.rol,
    password_demo: passwordDemo,
    requires_password_change: definition.requires_password_change,
    estado: 'creado',
  };
}

async function main(): Promise<void> {
  console.log('👥 Preparando usuarios demo (UPSERT idempotente)...');
  console.log(
    '🔑 Contraseñas demo fijas por usuario (sin login humano para SISTEMA-SEMOVI).',
  );

  const resultados: DemoUserResult[] = [];

  for (const demoUser of DEMO_USERS) {
    const passwordDemo = demoUser.password_demo ?? null;
    const passwordPlain =
      passwordDemo ?? generateSystemPassword();
    const passwordHash = await bcrypt.hash(passwordPlain, BCRYPT_SALT_ROUNDS);
    const resultado = await upsertDemoUser(demoUser, passwordHash, passwordDemo);
    resultados.push(resultado);
  }

  console.log('\n✅ Usuarios demo listos:\n');
  console.table(
    resultados.map((item) => ({
      placa_empleado: item.placa_empleado,
      rol: item.rol,
      password_demo: item.password_demo ?? '(sin login humano)',
      requires_password_change: item.requires_password_change,
      estado: item.estado,
    })),
  );
}

main()
  .catch((error) => {
    console.error('❌ Error preparando usuarios demo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
