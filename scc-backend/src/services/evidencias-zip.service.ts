import path from 'node:path';
import JSZip from 'jszip';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db as defaultDb, type DB } from '../db/index.js';
import {
  auditoriaInfracciones,
  corralones,
  evidencias,
  ingresosDeposito,
  infracciones,
  usuarios,
  type Evidencia,
  type Infraccion,
} from '../db/schema.js';
import {
  construirHistorialAuditoriaTxt,
  construirReporteEvidenciasTxt,
} from '../utils/evidencias-zip-reports.js';
import {
  EvidenceStorageError,
  EvidenceStorageService,
  evidenceStorageService,
} from './evidence-storage.service.js';

const idSchema = z.uuid();

const EXTENSIONES_PERMITIDAS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export type EvidenciasZipErrorCode =
  | 'VALIDATION_ERROR'
  | 'INFRACCION_NOT_FOUND'
  | 'EVIDENCIA_NOT_FOUND'
  | 'FILE_NOT_FOUND';

export type EvidenciasZipErrorDetails = Record<string, unknown>;

export class EvidenciasZipError extends Error {
  public readonly code: EvidenciasZipErrorCode;
  public readonly details?: EvidenciasZipErrorDetails;

  constructor(
    code: EvidenciasZipErrorCode,
    message: string,
    details?: EvidenciasZipErrorDetails,
  ) {
    super(message);
    this.name = 'EvidenciasZipError';
    this.code = code;
    this.details = details;
  }
}

export interface InfraccionZipData {
  id: string;
  placa_vehiculo: string;
  motivo: string;
  edad_conductor: number | null;
  estatus: string;
  latitud: string;
  longitud: string;
  direccion_formateada: string | null;
  oficial_id: string;
  created_at: Date;
  updated_at: Date;
}

export interface AuditoriaZipItem {
  id: string;
  infraccion_id: string;
  administrador_id: string;
  administrador_placa: string;
  cambios_json: Record<string, unknown>;
  created_at: Date;
}

export interface DepositoZipData {
  registrado: boolean;
  deposito: {
    folio_ingreso: string;
    corralon_id: string;
    corralon_nombre: string;
    fecha_ingreso: Date;
    fecha_salida: Date | null;
  } | null;
}

export interface EvidenciasZipResult {
  buffer: Buffer;
  filename: string;
}

export interface EvidenciasZipServiceOptions {
  db?: DB;
  evidenceStorage?: EvidenceStorageService;
}

function formatearFechaLegible(fecha: Date): string {
  return fecha.toISOString();
}

function resolverExtensionEvidencia(
  urlArchivo: string,
  contentType?: string,
): string {
  const extensionUrl = path.extname(urlArchivo).toLowerCase();
  if (EXTENSIONES_PERMITIDAS.has(extensionUrl)) {
    return extensionUrl === '.jpeg' ? '.jpg' : extensionUrl;
  }

  if (contentType === 'image/jpeg') {
    return '.jpg';
  }
  if (contentType === 'image/png') {
    return '.png';
  }
  if (contentType === 'image/webp') {
    return '.webp';
  }

  return '.jpg';
}

export function esUrlEvidenciaExterna(urlArchivo: string): boolean {
  return /^https?:\/\//i.test(urlArchivo.trim());
}

export function construirEvidenciaExternaTxt(url: string): string {
  return [
    'EVIDENCIA EXTERNA — SEMOVI',
    `URL: ${url}`,
    'Nota: La imagen fue registrada como referencia externa y no fue descargada por seguridad.',
  ].join('\n');
}

interface EvidenciaZipArchivo {
  nombreArchivo: string;
  nombreReporte: string;
  buffer: Buffer;
}

export function construirResumenTxt(params: {
  infraccion: InfraccionZipData;
  totalEvidencias: number;
  tieneDeposito: boolean;
  totalAuditorias: number;
}): string {
  const { infraccion, totalEvidencias, tieneDeposito, totalAuditorias } =
    params;
  const edadTexto =
    infraccion.edad_conductor === null
      ? 'No registrada'
      : String(infraccion.edad_conductor);
  const direccion =
    infraccion.direccion_formateada ?? 'No disponible';

  return [
    'CARPETA DE EVIDENCIAS — SCC',
    '============================',
    `Folio: ${infraccion.id}`,
    `Placa: ${infraccion.placa_vehiculo}`,
    `Motivo: ${infraccion.motivo}`,
    `Edad conductor: ${edadTexto}`,
    `Estatus: ${infraccion.estatus}`,
    `Fecha: ${formatearFechaLegible(infraccion.created_at)}`,
    `Dirección: ${direccion}`,
    `Coordenadas: ${infraccion.latitud}, ${infraccion.longitud}`,
    `Número de evidencias: ${totalEvidencias}`,
    `Depósito: ${tieneDeposito ? 'Sí' : 'No'}`,
    `Auditorías registradas: ${totalAuditorias}`,
  ].join('\n');
}

export function serializarJsonLegible(valor: unknown): string {
  return JSON.stringify(
    valor,
    (_clave, dato) => (dato instanceof Date ? dato.toISOString() : dato),
    2,
  );
}

export class EvidenciasZipService {
  private readonly db: DB;
  private readonly evidenceStorage: EvidenceStorageService;

  constructor(options: EvidenciasZipServiceOptions = {}) {
    this.db = options.db ?? defaultDb;
    this.evidenceStorage = options.evidenceStorage ?? evidenceStorageService;
  }

  /**
   * HU009 — Genera un ZIP en memoria con datos de la infracción, evidencias,
   * auditoría y depósito para descarga desde el panel administrativo.
   */
  public async generarZipEvidencias(
    infraccionId: string,
  ): Promise<EvidenciasZipResult> {
    if (!idSchema.safeParse(infraccionId).success) {
      throw new EvidenciasZipError(
        'VALIDATION_ERROR',
        'El identificador de la infracción no es un UUID válido.',
        { infraccion_id: infraccionId },
      );
    }

    const infraccion = await this.obtenerInfraccion(infraccionId);
    const filasEvidencias = await this.obtenerEvidencias(infraccionId);

    if (filasEvidencias.length === 0) {
      throw new EvidenciasZipError(
        'EVIDENCIA_NOT_FOUND',
        'No existen evidencias registradas para la infracción especificada.',
        { infraccion_id: infraccionId },
      );
    }

    const auditoria = await this.obtenerAuditoria(infraccionId);
    const deposito = await this.obtenerDeposito(infraccionId);
    const archivosEvidencia = await this.procesarEvidencias(filasEvidencias);
    const nombresEvidencias = archivosEvidencia.map(
      (archivo) => archivo.nombreReporte,
    );

    const zip = new JSZip();
    const infraccionJson = this.mapearInfraccionZip(infraccion);

    zip.file('infraccion.json', serializarJsonLegible(infraccionJson));
    zip.file(
      'resumen.txt',
      construirResumenTxt({
        infraccion: infraccionJson,
        totalEvidencias: filasEvidencias.length,
        tieneDeposito: deposito.registrado,
        totalAuditorias: auditoria.length,
      }),
    );
    zip.file(
      'reporte_evidencias.txt',
      construirReporteEvidenciasTxt({
        infraccion: infraccionJson,
        nombresEvidencias,
        deposito,
        totalAuditorias: auditoria.length,
      }),
    );
    zip.file('historial_auditoria.txt', construirHistorialAuditoriaTxt(auditoria));
    zip.file(
      'auditoria.json',
      serializarJsonLegible({
        infraccion_id: infraccionId,
        total: auditoria.length,
        items: auditoria,
      }),
    );
    zip.file('deposito.json', serializarJsonLegible(deposito));

    const carpetaEvidencias = zip.folder('evidencias');
    if (!carpetaEvidencias) {
      throw new EvidenciasZipError(
        'VALIDATION_ERROR',
        'No se pudo crear la carpeta de evidencias dentro del ZIP.',
      );
    }

    archivosEvidencia.forEach((archivo) => {
      carpetaEvidencias.file(archivo.nombreArchivo, archivo.buffer);
    });

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
    });

    return {
      buffer,
      filename: `evidencias-${infraccionId}.zip`,
    };
  }

  private async obtenerInfraccion(
    infraccionId: string,
  ): Promise<Infraccion> {
    const [infraccion] = await this.db
      .select()
      .from(infracciones)
      .where(eq(infracciones.id, infraccionId))
      .limit(1);

    if (!infraccion) {
      throw new EvidenciasZipError(
        'INFRACCION_NOT_FOUND',
        'La infracción especificada no existe.',
        { infraccion_id: infraccionId },
      );
    }

    return infraccion;
  }

  private async obtenerEvidencias(infraccionId: string): Promise<Evidencia[]> {
    return this.db
      .select()
      .from(evidencias)
      .where(eq(evidencias.infraccion_id, infraccionId))
      .orderBy(asc(evidencias.created_at));
  }

  private async obtenerAuditoria(
    infraccionId: string,
  ): Promise<AuditoriaZipItem[]> {
    const filas = await this.db
      .select({
        id: auditoriaInfracciones.id,
        infraccion_id: auditoriaInfracciones.infraccion_id,
        administrador_id: auditoriaInfracciones.administrador_id,
        administrador_placa: usuarios.placa_empleado,
        cambios_json: auditoriaInfracciones.cambios_json,
        created_at: auditoriaInfracciones.created_at,
      })
      .from(auditoriaInfracciones)
      .innerJoin(
        usuarios,
        eq(usuarios.id, auditoriaInfracciones.administrador_id),
      )
      .where(eq(auditoriaInfracciones.infraccion_id, infraccionId))
      .orderBy(desc(auditoriaInfracciones.created_at));

    return filas.map((fila) => ({
      id: fila.id,
      infraccion_id: fila.infraccion_id,
      administrador_id: fila.administrador_id,
      administrador_placa: fila.administrador_placa,
      cambios_json: fila.cambios_json as Record<string, unknown>,
      created_at: fila.created_at,
    }));
  }

  private async obtenerDeposito(
    infraccionId: string,
  ): Promise<DepositoZipData> {
    const [fila] = await this.db
      .select({
        folio_ingreso: ingresosDeposito.folio_ingreso,
        corralon_id: ingresosDeposito.corralon_id,
        corralon_nombre: corralones.nombre,
        fecha_ingreso: ingresosDeposito.created_at,
        fecha_salida: ingresosDeposito.fecha_salida,
      })
      .from(ingresosDeposito)
      .innerJoin(corralones, eq(corralones.id, ingresosDeposito.corralon_id))
      .where(eq(ingresosDeposito.infraccion_id, infraccionId))
      .limit(1);

    if (!fila) {
      return {
        registrado: false,
        deposito: null,
      };
    }

    return {
      registrado: true,
      deposito: {
        folio_ingreso: fila.folio_ingreso,
        corralon_id: fila.corralon_id,
        corralon_nombre: fila.corralon_nombre,
        fecha_ingreso: fila.fecha_ingreso,
        fecha_salida: fila.fecha_salida,
      },
    };
  }

  private mapearInfraccionZip(infraccion: Infraccion): InfraccionZipData {
    return {
      id: infraccion.id,
      placa_vehiculo: infraccion.placa_vehiculo,
      motivo: infraccion.motivo,
      edad_conductor: infraccion.edad_conductor,
      estatus: infraccion.estatus,
      latitud: infraccion.latitud,
      longitud: infraccion.longitud,
      direccion_formateada: infraccion.direccion_formateada,
      oficial_id: infraccion.oficial_id,
      created_at: infraccion.created_at,
      updated_at: infraccion.updated_at,
    };
  }

  private async procesarEvidencias(
    filas: Evidencia[],
  ): Promise<EvidenciaZipArchivo[]> {
    const archivos: EvidenciaZipArchivo[] = [];

    for (let indice = 0; indice < filas.length; indice += 1) {
      const evidencia = filas[indice]!;
      const numero = indice + 1;

      if (esUrlEvidenciaExterna(evidencia.url_archivo)) {
        archivos.push({
          nombreArchivo: `evidencia-${numero}-url.txt`,
          nombreReporte: `evidencia-${numero}-url.txt — referencia externa`,
          buffer: Buffer.from(
            construirEvidenciaExternaTxt(evidencia.url_archivo),
            'utf-8',
          ),
        });
        continue;
      }

      try {
        const contenido = await this.evidenceStorage.getEvidence(
          evidencia.url_archivo,
        );
        const extension = resolverExtensionEvidencia(
          evidencia.url_archivo,
          contenido.content_type,
        );
        const nombre = `evidencia-${numero}${extension}`;

        archivos.push({
          nombreArchivo: nombre,
          nombreReporte: nombre,
          buffer: contenido.buffer,
        });
      } catch (error) {
        if (
          error instanceof EvidenceStorageError &&
          error.code === 'FILE_NOT_FOUND'
        ) {
          throw new EvidenciasZipError(
            'FILE_NOT_FOUND',
            'No se pudo leer una evidencia desde el almacenamiento.',
            {
              evidencia_id: evidencia.id,
              url_archivo: evidencia.url_archivo,
            },
          );
        }

        throw error;
      }
    }

    return archivos;
  }
}

export const evidenciasZipService = new EvidenciasZipService();
