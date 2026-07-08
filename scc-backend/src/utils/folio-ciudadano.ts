import { and, eq, sql } from 'drizzle-orm';
import type { DB } from '../db/index.js';
import {
  infracciones,
  type InfraccionStatus,
} from '../db/schema.js';
import { construirFolioCorto } from './evidencias-zip-reports.js';
import { normalizarPlacaVehiculo } from './semovi-infraccion.js';

export const FOLIO_CIUDADANO_REGEX = /^[0-9A-F]{8}$/;

export function normalizarFolioCiudadano(folio: string): string {
  return folio.trim().replace(/^#/, '').toUpperCase();
}

export function construirFolioCiudadano(infraccionId: string): string {
  return construirFolioCorto(infraccionId);
}

export interface InfraccionCiudadanoBasica {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  estatus: InfraccionStatus;
}

export function condicionPlacaNormalizada(placaNormalizada: string) {
  return sql`upper(replace(replace(${infracciones.placa_vehiculo}, ' ', ''), '-', '')) = ${placaNormalizada}`;
}

export async function resolverInfraccionPorPlacaYFolio(
  db: DB,
  placa: string,
  folioCiudadano: string,
): Promise<InfraccionCiudadanoBasica | null> {
  const placaNormalizada = normalizarPlacaVehiculo(placa);
  const folioNormalizado = normalizarFolioCiudadano(folioCiudadano);

  if (!FOLIO_CIUDADANO_REGEX.test(folioNormalizado)) {
    return null;
  }

  const coincidencias = await db
    .select({
      id: infracciones.id,
      placa_vehiculo: infracciones.placa_vehiculo,
      motivo: infracciones.motivo,
      estatus: infracciones.estatus,
    })
    .from(infracciones)
    .where(
      and(
        condicionPlacaNormalizada(placaNormalizada),
        sql`upper(replace(${infracciones.id}::text, '-', '')) like ${`${folioNormalizado}%`}`,
      ),
    );

  if (coincidencias.length === 0) {
    return null;
  }

  const exactas = coincidencias.filter(
    (infraccion) => construirFolioCiudadano(infraccion.id) === folioNormalizado,
  );

  if (exactas.length === 1) {
    return exactas[0]!;
  }

  if (coincidencias.length === 1) {
    return coincidencias[0]!;
  }

  return null;
}

export async function validarPlacaCoincide(
  db: DB,
  placaPath: string,
  infraccionId: string,
): Promise<boolean> {
  const placaNormalizada = normalizarPlacaVehiculo(placaPath);
  const [infraccion] = await db
    .select({ placa_vehiculo: infracciones.placa_vehiculo })
    .from(infracciones)
    .where(eq(infracciones.id, infraccionId))
    .limit(1);

  if (!infraccion) {
    return false;
  }

  return normalizarPlacaVehiculo(infraccion.placa_vehiculo) === placaNormalizada;
}
