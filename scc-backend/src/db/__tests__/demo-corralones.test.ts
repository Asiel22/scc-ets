import { describe, expect, it } from 'vitest';
import { DEMO_CORRALONES_DEFINITIONS } from '../demo-corralones.js';

describe('demo-corralones', () => {
  it('incluye Corralón Demo Saturable SCC con capacidad de 3 espacios', () => {
    const saturable = DEMO_CORRALONES_DEFINITIONS.find(
      (corralon) => corralon.nombre === 'Corralón Demo Saturable SCC',
    );

    expect(saturable).toBeDefined();
    expect(saturable?.capacidad_maxima).toBe(3);
    expect(saturable?.latitud).toBe('19.5030');
    expect(saturable?.longitud).toBe('-99.1450');
    expect(saturable?.zona).toBe('Demo');
  });

  it('incluye Corralón Norte SCC cerca de Zacatenco', () => {
    const norte = DEMO_CORRALONES_DEFINITIONS.find(
      (corralon) => corralon.nombre === 'Corralón Norte SCC',
    );

    expect(norte).toBeDefined();
    expect(norte?.latitud).toBe('19.5007');
    expect(norte?.longitud).toBe('-99.1469');
    expect(norte?.zona).toBe('Norte');
  });

  it('define exactamente 4 corralones demo idempotentes por nombre', () => {
    const nombres = DEMO_CORRALONES_DEFINITIONS.map((corralon) => corralon.nombre);
    expect(DEMO_CORRALONES_DEFINITIONS).toHaveLength(4);
    expect(new Set(nombres).size).toBe(4);
  });
});
