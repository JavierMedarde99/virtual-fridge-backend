import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  pantryItems,
  products,
  shoppingListItems,
  type ShoppingSource,
} from '../../db/schema.js';
import type { Unit } from '../../lib/units.js';
import type { PantryItem } from '../pantry/service.js';
import { findOrCreateProduct } from '../products/service.js';

export interface ShoppingLine {
  id: string;
  productId: string;
  name: string;
  amount: number;
  unit: Unit;
  source: ShoppingSource;
  addedBy: string;
  checkedAt: string | null;
}

export interface ShoppingGroups {
  pending: ShoppingLine[];
  done: ShoppingLine[];
}

export interface AddShoppingInput {
  name: string;
  amount: number;
  unit: Unit;
}

export interface UpdateShoppingInput {
  amount?: number;
  unit?: Unit;
}

const lineSelection = {
  id: shoppingListItems.id,
  productId: shoppingListItems.productId,
  name: products.name,
  amount: shoppingListItems.amount,
  unit: shoppingListItems.unit,
  source: shoppingListItems.source,
  addedBy: shoppingListItems.addedBy,
  checkedAt: shoppingListItems.checkedAt,
};

interface LineRow {
  id: string;
  productId: string;
  name: string;
  amount: string;
  unit: Unit;
  source: ShoppingSource;
  addedBy: string;
  checkedAt: Date | null;
}

function toLine(row: LineRow): ShoppingLine {
  return {
    id: row.id,
    productId: row.productId,
    name: row.name,
    amount: Number(row.amount),
    unit: row.unit,
    source: row.source,
    addedBy: row.addedBy,
    checkedAt: row.checkedAt ? row.checkedAt.toISOString() : null,
  };
}

export async function listShopping(
  householdId: string,
): Promise<ShoppingGroups> {
  const pending = await db
    .select(lineSelection)
    .from(shoppingListItems)
    .innerJoin(products, eq(products.id, shoppingListItems.productId))
    .where(
      and(
        eq(shoppingListItems.householdId, householdId),
        isNull(shoppingListItems.checkedAt),
      ),
    )
    .orderBy(desc(shoppingListItems.createdAt));

  const done = await db
    .select(lineSelection)
    .from(shoppingListItems)
    .innerJoin(products, eq(products.id, shoppingListItems.productId))
    .where(
      and(
        eq(shoppingListItems.householdId, householdId),
        isNotNull(shoppingListItems.checkedAt),
      ),
    )
    .orderBy(desc(shoppingListItems.checkedAt))
    .limit(20);

  return { pending: pending.map(toLine), done: done.map(toLine) };
}

export async function addShoppingLine(
  householdId: string,
  userId: string,
  input: AddShoppingInput,
): Promise<ShoppingLine> {
  const product = await findOrCreateProduct(householdId, input.name);

  const [created] = await db
    .insert(shoppingListItems)
    .values({
      householdId,
      productId: product.id,
      amount: String(input.amount),
      unit: input.unit,
      source: 'manual',
      addedBy: userId,
    })
    .returning();

  if (!created) {
    throw new Error('No se pudo añadir la línea de la compra');
  }

  return {
    id: created.id,
    productId: product.id,
    name: product.name,
    amount: Number(created.amount),
    unit: input.unit,
    source: 'manual',
    addedBy: userId,
    checkedAt: null,
  };
}

async function getLineById(
  householdId: string,
  id: string,
): Promise<ShoppingLine | null> {
  const [row] = await db
    .select(lineSelection)
    .from(shoppingListItems)
    .innerJoin(products, eq(products.id, shoppingListItems.productId))
    .where(
      and(
        eq(shoppingListItems.householdId, householdId),
        eq(shoppingListItems.id, id),
      ),
    )
    .limit(1);

  return row ? toLine(row) : null;
}

export async function updateShoppingLine(
  householdId: string,
  id: string,
  patch: UpdateShoppingInput,
): Promise<ShoppingLine | null> {
  const [existing] = await db
    .select({ id: shoppingListItems.id })
    .from(shoppingListItems)
    .where(
      and(
        eq(shoppingListItems.householdId, householdId),
        eq(shoppingListItems.id, id),
      ),
    )
    .limit(1);

  if (!existing) {
    return null;
  }

  const updates: Partial<typeof shoppingListItems.$inferInsert> = {};
  if (patch.amount !== undefined) {
    updates.amount = String(patch.amount);
  }
  if (patch.unit !== undefined) {
    updates.unit = patch.unit;
  }

  if (Object.keys(updates).length > 0) {
    await db
      .update(shoppingListItems)
      .set(updates)
      .where(
        and(
          eq(shoppingListItems.householdId, householdId),
          eq(shoppingListItems.id, id),
        ),
      );
  }

  return getLineById(householdId, id);
}

export async function deleteShoppingLine(
  householdId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(shoppingListItems)
    .where(
      and(
        eq(shoppingListItems.householdId, householdId),
        eq(shoppingListItems.id, id),
      ),
    )
    .returning({ id: shoppingListItems.id });

  return deleted.length > 0;
}

/**
 * Marca una línea como comprada y la suma al inventario en la despensa.
 * Si ya estaba comprada, no vuelve a sumar cantidades.
 */
export async function checkShoppingLine(
  householdId: string,
  id: string,
): Promise<PantryItem | null> {
  return db.transaction(async (tx) => {
    const [line] = await tx
      .select({
        id: shoppingListItems.id,
        productId: shoppingListItems.productId,
        name: products.name,
        amount: shoppingListItems.amount,
        unit: shoppingListItems.unit,
        checkedAt: shoppingListItems.checkedAt,
      })
      .from(shoppingListItems)
      .innerJoin(products, eq(products.id, shoppingListItems.productId))
      .where(
        and(
          eq(shoppingListItems.householdId, householdId),
          eq(shoppingListItems.id, id),
        ),
      )
      .limit(1)
      .for('update');

    if (!line) {
      return null;
    }

    if (line.checkedAt) {
      const [already] = await tx
        .select()
        .from(pantryItems)
        .where(
          and(
            eq(pantryItems.householdId, householdId),
            eq(pantryItems.productId, line.productId),
            eq(pantryItems.unit, line.unit),
            eq(pantryItems.location, 'pantry'),
          ),
        )
        .limit(1);

      return already
        ? {
            id: already.id,
            productId: line.productId,
            name: line.name,
            amount: Number(already.amount),
            unit: line.unit,
            location: 'pantry',
            expiresOn: already.expiresOn,
          }
        : null;
    }

    const [existing] = await tx
      .select()
      .from(pantryItems)
      .where(
        and(
          eq(pantryItems.householdId, householdId),
          eq(pantryItems.productId, line.productId),
          eq(pantryItems.unit, line.unit),
          eq(pantryItems.location, 'pantry'),
        ),
      )
      .limit(1)
      .for('update');

    let pantryId: string;
    let totalAmount: number;

    if (existing) {
      totalAmount = Number(existing.amount) + Number(line.amount);
      await tx
        .update(pantryItems)
        .set({ amount: String(totalAmount), updatedAt: new Date() })
        .where(eq(pantryItems.id, existing.id));
      pantryId = existing.id;
    } else {
      totalAmount = Number(line.amount);
      const [created] = await tx
        .insert(pantryItems)
        .values({
          householdId,
          productId: line.productId,
          amount: String(totalAmount),
          unit: line.unit,
          location: 'pantry',
        })
        .returning({ id: pantryItems.id });

      if (!created) {
        throw new Error('No se pudo mover el producto al inventario');
      }
      pantryId = created.id;
    }

    await tx
      .update(shoppingListItems)
      .set({ checkedAt: new Date() })
      .where(eq(shoppingListItems.id, line.id));

    return {
      id: pantryId,
      productId: line.productId,
      name: line.name,
      amount: totalAmount,
      unit: line.unit,
      location: 'pantry',
      expiresOn: null,
    };
  });
}
