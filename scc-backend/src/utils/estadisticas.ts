import { z } from 'zod';
import type { InfraccionStatus } from '../db/schema.js';

export const RANGOS_EDAD = [
  '16-25',
  '26-35',
  '36-45',
  '46-60',
  '61+',
  'No registrada',
] as const;

export type RangoEdad = (typeof RANGOS_EDAD)[number];

export interface EstadisticasInfraccionRow {
  estatus: InfraccionStatus;
  motivo: string;
  direccion_formateada: string | null;
  edad_conductor: number | null;
  created_at: Date;
}

export interface EstadisticasResumen {
  total_infracciones: number;
  registradas: number;
  esperando_grua: number;
  en_traslado: number;
  en_deposito: number;
  pagadas: number;
  anuladas: number;
  porcentaje_anuladas: number;
  porcentaje_en_deposito: number;
}

export interface EstadisticasPorEstatus {
  estatus: InfraccionStatus;
  total: number;
}

export interface EstadisticasPorTipo {
  motivo: string;
  total: number;
}

export interface EstadisticasPorZona {
  zona: string;
  total: number;
}

export interface EstadisticasPorEdad {
  rango: RangoEdad;
  total: number;
}

export interface EstadisticasTendenciaDiaria {
  fecha: string;
  total: number;
}

export interface EstadisticasFiltrosAplicados {
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface EstadisticasResult {
  resumen: EstadisticasResumen;
  por_estatus: EstadisticasPorEstatus[];
  por_tipo: EstadisticasPorTipo[];
  por_zona: EstadisticasPorZona[];
  por_edad: EstadisticasPorEdad[];
  tendencia_diaria: EstadisticasTendenciaDiaria[];
  filters: EstadisticasFiltrosAplicados;
}

export const estadisticasFechaQuerySchema = z.object({
  fecha_inicio: z.string().trim().min(1).optional(),
  fecha_fin: z.string().trim().min(1).optional(),
});

export type EstadisticasFechaQuery = z.infer<typeof estadisticasFechaQuerySchema>;

export interface EstadisticasSemoviRow extends EstadisticasInfraccionRow {
  offline_sync_id: string;
}

export interface EstadisticasSemoviResumen {
  total_infracciones: number;
  registradas: number;
  esperando_grua: number;
  en_traslado: number;
  en_deposito: number;
  pagadas: number;
  anuladas: number;
  porcentaje_pagadas: number;
  porcentaje_anuladas: number;
}

export interface EstadisticasSemoviOrigen {
  manuales: number;
  semovi: number;
}

export interface EstadisticasSemoviResult {
  resumen: EstadisticasSemoviResumen;
  por_estatus: EstadisticasPorEstatus[];
  por_tipo: EstadisticasPorTipo[];
  por_zona: EstadisticasPorZona[];
  por_edad: EstadisticasPorEdad[];
  tendencia_diaria: EstadisticasTendenciaDiaria[];
  origen: EstadisticasSemoviOrigen;
  filters: EstadisticasFiltrosAplicados;
  generated_at: string;
}

const ESTATUS_ORDEN: InfraccionStatus[] = [
  'registrada',
  'esperando_grua',
  'en_traslado',
  'en_deposito',
  'pagada',
  'anulada',
];

export function redondearPorcentaje(valor: number): number {
  return Math.round(valor * 100) / 100;
}

export function parseEstadisticasFechaParam(
  valor: string,
  tipo: 'inicio' | 'fin',
): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return tipo === 'inicio'
      ? new Date(`${valor}T00:00:00.000Z`)
      : new Date(`${valor}T23:59:59.999Z`);
  }

  const parsed = new Date(valor);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(
      tipo === 'inicio'
        ? 'La fecha de inicio no es válida.'
        : 'La fecha fin no es válida.',
    );
  }

  return parsed;
}

export function esInfraccionOrigenSemovi(offlineSyncId: string): boolean {
  return (
    offlineSyncId.startsWith('semovi:') || offlineSyncId.startsWith('SEMOVI-')
  );
}

export function inferirZonaDesdeDireccion(
  direccion: string | null | undefined,
): string {
  if (!direccion || direccion.trim().length === 0) {
    return 'Zona no disponible';
  }

  const partes = direccion
    .split(',')
    .map((parte) => parte.trim())
    .filter((parte) => parte.length > 0);

  for (const parte of partes) {
    const alcaldia = parte.match(/Alcald[ií]a\s+(.+)/i);
    if (alcaldia?.[1]) {
      return alcaldia[1].trim();
    }
  }

  if (partes.length >= 2) {
    const candidato = partes[partes.length - 2];
    if (
      candidato &&
      !/ciudad de m[eé]xico|cdmx|m[eé]xico/i.test(candidato)
    ) {
      return candidato;
    }
  }

  if (partes.length >= 1) {
    const ultima = partes[partes.length - 1];
    if (ultima && !/ciudad de m[eé]xico|cdmx/i.test(ultima)) {
      return ultima;
    }
  }

  return 'Zona no disponible';
}

export function clasificarRangoEdad(edad: number | null | undefined): RangoEdad {
  if (edad === null || edad === undefined) {
    return 'No registrada';
  }
  if (edad <= 25) {
    return '16-25';
  }
  if (edad <= 35) {
    return '26-35';
  }
  if (edad <= 45) {
    return '36-45';
  }
  if (edad <= 60) {
    return '46-60';
  }
  return '61+';
}

function formatearFechaDia(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function calcularEstadisticasInfracciones(
  filas: EstadisticasInfraccionRow[],
  filters: EstadisticasFiltrosAplicados = {},
): EstadisticasResult {
  const total = filas.length;
  const conteoEstatus = new Map<InfraccionStatus, number>();
  const conteoMotivo = new Map<string, number>();
  const conteoZona = new Map<string, number>();
  const conteoEdad = new Map<RangoEdad, number>(
    RANGOS_EDAD.map((rango) => [rango, 0]),
  );
  const conteoDia = new Map<string, number>();

  for (const fila of filas) {
    conteoEstatus.set(
      fila.estatus,
      (conteoEstatus.get(fila.estatus) ?? 0) + 1,
    );
    conteoMotivo.set(fila.motivo, (conteoMotivo.get(fila.motivo) ?? 0) + 1);
    const zona = inferirZonaDesdeDireccion(fila.direccion_formateada);
    conteoZona.set(zona, (conteoZona.get(zona) ?? 0) + 1);
    const rango = clasificarRangoEdad(fila.edad_conductor);
    conteoEdad.set(rango, (conteoEdad.get(rango) ?? 0) + 1);
    const dia = formatearFechaDia(fila.created_at);
    conteoDia.set(dia, (conteoDia.get(dia) ?? 0) + 1);
  }

  const anuladas = conteoEstatus.get('anulada') ?? 0;
  const enDeposito = conteoEstatus.get('en_deposito') ?? 0;

  return {
    resumen: {
      total_infracciones: total,
      registradas: conteoEstatus.get('registrada') ?? 0,
      esperando_grua: conteoEstatus.get('esperando_grua') ?? 0,
      en_traslado: conteoEstatus.get('en_traslado') ?? 0,
      en_deposito: enDeposito,
      pagadas: conteoEstatus.get('pagada') ?? 0,
      anuladas,
      porcentaje_anuladas:
        total > 0 ? redondearPorcentaje((anuladas / total) * 100) : 0,
      porcentaje_en_deposito:
        total > 0 ? redondearPorcentaje((enDeposito / total) * 100) : 0,
    },
    por_estatus: ESTATUS_ORDEN.flatMap((estatus) => {
      const conteo = conteoEstatus.get(estatus) ?? 0;
      return conteo > 0 ? [{ estatus, total: conteo }] : [];
    }),
    por_tipo: [...conteoMotivo.entries()]
      .map(([motivo, conteo]) => ({ motivo, total: conteo }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10),
    por_zona: [...conteoZona.entries()]
      .map(([zona, conteo]) => ({ zona, total: conteo }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 10),
    por_edad: RANGOS_EDAD.map((rango) => ({
      rango,
      total: conteoEdad.get(rango) ?? 0,
    })),
    tendencia_diaria: [...conteoDia.entries()]
      .map(([fecha, conteo]) => ({ fecha, total: conteo }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha)),
    filters,
  };
}

export function calcularEstadisticasSemovi(
  filas: EstadisticasSemoviRow[],
  filters: EstadisticasFiltrosAplicados = {},
  generatedAt: Date = new Date(),
): EstadisticasSemoviResult {
  const base = calcularEstadisticasInfracciones(
    filas.map(({ offline_sync_id: _offlineSyncId, ...fila }) => fila),
    filters,
  );

  let semovi = 0;
  let manuales = 0;
  for (const fila of filas) {
    if (esInfraccionOrigenSemovi(fila.offline_sync_id)) {
      semovi += 1;
    } else {
      manuales += 1;
    }
  }

  const total = base.resumen.total_infracciones;
  const pagadas = base.resumen.pagadas;

  return {
    resumen: {
      total_infracciones: total,
      registradas: base.resumen.registradas,
      esperando_grua: base.resumen.esperando_grua,
      en_traslado: base.resumen.en_traslado,
      en_deposito: base.resumen.en_deposito,
      pagadas,
      anuladas: base.resumen.anuladas,
      porcentaje_pagadas:
        total > 0 ? redondearPorcentaje((pagadas / total) * 100) : 0,
      porcentaje_anuladas: base.resumen.porcentaje_anuladas,
    },
    por_estatus: base.por_estatus,
    por_tipo: base.por_tipo,
    por_zona: base.por_zona,
    por_edad: base.por_edad,
    tendencia_diaria: base.tendencia_diaria,
    origen: { manuales, semovi },
    filters: base.filters,
    generated_at: generatedAt.toISOString(),
  };
}
