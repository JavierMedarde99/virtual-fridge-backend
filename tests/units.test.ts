import { describe, it, expect } from 'vitest';
import { unitFamily, round2, formatAmount } from '../src/lib/units.js';
import { normalizeName } from '../src/lib/normalize.js';

describe('unidades', () => {
  it('agrupa familias', () => {
    expect(unitFamily('g')).toBe('mass');
    expect(unitFamily('ml')).toBe('volume');
    expect(unitFamily('ud')).toBe('count');
  });
  it('redondea a 2 decimales', () => expect(round2(1.005)).toBe(1.01));
  it('formatea kg y litros', () => {
    expect(formatAmount(1500, 'g')).toBe('1,5 kg');
    expect(formatAmount(2000, 'ml')).toBe('2 l');
    expect(formatAmount(300, 'g')).toBe('300 g');
    expect(formatAmount(2, 'ud')).toBe('2 ud');
  });
});

describe('normalizeName', () => {
  it('quita tildes, mayúsculas y espacios sobrantes', () => {
    expect(normalizeName('  Plátano  ')).toBe('platano');
    expect(normalizeName('TOMATE  Frito')).toBe('tomate frito');
  });
});
