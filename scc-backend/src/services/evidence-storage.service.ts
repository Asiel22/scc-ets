import path from 'node:path';
import { existsSync } from 'node:fs';
import { readFile, unlink } from 'node:fs/promises';
import { Storage } from '@google-cloud/storage';

export type EvidenceStorageDriver = 'disk' | 'gcs';

export type EvidenceStorageErrorCode =
  | 'CONFIG_ERROR'
  | 'FILE_NOT_FOUND'
  | 'STORAGE_ERROR'
  | 'INVALID_STORAGE_PATH';

export interface SavedEvidence {
  storage_path: string;
  mime_type: string;
  original_name: string;
}

export interface EvidenceFileContent {
  buffer: Buffer;
  content_type: string;
  filename: string;
}

export class EvidenceStorageError extends Error {
  public readonly code: EvidenceStorageErrorCode;

  constructor(code: EvidenceStorageErrorCode, message: string) {
    super(message);
    this.name = 'EvidenceStorageError';
    this.code = code;
  }
}

export interface EvidenceStorageServiceOptions {
  driver?: EvidenceStorageDriver;
  bucketName?: string;
  evidencePrefix?: string;
  uploadsDir?: string;
  storageClient?: Storage;
}

const DEFAULT_EVIDENCE_PREFIX = 'evidencias';
const UPLOADS_DIR = 'uploads';

const MIME_BY_EXTENSION: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function resolveStorageDriver(): EvidenceStorageDriver {
  const driver = process.env.EVIDENCE_STORAGE_DRIVER?.trim().toLowerCase();
  return driver === 'gcs' ? 'gcs' : 'disk';
}

export function isGcsStoragePath(storagePath: string): boolean {
  return storagePath.startsWith('gcs://');
}

export function parseGcsStoragePath(storagePath: string): {
  bucket: string;
  key: string;
} {
  const match = /^gcs:\/\/([^/]+)\/(.+)$/.exec(storagePath);
  if (!match) {
    throw new EvidenceStorageError(
      'INVALID_STORAGE_PATH',
      'La ruta de almacenamiento GCS no es válida.',
    );
  }

  const bucket = match[1];
  const key = match[2];

  if (!bucket || !key || key.includes('..')) {
    throw new EvidenceStorageError(
      'INVALID_STORAGE_PATH',
      'La ruta de almacenamiento GCS no es válida.',
    );
  }

  return { bucket, key };
}

function assertSafeFilename(filename: string): string {
  const baseName = path.basename(filename);
  if (
    baseName.length === 0 ||
    baseName.includes('..') ||
    baseName.includes('/') ||
    baseName.includes('\\')
  ) {
    throw new EvidenceStorageError(
      'INVALID_STORAGE_PATH',
      'Nombre de archivo de evidencia inválido.',
    );
  }
  return baseName;
}

function inferContentType(filename: string, fallback = 'application/octet-stream'): string {
  const extension = path.extname(filename).toLowerCase();
  return MIME_BY_EXTENSION[extension] ?? fallback;
}

function buildUniqueFilename(originalName: string): string {
  const extension = path.extname(originalName);
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  return `${uniqueSuffix}${extension}`;
}

export class EvidenceStorageService {
  private readonly driver: EvidenceStorageDriver;
  private readonly bucketName?: string;
  private readonly evidencePrefix: string;
  private readonly uploadsDir: string;
  private readonly storageClient?: Storage;

  constructor(options: EvidenceStorageServiceOptions = {}) {
    this.driver = options.driver ?? resolveStorageDriver();
    this.bucketName = options.bucketName ?? process.env.GCS_BUCKET_NAME?.trim();
    this.evidencePrefix =
      options.evidencePrefix ??
      process.env.GCS_EVIDENCE_PREFIX?.trim() ??
      DEFAULT_EVIDENCE_PREFIX;
    this.uploadsDir = options.uploadsDir ?? UPLOADS_DIR;
    this.storageClient = options.storageClient;
  }

  public async saveEvidence(file: Express.Multer.File): Promise<SavedEvidence> {
    if (this.driver === 'gcs') {
      return this.saveEvidenceToGcs(file);
    }
    return this.saveEvidenceToDisk(file);
  }

  public async getEvidence(storagePath: string): Promise<EvidenceFileContent> {
    if (isGcsStoragePath(storagePath)) {
      return this.getEvidenceFromGcs(storagePath);
    }
    return this.getEvidenceFromDisk(storagePath);
  }

  private saveEvidenceToDisk(file: Express.Multer.File): SavedEvidence {
    const filename = assertSafeFilename(file.filename);
    return {
      storage_path: `/uploads/${filename}`,
      mime_type: file.mimetype,
      original_name: file.originalname,
    };
  }

  private async saveEvidenceToGcs(
    file: Express.Multer.File,
  ): Promise<SavedEvidence> {
    const bucketName = this.requireBucketName();
    const filename = buildUniqueFilename(file.originalname);
    const objectKey = `${this.evidencePrefix}/${filename}`;

    try {
      const buffer = await readFile(file.path);
      const bucket = this.getStorageClient().bucket(bucketName);
      await bucket.file(objectKey).save(buffer, {
        contentType: file.mimetype,
        resumable: false,
      });

      await this.removeLocalTempFile(file.path);

      return {
        storage_path: `gcs://${bucketName}/${objectKey}`,
        mime_type: file.mimetype,
        original_name: file.originalname,
      };
    } catch (error) {
      throw new EvidenceStorageError(
        'STORAGE_ERROR',
        'No se pudo guardar la evidencia en Cloud Storage.',
      );
    }
  }

  private async getEvidenceFromDisk(
    storagePath: string,
  ): Promise<EvidenceFileContent> {
    const filename = assertSafeFilename(storagePath);
    const absolutePath = path.join(process.cwd(), this.uploadsDir, filename);

    if (!existsSync(absolutePath)) {
      throw new EvidenceStorageError(
        'FILE_NOT_FOUND',
        'El archivo de la evidencia no se encuentra en el servidor.',
      );
    }

    const buffer = await readFile(absolutePath);

    return {
      buffer,
      content_type: inferContentType(filename),
      filename,
    };
  }

  private async getEvidenceFromGcs(
    storagePath: string,
  ): Promise<EvidenceFileContent> {
    const { bucket, key } = parseGcsStoragePath(storagePath);
    const gcsFile = this.getStorageClient().bucket(bucket).file(key);

    try {
      const [exists] = await gcsFile.exists();
      if (!exists) {
        throw new EvidenceStorageError(
          'FILE_NOT_FOUND',
          'El archivo de la evidencia no se encuentra en Cloud Storage.',
        );
      }

      const [buffer] = await gcsFile.download();
      const [metadata] = await gcsFile.getMetadata();
      const filename = path.basename(key);

      return {
        buffer,
        content_type:
          typeof metadata.contentType === 'string'
            ? metadata.contentType
            : inferContentType(filename),
        filename,
      };
    } catch (error) {
      if (error instanceof EvidenceStorageError) {
        throw error;
      }
      throw new EvidenceStorageError(
        'STORAGE_ERROR',
        'No se pudo recuperar la evidencia desde Cloud Storage.',
      );
    }
  }

  private requireBucketName(): string {
    if (!this.bucketName) {
      throw new EvidenceStorageError(
        'CONFIG_ERROR',
        'GCS_BUCKET_NAME es requerido cuando EVIDENCE_STORAGE_DRIVER=gcs.',
      );
    }
    return this.bucketName;
  }

  private getStorageClient(): Storage {
    if (this.storageClient) {
      return this.storageClient;
    }

    return new Storage();
  }

  private async removeLocalTempFile(filePath: string): Promise<void> {
    try {
      await unlink(filePath);
    } catch {
      // El archivo temporal de multer puede no existir si ya fue eliminado.
    }
  }
}

export const evidenceStorageService = new EvidenceStorageService();
