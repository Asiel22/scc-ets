import { randomUUID } from 'node:crypto';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../db/index.js', () => ({
  db: {},
}));

import type { DB } from '../../db/index.js';
import type { Evidencia, Infraccion } from '../../db/schema.js';
import {
  EvidenceStorageError,
  type EvidenceStorageService,
} from '../evidence-storage.service.js';
import {
  construirEvidenciaExternaTxt,
  construirResumenTxt,
  esUrlEvidenciaExterna,
  EvidenciasZipError,
  EvidenciasZipService,
} from '../evidencias-zip.service.js';

function buildInfraccion(overrides: Partial<Infraccion> = {}): Infraccion {
  const now = new Date('2026-07-01T12:00:00.000Z');
  return {
    id: randomUUID(),
    placa_vehiculo: 'ABC123',
    motivo: 'Parquímetro vencido',
    latitud: '19.4326',
    longitud: '-99.1332',
    direccion_formateada: 'Calle 1, Alcaldía Iztapalapa, CDMX',
    edad_conductor: 28,
    oficial_id: randomUUID(),
    estatus: 'registrada',
    offline_sync_id: randomUUID(),
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

function buildEvidencia(
  infraccionId: string,
  overrides: Partial<Evidencia> = {},
): Evidencia {
  return {
    id: randomUUID(),
    infraccion_id: infraccionId,
    url_archivo: '/uploads/evidencia-1.jpg',
    created_at: new Date('2026-07-01T12:05:00.000Z'),
    ...overrides,
  };
}

interface ZipDbMockOptions {
  infraccion: Infraccion | null;
  evidencias: Evidencia[];
  auditoriaRows?: Array<{
    id: string;
    infraccion_id: string;
    administrador_id: string;
    administrador_placa: string;
    cambios_json: Record<string, unknown>;
    created_at: Date;
  }>;
  depositoRow?: {
    folio_ingreso: string;
    corralon_id: string;
    corralon_nombre: string;
    fecha_ingreso: Date;
    fecha_salida: Date | null;
  } | null;
}

function createZipDbMock({
  infraccion,
  evidencias,
  auditoriaRows = [],
  depositoRow = null,
}: ZipDbMockOptions) {
  let selectCall = 0;

  const select = vi.fn(() => {
    if (selectCall === 0) {
      selectCall += 1;
      const limit = vi.fn().mockResolvedValue(infraccion ? [infraccion] : []);
      const where = vi.fn(() => ({ limit }));
      const from = vi.fn(() => ({ where }));
      return { from };
    }

    if (selectCall === 1) {
      selectCall += 1;
      const orderBy = vi.fn().mockResolvedValue(evidencias);
      const where = vi.fn(() => ({ orderBy }));
      const from = vi.fn(() => ({ where }));
      return { from };
    }

    if (selectCall === 2) {
      selectCall += 1;
      const orderBy = vi.fn().mockResolvedValue(auditoriaRows);
      const where = vi.fn(() => ({ orderBy }));
      const innerJoin = vi.fn(() => ({ where }));
      const from = vi.fn(() => ({ innerJoin }));
      return { from };
    }

    const limit = vi.fn().mockResolvedValue(depositoRow ? [depositoRow] : []);
    const where = vi.fn(() => ({ limit }));
    const innerJoin = vi.fn(() => ({ where }));
    const from = vi.fn(() => ({ innerJoin }));
    return { from };
  });

  const db = { select } as unknown as DB;
  return { db, select };
}

function buildEvidenceStorageMock(
  overrides: Partial<EvidenceStorageService> = {},
): EvidenceStorageService {
  return {
    getEvidence: vi.fn().mockResolvedValue({
      buffer: Buffer.from('imagen-fake'),
      content_type: 'image/jpeg',
      filename: 'evidencia.jpg',
    }),
    ...overrides,
  } as unknown as EvidenceStorageService;
}

async function extraerZip(buffer: Buffer): Promise<JSZip> {
  return JSZip.loadAsync(buffer);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EvidenciasZipService.generarZipEvidencias (HU009)', () => {
  it('genera zip con infraccion.json y resumen.txt', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);

    const infraccionJson = JSON.parse(
      await zip.file('infraccion.json')!.async('string'),
    );
    const resumen = await zip.file('resumen.txt')!.async('string');

    expect(infraccionJson.placa_vehiculo).toBe('ABC123');
    expect(infraccionJson.edad_conductor).toBe(28);
    expect(resumen).toContain(`Folio: ${infraccion.id}`);
    expect(resumen).toContain('Placa: ABC123');
    expect(resumen).toContain('Número de evidencias: 1');
  });

  it('incluye todas las evidencias en evidencias/', async () => {
    const infraccion = buildInfraccion();
    const evidencias = [
      buildEvidencia(infraccion.id, {
        url_archivo: '/uploads/foto-1.jpg',
        created_at: new Date('2026-07-01T10:00:00.000Z'),
      }),
      buildEvidencia(infraccion.id, {
        url_archivo: '/uploads/foto-2.png',
        created_at: new Date('2026-07-01T11:00:00.000Z'),
      }),
    ];
    const evidenceStorage = buildEvidenceStorageMock();
    const { db } = createZipDbMock({ infraccion, evidencias });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);

    expect(zip.file('evidencias/evidencia-1.jpg')).not.toBeNull();
    expect(zip.file('evidencias/evidencia-2.png')).not.toBeNull();
    expect(evidenceStorage.getEvidence).toHaveBeenCalledTimes(2);
  });

  it('incluye auditoria.json', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const auditoriaRows = [
      {
        id: randomUUID(),
        infraccion_id: infraccion.id,
        administrador_id: randomUUID(),
        administrador_placa: 'ADMIN-001',
        cambios_json: {
          antes: { motivo: 'Antes' },
          despues: { motivo: 'Después' },
          campos_modificados: ['motivo'],
        },
        created_at: new Date('2026-07-02T00:00:00.000Z'),
      },
    ];
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
      auditoriaRows,
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const auditoria = JSON.parse(
      await zip.file('auditoria.json')!.async('string'),
    );

    expect(auditoria.total).toBe(1);
    expect(auditoria.items[0].administrador_placa).toBe('ADMIN-001');
  });

  it('incluye deposito.json aunque no haya depósito', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
      depositoRow: null,
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const deposito = JSON.parse(
      await zip.file('deposito.json')!.async('string'),
    );

    expect(deposito).toEqual({
      registrado: false,
      deposito: null,
    });
  });

  it('incluye deposito.json con datos cuando existe ingreso', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const fechaIngreso = new Date('2026-07-03T00:00:00.000Z');
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
      depositoRow: {
        folio_ingreso: 'ING-001',
        corralon_id: randomUUID(),
        corralon_nombre: 'Corralón Norte',
        fecha_ingreso: fechaIngreso,
        fecha_salida: null,
      },
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const deposito = JSON.parse(
      await zip.file('deposito.json')!.async('string'),
    );

    expect(deposito.registrado).toBe(true);
    expect(deposito.deposito.folio_ingreso).toBe('ING-001');
    expect(deposito.deposito.corralon_nombre).toBe('Corralón Norte');
  });

  it('lanza EVIDENCIA_NOT_FOUND si no hay evidencias', async () => {
    const infraccion = buildInfraccion();
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [],
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const error = await service
      .generarZipEvidencias(infraccion.id)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenciasZipError);
    expect((error as EvidenciasZipError).code).toBe('EVIDENCIA_NOT_FOUND');
  });

  it('lanza FILE_NOT_FOUND si storage no puede leer evidencia local', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const evidenceStorage = buildEvidenceStorageMock({
      getEvidence: vi.fn().mockRejectedValue(
        new EvidenceStorageError(
          'FILE_NOT_FOUND',
          'El archivo de la evidencia no se encuentra en el servidor.',
        ),
      ),
    });
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const error = await service
      .generarZipEvidencias(infraccion.id)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenciasZipError);
    expect((error as EvidenciasZipError).code).toBe('FILE_NOT_FOUND');
    expect((error as EvidenciasZipError).details).toMatchObject({
      evidencia_id: evidencia.id,
      url_archivo: evidencia.url_archivo,
    });
  });

  it('lanza FILE_NOT_FOUND si storage no puede leer evidencia gcs://', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id, {
      url_archivo: 'gcs://bucket/evidencias/foto.jpg',
    });
    const evidenceStorage = buildEvidenceStorageMock({
      getEvidence: vi.fn().mockRejectedValue(
        new EvidenceStorageError(
          'FILE_NOT_FOUND',
          'El archivo de la evidencia no se encuentra en el servidor.',
        ),
      ),
    });
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const error = await service
      .generarZipEvidencias(infraccion.id)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenciasZipError);
    expect((error as EvidenciasZipError).code).toBe('FILE_NOT_FOUND');
    expect(evidenceStorage.getEvidence).toHaveBeenCalledWith(
      'gcs://bucket/evidencias/foto.jpg',
    );
  });

  it('incluye evidencia-N-url.txt para evidencia https:// sin llamar storage', async () => {
    const infraccion = buildInfraccion();
    const urlExterna = 'https://cdn.semovi.gob.mx/evidencias/001.jpg';
    const evidencia = buildEvidencia(infraccion.id, {
      url_archivo: urlExterna,
    });
    const evidenceStorage = buildEvidenceStorageMock();
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const archivoUrl = await zip
      .file('evidencias/evidencia-1-url.txt')!
      .async('string');

    expect(archivoUrl).toBe(construirEvidenciaExternaTxt(urlExterna));
    expect(evidenceStorage.getEvidence).not.toHaveBeenCalled();
  });

  it('reporte_evidencias.txt lista referencia externa para URLs https://', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id, {
      url_archivo: 'https://cdn.semovi.gob.mx/evidencias/001.jpg',
    });
    const evidenceStorage = buildEvidenceStorageMock();
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const reporte = await zip.file('reporte_evidencias.txt')!.async('string');

    expect(reporte).toContain(
      '  - evidencia-1-url.txt — referencia externa',
    );
  });

  it('mezcla evidencias locales y externas sin FILE_NOT_FOUND', async () => {
    const infraccion = buildInfraccion();
    const evidencias = [
      buildEvidencia(infraccion.id, {
        url_archivo: '/uploads/foto-local.jpg',
        created_at: new Date('2026-07-01T10:00:00.000Z'),
      }),
      buildEvidencia(infraccion.id, {
        url_archivo: 'https://cdn.semovi.gob.mx/evidencias/002.jpg',
        created_at: new Date('2026-07-01T11:00:00.000Z'),
      }),
    ];
    const evidenceStorage = buildEvidenceStorageMock();
    const { db } = createZipDbMock({ infraccion, evidencias });
    const service = new EvidenciasZipService({ db, evidenceStorage });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const reporte = await zip.file('reporte_evidencias.txt')!.async('string');

    expect(zip.file('evidencias/evidencia-1.jpg')).not.toBeNull();
    expect(zip.file('evidencias/evidencia-2-url.txt')).not.toBeNull();
    expect(reporte).toContain('  - evidencia-1.jpg');
    expect(reporte).toContain(
      '  - evidencia-2-url.txt — referencia externa',
    );
    expect(evidenceStorage.getEvidence).toHaveBeenCalledTimes(1);
    expect(evidenceStorage.getEvidence).toHaveBeenCalledWith(
      '/uploads/foto-local.jpg',
    );
  });

  it('lanza VALIDATION_ERROR para uuid inválido', async () => {
    const { db } = createZipDbMock({
      infraccion: null,
      evidencias: [],
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const error = await service
      .generarZipEvidencias('no-es-uuid')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenciasZipError);
    expect((error as EvidenciasZipError).code).toBe('VALIDATION_ERROR');
  });

  it('lanza INFRACCION_NOT_FOUND si no existe', async () => {
    const infraccionId = randomUUID();
    const { db } = createZipDbMock({
      infraccion: null,
      evidencias: [],
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const error = await service
      .generarZipEvidencias(infraccionId)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenciasZipError);
    expect((error as EvidenciasZipError).code).toBe('INFRACCION_NOT_FOUND');
  });

  it('respeta nombre de archivo evidencias-<folio>.zip', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);

    expect(resultado.filename).toBe(`evidencias-${infraccion.id}.zip`);
  });

  it('incluye reporte_evidencias.txt legible para humanos', async () => {
    const infraccion = buildInfraccion();
    const evidencias = [
      buildEvidencia(infraccion.id, { url_archivo: '/uploads/foto-1.jpg' }),
      buildEvidencia(infraccion.id, { url_archivo: '/uploads/foto-2.png' }),
    ];
    const { db } = createZipDbMock({ infraccion, evidencias });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const reporte = await zip.file('reporte_evidencias.txt')!.async('string');

    expect(reporte).toContain('DATOS DE LA INFRACCIÓN');
    expect(reporte).toContain('EVIDENCIAS FOTOGRÁFICAS');
    expect(reporte).toContain('  - evidencia-1.jpg');
    expect(reporte).toContain('  - evidencia-2.png');
    expect(reporte).toContain(
      'El vehículo no se encuentra registrado en depósito.',
    );
  });

  it('incluye historial_auditoria.txt legible para humanos', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const auditoriaRows = [
      {
        id: randomUUID(),
        infraccion_id: infraccion.id,
        administrador_id: randomUUID(),
        administrador_placa: 'ADMIN-001',
        cambios_json: {
          antes: { placa_vehiculo: '123ASD' },
          despues: { placa_vehiculo: '123ASA' },
          campos_modificados: ['placa_vehiculo'],
        },
        created_at: new Date('2026-07-07T18:52:00.000Z'),
      },
    ];
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
      auditoriaRows,
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const historial = await zip.file('historial_auditoria.txt')!.async('string');

    expect(historial).toContain('HISTORIAL DE AUDITORÍA');
    expect(historial).toContain('Administrador: ADMIN-001');
    expect(historial).toContain('Placa del vehículo: 123ASD → 123ASA');
  });

  it('historial_auditoria.txt muestra motivo y autorización de anulación', async () => {
    const infraccion = buildInfraccion();
    const evidencia = buildEvidencia(infraccion.id);
    const auditoriaRows = [
      {
        id: randomUUID(),
        infraccion_id: infraccion.id,
        administrador_id: randomUUID(),
        administrador_placa: 'ADMIN-001',
        cambios_json: {
          antes: { estatus: 'registrada' },
          despues: { estatus: 'anulada' },
          campos_modificados: ['estatus'],
          motivo_anulacion: 'PAGO EN SITIO',
          autorizacion_anulacion: true,
        },
        created_at: new Date('2026-07-07T18:52:00.000Z'),
      },
    ];
    const { db } = createZipDbMock({
      infraccion,
      evidencias: [evidencia],
      auditoriaRows,
    });
    const service = new EvidenciasZipService({
      db,
      evidenceStorage: buildEvidenceStorageMock(),
    });

    const resultado = await service.generarZipEvidencias(infraccion.id);
    const zip = await extraerZip(resultado.buffer);
    const historial = await zip.file('historial_auditoria.txt')!.async('string');

    expect(historial).toContain('Motivo de anulación: PAGO EN SITIO');
    expect(historial).toContain('Autorización de anulación: Sí');
    expect(historial).toContain('Estatus: registrada → anulada');
  });
});

describe('esUrlEvidenciaExterna', () => {
  it('detecta URLs http y https como externas', () => {
    expect(esUrlEvidenciaExterna('https://cdn.semovi.gob.mx/foto.jpg')).toBe(
      true,
    );
    expect(esUrlEvidenciaExterna('http://example.com/foto.jpg')).toBe(true);
    expect(esUrlEvidenciaExterna('/uploads/foto.jpg')).toBe(false);
    expect(esUrlEvidenciaExterna('gcs://bucket/foto.jpg')).toBe(false);
  });
});

describe('construirResumenTxt', () => {
  it('marca depósito y auditorías en el resumen legible', () => {
    const infraccion = buildInfraccion();
    const resumen = construirResumenTxt({
      infraccion: {
        id: infraccion.id,
        placa_vehiculo: infraccion.placa_vehiculo,
        motivo: infraccion.motivo,
        edad_conductor: null,
        estatus: infraccion.estatus,
        latitud: infraccion.latitud,
        longitud: infraccion.longitud,
        direccion_formateada: infraccion.direccion_formateada,
        oficial_id: infraccion.oficial_id,
        created_at: infraccion.created_at,
        updated_at: infraccion.updated_at,
      },
      totalEvidencias: 2,
      tieneDeposito: true,
      totalAuditorias: 3,
    });

    expect(resumen).toContain('Depósito: Sí');
    expect(resumen).toContain('Auditorías registradas: 3');
    expect(resumen).toContain('Edad conductor: No registrada');
  });
});
