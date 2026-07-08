import { describe, expect, it } from 'vitest';
import {
  calcularEstadisticasInfracciones,
  calcularEstadisticasSemovi,
  clasificarRangoEdad,
  esInfraccionOrigenSemovi,
  inferirZonaDesdeDireccion,
  redondearPorcentaje,
} from '../estadisticas.js';

describe('estadisticas utils (HU010)', () => {
  it('inferirZonaDesdeDireccion extrae alcaldía', () => {
    expect(
      inferirZonaDesdeDireccion('Calle 1, Alcaldía Iztapalapa, CDMX'),
    ).toBe('Iztapalapa');
  });

  it('inferirZonaDesdeDireccion devuelve Zona no disponible sin dirección', () => {
    expect(inferirZonaDesdeDireccion(null)).toBe('Zona no disponible');
  });

  it('clasificarRangoEdad asigna No registrada para null', () => {
    expect(clasificarRangoEdad(null)).toBe('No registrada');
  });

  it('redondearPorcentaje redondea a 2 decimales', () => {
    expect(redondearPorcentaje(4.066666)).toBe(4.07);
  });

  it('calcularEstadisticasInfracciones incluye todos los rangos de edad', () => {
    const result = calcularEstadisticasInfracciones([
      {
        estatus: 'registrada',
        motivo: 'Test',
        direccion_formateada: 'Calle',
        edad_conductor: 20,
        created_at: new Date('2026-07-01T00:00:00.000Z'),
      },
    ]);

    expect(result.por_edad).toHaveLength(6);
    expect(result.por_edad.every((r) => typeof r.total === 'number')).toBe(true);
  });

  it('esInfraccionOrigenSemovi detecta prefijos semovi y SEMOVI-', () => {
    expect(esInfraccionOrigenSemovi('semovi:CAM-001:ABC123:2026')).toBe(true);
    expect(esInfraccionOrigenSemovi('SEMOVI-FOLIO-LEGACY')).toBe(true);
    expect(esInfraccionOrigenSemovi('offline-sync-manual-001')).toBe(false);
  });

  it('calcularEstadisticasSemovi incluye origen y porcentaje_pagadas', () => {
    const result = calcularEstadisticasSemovi(
      [
        {
          estatus: 'registrada',
          motivo: 'Exceso de velocidad',
          direccion_formateada: 'Calle 1, Alcaldía Iztapalapa, CDMX',
          edad_conductor: 22,
          created_at: new Date('2026-07-08T00:00:00.000Z'),
          offline_sync_id: 'semovi:CAM-001:ABC123:2026',
        },
        {
          estatus: 'pagada',
          motivo: 'Parquímetro vencido',
          direccion_formateada: 'Calle 2, Alcaldía Coyoacán, CDMX',
          edad_conductor: 40,
          created_at: new Date('2026-07-08T12:00:00.000Z'),
          offline_sync_id: 'manual-offline-001',
        },
      ],
      { fecha_inicio: '2026-07-01', fecha_fin: '2026-07-08' },
      new Date('2026-07-08T18:00:00.000Z'),
    );

    expect(result.resumen.total_infracciones).toBe(2);
    expect(result.resumen.porcentaje_pagadas).toBe(50);
    expect(result.origen).toEqual({ semovi: 1, manuales: 1 });
    expect(result.generated_at).toBe('2026-07-08T18:00:00.000Z');
    expect(result.por_zona.some((z) => z.zona === 'Iztapalapa')).toBe(true);
  });
});
