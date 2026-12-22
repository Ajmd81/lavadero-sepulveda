import paquete from '../../../package.json';
import { idsDeLicencia, paquetesConLicencia, textosDeLicencia } from '@/licencias';

const nombres = new Set(paquetesConLicencia().map((p) => p.nombre));

describe('licencias de código abierto', () => {
  it('incluye todas las dependencias de la app (si falla: npm run licencias)', () => {
    const faltan = Object.keys(paquete.dependencies).filter((n) => !nombres.has(n));
    expect(faltan).toEqual([]);
  });

  it('no incluye las herramientas de desarrollo, que no van en el APK', () => {
    const herramientas = ['jest', 'jest-expo', 'eslint', 'eslint-config-expo', 'typescript', '@testing-library/react-native'];
    expect(herramientas.filter((n) => nombres.has(n))).toEqual([]);
  });

  it('cada paquete tiene el texto de alguna de sus licencias', () => {
    const textos = new Map(textosDeLicencia().map((t) => [t.id, t.texto]));
    const sinTexto = paquetesConLicencia().filter((p) => !idsDeLicencia(p.licencia).some((id) => textos.get(id)));
    expect(sinTexto.map((p) => `${p.nombre} (${p.licencia})`)).toEqual([]);
  });

  it('separa las expresiones SPDX en licencias sueltas', () => {
    expect(idsDeLicencia('(MIT OR Apache-2.0)')).toEqual(['MIT', 'Apache-2.0']);
    expect(idsDeLicencia('MIT AND Apache-2.0')).toEqual(['MIT', 'Apache-2.0']);
    expect(idsDeLicencia('BSD-3-Clause')).toEqual(['BSD-3-Clause']);
  });

  it('guarda el copyright de las bibliotecas principales', () => {
    const rn = paquetesConLicencia().find((p) => p.nombre === 'react-native');
    expect(rn?.licencia).toBe('MIT');
    expect(rn?.copyright.join(' ')).toMatch(/Meta Platforms/);
  });
});
