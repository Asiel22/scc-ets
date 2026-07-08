import { describe, expect, it } from 'vitest';
import { calcularDistanciaKm } from '../distancia.js';

describe('calcularDistanciaKm', () => {
  it('calcula distancia aproximada entre dos puntos conocidos', () => {
    // CDMX centro aprox. vs corralón oriente demo (~10 km)
    const distancia = calcularDistanciaKm(
      19.4326,
      -99.1332,
      19.3393,
      -99.0238,
    );

    expect(distancia).not.toBeNull();
    expect(distancia!).toBeGreaterThan(14);
    expect(distancia!).toBeLessThan(16);
    expect(String(distancia).split('.')[1]?.length ?? 0).toBeLessThanOrEqual(2);
  });

  it('acepta coordenadas como string parseable', () => {
    const distancia = calcularDistanciaKm('19.4326', '-99.1332', '19.3393', '-99.0238');

    expect(distancia).not.toBeNull();
    expect(distancia!).toBeGreaterThan(0);
  });

  it('devuelve null con coordenadas inválidas', () => {
    expect(calcularDistanciaKm('invalid', -99.1, 19.3, -99.0)).toBeNull();
    expect(calcularDistanciaKm(19.4, 200, 19.3, -99.0)).toBeNull();
    expect(calcularDistanciaKm(95, -99.1, 19.3, -99.0)).toBeNull();
  });
});
