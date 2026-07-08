import { z } from 'zod';

export const DIRECCION_CAMARA_DEFAULT = 'Ubicación capturada por cámara';

export const PLACA_EMPLEADO_SISTEMA_SEMOVI = 'SISTEMA-SEMOVI';

export function normalizarPlacaVehiculo(placa: string): string {
  return placa.replace(/[\s-]/g, '').toUpperCase();
}

function esCoordenadaValida(
  valor: unknown,
  minimo: number,
  maximo: number,
): valor is number {
  const numero =
    typeof valor === 'number'
      ? valor
      : typeof valor === 'string'
        ? Number(valor.trim())
        : NaN;

  return Number.isFinite(numero) && numero >= minimo && numero <= maximo;
}

export const coordenadaLatitudSchema = z.coerce
  .number()
  .refine((valor) => esCoordenadaValida(valor, -90, 90), {
    message: 'latitud fuera de rango válido (-90 a 90).',
  });

export const coordenadaLongitudSchema = z.coerce
  .number()
  .refine((valor) => esCoordenadaValida(valor, -180, 180), {
    message: 'longitud fuera de rango válido (-180 a 180).',
  });

export function resolverCapturadaEn(valor?: string | Date): Date {
  if (!valor) {
    return new Date();
  }
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) {
    throw new Error('capturada_en no es una fecha válida.');
  }
  return fecha;
}

export function construirOfflineSyncIdSemovi(params: {
  camaraId?: string;
  placaNormalizada: string;
  capturadaEn: Date;
  folioSemovi?: string;
}): string {
  if (params.camaraId) {
    return `semovi:${params.camaraId}:${params.placaNormalizada}:${params.capturadaEn.toISOString()}`;
  }

  if (params.folioSemovi) {
    return `SEMOVI-${params.folioSemovi}`;
  }

  throw new Error('Se requiere camara_id o folio_semovi para idempotencia.');
}
