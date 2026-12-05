export type Unit = 'g' | 'ml' | 'ud';

export type UnitFamily = 'mass' | 'volume' | 'count';

export const UNITS: readonly Unit[] = ['g', 'ml', 'ud'] as const;

export function unitFamily(unit: Unit): UnitFamily {
  switch (unit) {
    case 'g':
      return 'mass';
    case 'ml':
      return 'volume';
    case 'ud':
      return 'count';
  }
}

/** Redondea a dos decimales, que es la precisión de todas las cantidades. */
export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatNumber(value: number): string {
  return String(round2(value)).replace('.', ',');
}

/**
 * Formatea una cantidad en unidad base para mostrarla en español.
 * Solo convierte g→kg y ml→l a partir de 1000.
 */
export function formatAmount(amount: number, unit: Unit): string {
  if (unit === 'g' && amount >= 1000) {
    return `${formatNumber(amount / 1000)} kg`;
  }
  if (unit === 'ml' && amount >= 1000) {
    return `${formatNumber(amount / 1000)} l`;
  }
  return `${formatNumber(amount)} ${unit}`;
}
