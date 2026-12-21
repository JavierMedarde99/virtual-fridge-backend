import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  pantryItems,
  products,
  type PantryLocation,
} from '../../db/schema.js';
import type { Unit } from '../../lib/units.js';
import { findOrCreateProduct } from '../products/service.js';

export interface PantryItem {
  id: string;
  productId: string;
  name: string;
  amount: number;
  unit: Unit;
  location: PantryLocation;
  expiresOn: string | null;
}

export interface PantryGroups {
  fridge: PantryItem[];
  freezer: PantryItem[];
  pantry: PantryItem[];
}

export interface AddPantryInput {
  name: string;
  amount: number;
  unit: Unit;
  location?: PantryLocation;
  expiresOn?: string | null;
}

export interface UpdatePantryInput {
  name?: string;
  amount?: number;
  unit?: Unit;
  location?: PantryLocation;
  expiresOn?: string | null;
}

interface PantryRow {
  id: string;
  productId: string;
  name: string;
  amount: string;
  unit: Unit;
  location: PantryLocation;
  expiresOn: string | null;
}

function toItem(row: PantryRow): PantryItem {
  return {
    id: row.id,
    productId: row.productId,
    name: row.name,
    amount: Number(row.amount),
    unit: row.unit,
    location: row.location,
    expiresOn: row.expiresOn,
  };
}

const itemSelection = {
  id: pantryItems.id,
  productId: pantryItems.productId,
  name: products.name,
  amount: pantryItems.amount,
  unit: pantryItems.unit,
  location: pantryItems.location,
  expiresOn: pantryItems.expiresOn,
};

export async function listPantry(
  householdId: string,
): Promise<PantryGroups> {
  const rows = await db
    .select(itemSelection)
    .from(pantryItems)
    .innerJoin(products, eq(products.id, pantryItems.productId))
    .where(eq(pantryItems.householdId, householdId))
    .orderBy(asc(products.name));

  const groups: PantryGroups = { fridge: [], freezer: [], pantry: [] };
  for (const row of rows) {
    groups[row.location].push(toItem(row));
  }
  return groups;
}

export async function addPantryItem(
  householdId: string,
  input: AddPantryInput,
): Promise<PantryItem> {
  const product = await findOrCreateProduct(householdId, input.name);

  const [created] = await db
    .insert(pantryItems)
    .values({
      householdId,
      productId: product.id,
      amount: String(input.amount),
      unit: input.unit,
      location: input.location ?? 'pantry',
      expiresOn: input.expiresOn ?? null,
    })
    .returning({ id: pantryItems.id });

  if (!created) {
    throw new Error('No se pudo añadir el producto al inventario');
  }

  const [row] = await db
    .select(itemSelection)
    .from(pantryItems)
    .innerJoin(products, eq(products.id, pantryItems.productId))
    .where(eq(pantryItems.id, created.id))
    .limit(1);

  if (!row) {
    throw new Error('No se pudo leer el producto recién creado');
  }

  return toItem(row);
}

export async function updatePantryItem(
  householdId: string,
  id: string,
  patch: UpdatePantryInput,
): Promise<PantryItem | null> {
  const [existing] = await db
    .select({ id: pantryItems.id })
    .from(pantryItems)
    .where(
      and(
        eq(pantryItems.householdId, householdId),
        eq(pantryItems.id, id),
      ),
    )
    .limit(1);

  if (!existing) {
    return null;
  }

  const updates: Partial<typeof pantryItems.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (patch.name !== undefined) {
    const product = await findOrCreateProduct(householdId, patch.name);
    updates.productId = product.id;
  }
  if (patch.amount !== undefined) {
    updates.amount = String(patch.amount);
  }
  if (patch.unit !== undefined) {
    updates.unit = patch.unit;
  }
  if (patch.location !== undefined) {
    updates.location = patch.location;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'expiresOn')) {
    updates.expiresOn = patch.expiresOn ?? null;
  }

  await db
    .update(pantryItems)
    .set(updates)
    .where(
      and(
        eq(pantryItems.householdId, householdId),
        eq(pantryItems.id, id),
      ),
    );

  const [row] = await db
    .select(itemSelection)
    .from(pantryItems)
    .innerJoin(products, eq(products.id, pantryItems.productId))
    .where(eq(pantryItems.id, id))
    .limit(1);

  return row ? toItem(row) : null;
}

export async function deletePantryItem(
  householdId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(pantryItems)
    .where(
      and(
        eq(pantryItems.householdId, householdId),
        eq(pantryItems.id, id),
      ),
    )
    .returning({ id: pantryItems.id });

  return deleted.length > 0;
}
