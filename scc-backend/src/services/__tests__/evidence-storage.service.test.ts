import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Storage } from '@google-cloud/storage';

vi.mock('node:fs/promises', () => ({
  readFile: vi.fn().mockResolvedValue(Buffer.from('image-data')),
  unlink: vi.fn().mockResolvedValue(undefined),
}));

import {
  EvidenceStorageError,
  EvidenceStorageService,
  isGcsStoragePath,
  parseGcsStoragePath,
  resolveStorageDriver,
} from '../evidence-storage.service.js';

function buildMulterFile(
  overrides: Partial<Express.Multer.File> = {},
): Express.Multer.File {
  return {
    fieldname: 'foto',
    originalname: 'evidencia.jpg',
    encoding: '7bit',
    mimetype: 'image/jpeg',
    size: 1024,
    destination: 'uploads/',
    filename: '1700000000-123456789.jpg',
    path: 'uploads/1700000000-123456789.jpg',
    buffer: Buffer.from('fake-image'),
    stream: null as never,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('resolveStorageDriver', () => {
  it('usa disk por defecto', () => {
    expect(resolveStorageDriver()).toBe('disk');
  });

  it('respeta EVIDENCE_STORAGE_DRIVER=gcs', () => {
    vi.stubEnv('EVIDENCE_STORAGE_DRIVER', 'gcs');
    expect(resolveStorageDriver()).toBe('gcs');
  });
});

describe('parseGcsStoragePath', () => {
  it('parsea rutas gcs://bucket/key', () => {
    expect(
      parseGcsStoragePath('gcs://scc-evidencias/evidencias/1700000000-123.jpg'),
    ).toEqual({
      bucket: 'scc-evidencias',
      key: 'evidencias/1700000000-123.jpg',
    });
  });

  it('rechaza rutas gcs inválidas', () => {
    expect(() => parseGcsStoragePath('gcs://solo-bucket')).toThrow(
      EvidenceStorageError,
    );
  });
});

describe('isGcsStoragePath', () => {
  it('detecta prefijo gcs://', () => {
    expect(isGcsStoragePath('gcs://bucket/evidencias/file.jpg')).toBe(true);
    expect(isGcsStoragePath('/uploads/file.jpg')).toBe(false);
  });
});

describe('EvidenceStorageService.saveEvidence', () => {
  it('driver disk genera path /uploads/<filename>', async () => {
    const service = new EvidenceStorageService({ driver: 'disk' });
    const file = buildMulterFile();

    const result = await service.saveEvidence(file);

    expect(result).toEqual({
      storage_path: '/uploads/1700000000-123456789.jpg',
      mime_type: 'image/jpeg',
      original_name: 'evidencia.jpg',
    });
  });

  it('driver gcs sin bucket lanza CONFIG_ERROR', async () => {
    const service = new EvidenceStorageService({
      driver: 'gcs',
      bucketName: '',
    });
    const file = buildMulterFile();

    const error = await service
      .saveEvidence(file)
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenceStorageError);
    expect((error as EvidenceStorageError).code).toBe('CONFIG_ERROR');
  });

  it('driver gcs sube archivo y devuelve ruta gcs://', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const fileMock = {
      save,
      exists: vi.fn(),
      download: vi.fn(),
      getMetadata: vi.fn(),
    };
    const bucketMock = {
      file: vi.fn(() => fileMock),
    };
    const storageClient = {
      bucket: vi.fn(() => bucketMock),
    } as unknown as Storage;

    const service = new EvidenceStorageService({
      driver: 'gcs',
      bucketName: 'scc-evidencias',
      evidencePrefix: 'evidencias',
      storageClient,
    });

    const result = await service.saveEvidence(buildMulterFile());

    expect(result.storage_path).toMatch(
      /^gcs:\/\/scc-evidencias\/evidencias\/\d+-\d+\.jpg$/,
    );
    expect(save).toHaveBeenCalledWith(Buffer.from('image-data'), {
      contentType: 'image/jpeg',
      resumable: false,
    });
  });
});

describe('EvidenceStorageService.getEvidence', () => {
  it('rechaza rutas gcs malformadas', async () => {
    const service = new EvidenceStorageService({ driver: 'disk' });

    const error = await service
      .getEvidence('gcs://bucket-sin-key')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(EvidenceStorageError);
    expect((error as EvidenceStorageError).code).toBe('INVALID_STORAGE_PATH');
  });
});
