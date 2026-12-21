import { and, asc, eq, like } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { products } from '../../db/schema.js';
import { normalizeName } from '../../lib/normalize.js';

export interface ProductSummary {
  id: string;
  name: string;
}

function cleanDisplayName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Devuelve el producto del hogar con ese nombre normalizado; lo crea si no
 * existe. La unicidad (household_id, normalized_name) evita duplicados.
 */
export async function findOrCreateProduct(
  householdId: string,
  name: string,
): Promise<ProductSummary> {
  const normalizedName = normalizeName(name);

  const [existing] = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(
      and(
        eq(products.householdId, householdId),
        eq(products.normalizedName, normalizedName),
      ),
    )
    .limit(1);

  if (existing) {
    return existing;
  }

  const [created] = await db
    .insert(products)
    .values({
      householdId,
      name: cleanDisplayName(name),
      normalizedName,
    })
    .onConflictDoNothing()
    .returning({ id: products.id, name: products.name });

  if (created) {
    return created;
  }

  const [raced] = await db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(
      and(
        eq(products.householdId, householdId),
        eq(products.normalizedName, normalizedName),
      ),
    )
    .limit(1);

  if (!raced) {
    throw new Error('No se pudo crear el producto');
  }

  return raced;
}

/** Busca hasta 10 productos del hogar por nombre normalizado. */
export async function searchProducts(
  householdId: string,
  query: string,
): Promise<ProductSummary[]> {
  const normalizedQuery = normalizeName(query);

  const where =
    normalizedQuery.length > 0
      ? and(
          eq(products.householdId, householdId),
          like(products.normalizedName, `%${normalizedQuery}%`),
        )
      : eq(products.householdId, householdId);

  return db
    .select({ id: products.id, name: products.name })
    .from(products)
    .where(where)
    .orderBy(asc(products.name))
    .limit(10);
}
