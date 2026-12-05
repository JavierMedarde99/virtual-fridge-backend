/**
 * Normaliza un nombre de producto para búsquedas y para cruzar recetas con
 * inventario: minúsculas, sin diacríticos, espacios colapsados y sin extremos.
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}
