import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  construirHistorialAuditoriaTxt,
  construirReporteEvidenciasTxt,
  formatearValorLegible,
  traducirNombreCampo,
} from '../evidencias-zip-reports.js';

describe('evidencias-zip-reports', () => {
  const infraccionBase = {
    id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    placa_vehiculo: '123ASD',
    motivo: 'Parquímetro vencido',
    edad_conductor: 30,
    estatus: 'registrada',
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion_formateada: 'Calle 1, CDMX',
    created_at: new Date('2026-07-07T18:52:00.000Z'),
    updated_at: new Date('2026-07-07T18:55:00.000Z'),
  };

  it('traduce nombres técnicos de campos', () => {
    expect(traducirNombreCampo('placa_vehiculo')).toBe('Placa del vehículo');
    expect(traducirNombreCampo('edad_conductor')).toBe('Edad del conductor');
    expect(formatearValorLegible(null)).toBe('No registrado');
  });

  it('historial_auditoria.txt traduce campos y muestra anulación', () => {
    const historial = construirHistorialAuditoriaTxt([
      {
        administrador_id: randomUUID(),
        administrador_placa: 'ADMIN-001',
        created_at: new Date('2026-07-07T18:52:00.000Z'),
        cambios_json: {
          antes: { estatus: 'registrada' },
          despues: { estatus: 'anulada' },
          campos_modificados: ['estatus'],
          motivo_anulacion: 'PAGO EN SITIO',
          autorizacion_anulacion: true,
        },
      },
      {
        administrador_id: randomUUID(),
        administrador_placa: 'ADMIN-001',
        created_at: new Date('2026-07-07T18:52:00.000Z'),
        cambios_json: {
          antes: { placa_vehiculo: '123ASD' },
          despues: { placa_vehiculo: '123ASA' },
          campos_modificados: ['placa_vehiculo'],
        },
      },
    ]);

    expect(historial).toContain('Placa del vehículo: 123ASD → 123ASA');
    expect(historial).toContain('Estatus: registrada → anulada');
    expect(historial).toContain('Motivo de anulación: PAGO EN SITIO');
    expect(historial).toContain('Autorización de anulación: Sí');
  });

  it('historial sin auditoría indica sin cambios', () => {
    expect(construirHistorialAuditoriaTxt([])).toContain('Sin cambios registrados.');
  });

  it('reporte_evidencias.txt incluye depósito humano cuando no hay depósito', () => {
    const reporte = construirReporteEvidenciasTxt({
      infraccion: infraccionBase,
      nombresEvidencias: ['evidencia-1.jpg', 'evidencia-2.png'],
      deposito: { registrado: false, deposito: null },
      totalAuditorias: 0,
    });

    expect(reporte).toContain(
      'El vehículo no se encuentra registrado en depósito.',
    );
    expect(reporte).toContain('  - evidencia-1.jpg');
    expect(reporte).toContain('  - evidencia-2.png');
    expect(reporte).toContain('Folio corto: A1B2C3D4');
    expect(reporte).toContain('Google Maps:');
  });
});
