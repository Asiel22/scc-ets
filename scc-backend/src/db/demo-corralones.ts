import { eq } from 'drizzle-orm';
import { db, pool } from './index.js';
import { corralones } from './schema.js';

interface DemoCorralonDefinition {
  nombre: string;
  capacidad_maxima: number;
  latitud: string;
  longitud: string;
  direccion: string;
  zona: string;
  activo: boolean;
}

const DEMO_CORRALONES: readonly DemoCorralonDefinition[] = [
  {
    nombre: 'Corralón Oriente SCC',
    capacidad_maxima: 50,
    latitud: '19.3393',
    longitud: '-99.0238',
    direccion: 'Iztapalapa, CDMX',
    zona: 'Oriente',
    activo: true,
  },
  {
    nombre: 'Corralón Centro SCC',
    capacidad_maxima: 40,
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion: 'Centro, Cuauhtémoc, CDMX',
    zona: 'Centro',
    activo: true,
  },
  {
    nombre: 'Corralón Norte SCC',
    capacidad_maxima: 35,
    latitud: '19.5007',
    longitud: '-99.1469',
    direccion: 'Zacatenco, Gustavo A. Madero, CDMX',
    zona: 'Norte',
    activo: true,
  },
  {
    nombre: 'Corralón Demo Saturable SCC',
    capacidad_maxima: 3,
    latitud: '19.5030',
    longitud: '-99.1450',
    direccion: 'Demo saturable, Zacatenco, CDMX',
    zona: 'Demo',
    activo: true,
  },
] as const;

export const DEMO_CORRALONES_DEFINITIONS = DEMO_CORRALONES;

interface DemoCorralonResult {
  nombre: string;
  capacidad_maxima: number;
  ocupacion_actual: number;
  estado: 'creado' | 'actualizado';
}

async function upsertDemoCorralon(
  definition: DemoCorralonDefinition,
): Promise<DemoCorralonResult> {
  const [existente] = await db
    .select({
      id: corralones.id,
      ocupacion_actual: corralones.ocupacion_actual,
    })
    .from(corralones)
    .where(eq(corralones.nombre, definition.nombre))
    .limit(1);

  if (existente) {
    await db
      .update(corralones)
      .set({
        latitud: definition.latitud,
        longitud: definition.longitud,
        direccion: definition.direccion,
        zona: definition.zona,
        activo: definition.activo,
        capacidad_maxima: definition.capacidad_maxima,
      })
      .where(eq(corralones.id, existente.id));

    console.log(
      `♻️  Actualizado: ${definition.nombre} (ocupación conservada: ${existente.ocupacion_actual})`,
    );

    return {
      nombre: definition.nombre,
      capacidad_maxima: definition.capacidad_maxima,
      ocupacion_actual: existente.ocupacion_actual,
      estado: 'actualizado',
    };
  }

  const [insertado] = await db
    .insert(corralones)
    .values({
      nombre: definition.nombre,
      latitud: definition.latitud,
      longitud: definition.longitud,
      direccion: definition.direccion,
      zona: definition.zona,
      activo: definition.activo,
      capacidad_maxima: definition.capacidad_maxima,
      ocupacion_actual: 0,
    })
    .returning({
      nombre: corralones.nombre,
      capacidad_maxima: corralones.capacidad_maxima,
      ocupacion_actual: corralones.ocupacion_actual,
    });

  if (!insertado) {
    throw new Error(`No se pudo crear el corralón demo: ${definition.nombre}`);
  }

  console.log(`✨ Creado: ${definition.nombre}`);

  return {
    nombre: insertado.nombre,
    capacidad_maxima: insertado.capacidad_maxima,
    ocupacion_actual: insertado.ocupacion_actual,
    estado: 'creado',
  };
}

async function main(): Promise<void> {
  console.log('🏗️  Preparando corralones demo (UPSERT idempotente por nombre)...\n');

  const resultados: DemoCorralonResult[] = [];

  for (const demoCorralon of DEMO_CORRALONES) {
    const resultado = await upsertDemoCorralon(demoCorralon);
    resultados.push(resultado);
  }

  const creados = resultados.filter((item) => item.estado === 'creado').length;
  const actualizados = resultados.filter(
    (item) => item.estado === 'actualizado',
  ).length;

  console.log('\n✅ Corralones demo listos:\n');
  console.table(
    resultados.map((item) => ({
      nombre: item.nombre,
      capacidad_maxima: item.capacidad_maxima,
      ocupacion_actual: item.ocupacion_actual,
      capacidad_disponible: item.capacidad_maxima - item.ocupacion_actual,
      estado: item.estado,
    })),
  );

  console.log(
    `\n📊 Resumen: ${resultados.length} corralones procesados (${creados} creados, ${actualizados} actualizados).`,
  );
}

main()
  .catch((error) => {
    console.error('❌ Error preparando corralones demo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
