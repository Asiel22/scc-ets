import bcrypt from 'bcryptjs';
import { db, pool } from './index.js';
import { infracciones, usuarios } from './schema.js';
import { SEMOVI_OFICIAL_ID } from '../services/semovi.service.js';

const BCRYPT_SALT_ROUNDS = 10;
const DEFAULT_PASSWORD = 'Trans123!';

async function main(): Promise<void> {
  console.log('🌱 Iniciando seed...');

  await db.delete(infracciones);
  console.log('🗑️  Tabla infracciones limpiada.');

  await db.delete(usuarios);
  console.log('🗑️  Tabla usuarios limpiada.');

  const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, BCRYPT_SALT_ROUNDS);

  // Usuario de sistema para integraciones (HU011). Su ID fijo garantiza la
  // integridad referencial de las infracciones originadas en SEMOVI.
  const [sistemaSemovi] = await db
    .insert(usuarios)
    .values({
      id: SEMOVI_OFICIAL_ID,
      placa_empleado: 'SISTEMA-SEMOVI',
      password_hash: passwordHash,
      rol: 'admin_scc',
      activo: true,
    })
    .returning({ id: usuarios.id });

  if (!sistemaSemovi) {
    throw new Error('No se pudo insertar el usuario de sistema SEMOVI.');
  }

  console.log(`🤖 Usuario de sistema SEMOVI sembrado: ${sistemaSemovi.id}`);

  const [oficial] = await db
    .insert(usuarios)
    .values({
      placa_empleado: 'TRANS-001',
      password_hash: passwordHash,
      rol: 'transito',
      activo: true,
    })
    .returning({ id: usuarios.id });

  if (!oficial) {
    throw new Error('No se pudo insertar el oficial de tránsito.');
  }

  console.log(
    `✅ Seed completado. Usa este ID de oficial para tus pruebas: ${oficial.id}`,
  );
  console.log(
    `🔑 Credenciales de prueba → placa_empleado: TRANS-001 | password: ${DEFAULT_PASSWORD}`,
  );
}

main()
  .catch((error) => {
    console.error('❌ Error ejecutando seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
