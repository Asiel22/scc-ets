import { describe, expect, it } from 'vitest';
import {
  crearCorralonBodySchema,
  latitudCorralonValueSchema,
  longitudCorralonValueSchema,
} from '../corralon-validation.js';

describe('corralon-validation', () => {
  it('acepta crear corralón sin latitud/longitud', () => {
    const parsed = crearCorralonBodySchema.safeParse({
      nombre: 'Corralón Sin GPS',
      capacidad_maxima: 20,
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.latitud).toBeNull();
    expect(parsed.data?.longitud).toBeNull();
  });

  it('acepta latitud/longitud vacías como null', () => {
    const parsed = crearCorralonBodySchema.safeParse({
      nombre: 'Corralón Vacío',
      capacidad_maxima: 15,
      latitud: '',
      longitud: '',
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.latitud).toBeNull();
    expect(parsed.data?.longitud).toBeNull();
  });

  it('acepta capacidad_maxima 10000', () => {
    const parsed = crearCorralonBodySchema.safeParse({
      nombre: 'Corralón Grande',
      capacidad_maxima: 10000,
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data?.capacidad_maxima).toBe(10000);
  });

  it('rechaza capacidad_maxima 10001', () => {
    const parsed = crearCorralonBodySchema.safeParse({
      nombre: 'Corralón Excesivo',
      capacidad_maxima: 10001,
    });

    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.flatten().fieldErrors.capacidad_maxima).toContain(
        'La capacidad máxima debe estar entre 1 y 10000.',
      );
    }
  });

  it('rechaza latitud 99 con mensaje por campo', () => {
    const parsed = latitudCorralonValueSchema.safeParse(99);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toBe(
        'La latitud debe estar entre -90 y 90.',
      );
    }
  });

  it('rechaza longitud -200 con mensaje por campo', () => {
    const parsed = longitudCorralonValueSchema.safeParse(-200);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      expect(parsed.error.issues[0]?.message).toBe(
        'La longitud debe estar entre -180 y 180.',
      );
    }
  });
});
