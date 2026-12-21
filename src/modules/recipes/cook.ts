import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { pantryItems, products, shoppingListItems } from '../../db/schema.js';
import { ApiError } from '../../lib/errors.js';
import { normalizeName } from '../../lib/normalize.js';
import {
  round2,
  unitFamily,
  type Unit,
  type UnitFamily,
} from '../../lib/units.js';
import { findOrCreateProduct } from '../products/service.js';
import { getRecipe } from './service.js';

export interface Amount {
  amount: number;
  unit: Unit;
}

export interface CookPreviewIngredient {
  name: string;
  required: Amount;
  have: Amount | null;
  missing: Amount | null;
}

export interface CookPreview {
  servings: number;
  ingredients: CookPreviewIngredient[];
}

export interface PreviewCookInput {
  householdId: string;
  recipeId: string;
  servings: number;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Calcula, para las raciones pedidas, qué ingredientes de una receta faltan
 * comparándolos con el inventario disponible (no caducado y de la misma
 * familia de unidades).
 */
export async function previewCook({
  householdId,
  recipeId,
  servings,
}: PreviewCookInput): Promise<CookPreview> {
  const recipe = await getRecipe(householdId, recipeId);

  if (!recipe) {
    throw ApiError.notFound('Receta no encontrada');
  }

  const normalizedNames = [
    ...new Set(recipe.ingredients.map((ingredient) => normalizeName(ingredient.name))),
  ];

  const available = new Map<string, Map<UnitFamily, number>>();

  if (normalizedNames.length > 0) {
    const rows = await db
      .select({
        normalizedName: products.normalizedName,
        amount: pantryItems.amount,
        unit: pantryItems.unit,
        expiresOn: pantryItems.expiresOn,
      })
      .from(pantryItems)
      .innerJoin(products, eq(products.id, pantryItems.productId))
      .where(
        and(
          eq(pantryItems.householdId, householdId),
          inArray(products.normalizedName, normalizedNames),
        ),
      );

    const today = todayUtc();

    for (const row of rows) {
      if (row.expiresOn !== null && row.expiresOn < today) {
        continue;
      }

      const family = unitFamily(row.unit);
      const byFamily = available.get(row.normalizedName) ?? new Map();
      byFamily.set(family, (byFamily.get(family) ?? 0) + Number(row.amount));
      available.set(row.normalizedName, byFamily);
    }
  }

  const ingredients = recipe.ingredients.map((ingredient) => {
    const normalizedName = normalizeName(ingredient.name);
    const family = unitFamily(ingredient.unit);
    const requiredAmount = round2(
      (ingredient.amount * servings) / recipe.baseServings,
    );

    const availableAmount = available.get(normalizedName)?.get(family);
    const have: Amount | null =
      availableAmount === undefined
        ? null
        : { amount: round2(availableAmount), unit: ingredient.unit };

    const missingAmount = round2(requiredAmount - (have?.amount ?? 0));
    const missing: Amount | null =
      missingAmount > 0
        ? { amount: missingAmount, unit: ingredient.unit }
        : null;

    return {
      name: ingredient.name,
      required: { amount: requiredAmount, unit: ingredient.unit },
      have,
      missing,
    };
  });

  return { servings, ingredients };
}

export interface AddedShoppingLine {
  name: string;
  amount: number;
  unit: Unit;
  merged: boolean;
}

export interface AddMissingInput {
  householdId: string;
  recipeId: string;
  servings: number;
  userId: string;
}

/**
 * Añade a la lista de la compra solo los ingredientes que faltan. Si ya hay
 * una línea pendiente del mismo producto y unidad, suma la cantidad en vez de
 * duplicarla; si la unidad es de otra familia, crea una línea separada.
 */
export async function addMissingToShopping({
  householdId,
  recipeId,
  servings,
  userId,
}: AddMissingInput): Promise<{ added: AddedShoppingLine[] }> {
  const preview = await previewCook({ householdId, recipeId, servings });
  const missing = preview.ingredients.filter(
    (ingredient) => ingredient.missing !== null,
  );

  if (missing.length === 0) {
    return { added: [] };
  }

  const resolved = await Promise.all(
    missing.map(async (ingredient) => ({
      ingredient,
      product: await findOrCreateProduct(householdId, ingredient.name),
    })),
  );

  const added = await db.transaction(async (tx) => {
    const result: AddedShoppingLine[] = [];

    for (const { ingredient, product } of resolved) {
      const amount = ingredient.missing?.amount;
      const unit = ingredient.missing?.unit;

      if (amount === undefined || unit === undefined) {
        continue;
      }

      const pending = await tx
        .select({
          id: shoppingListItems.id,
          amount: shoppingListItems.amount,
          unit: shoppingListItems.unit,
        })
        .from(shoppingListItems)
        .where(
          and(
            eq(shoppingListItems.householdId, householdId),
            eq(shoppingListItems.productId, product.id),
            isNull(shoppingListItems.checkedAt),
          ),
        )
        .for('update');

      const sameFamily = pending.find(
        (line) => unitFamily(line.unit) === unitFamily(unit),
      );

      if (sameFamily) {
        const total = round2(Number(sameFamily.amount) + amount);
        await tx
          .update(shoppingListItems)
          .set({ amount: String(total) })
          .where(eq(shoppingListItems.id, sameFamily.id));

        result.push({
          name: ingredient.name,
          amount: total,
          unit,
          merged: true,
        });
        continue;
      }

      await tx.insert(shoppingListItems).values({
        householdId,
        productId: product.id,
        amount: String(amount),
        unit,
        source: 'recipe',
        addedBy: userId,
      });

      result.push({
        name: ingredient.name,
        amount,
        unit,
        merged: false,
      });
    }

    return result;
  });

  return { added };
}
