import { and, asc, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  recipeIngredients,
  recipeSteps,
  recipes,
} from '../../db/schema.js';
import { normalizeName } from '../../lib/normalize.js';
import type { Unit } from '../../lib/units.js';

export interface RecipeIngredientInput {
  name: string;
  amount: number;
  unit: Unit;
}

export interface RecipeInput {
  name: string;
  baseServings: number;
  ingredients: RecipeIngredientInput[];
  steps: string[];
}

export interface RecipeView extends RecipeInput {
  id: string;
  createdAt: string;
}

export interface RecipeSummary {
  id: string;
  name: string;
  baseServings: number;
  createdAt: string;
}

async function insertChildren(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  recipeId: string,
  input: RecipeInput,
): Promise<void> {
  await tx.insert(recipeIngredients).values(
    input.ingredients.map((ingredient, index) => ({
      recipeId,
      productId: null,
      name: ingredient.name.trim(),
      normalizedName: normalizeName(ingredient.name),
      amount: String(ingredient.amount),
      unit: ingredient.unit,
      position: index,
    })),
  );

  await tx.insert(recipeSteps).values(
    input.steps.map((text, index) => ({
      recipeId,
      position: index,
      text: text.trim(),
    })),
  );
}

export async function getRecipe(
  householdId: string,
  id: string,
): Promise<RecipeView | null> {
  const [recipe] = await db
    .select()
    .from(recipes)
    .where(and(eq(recipes.householdId, householdId), eq(recipes.id, id)))
    .limit(1);

  if (!recipe) {
    return null;
  }

  const ingredients = await db
    .select()
    .from(recipeIngredients)
    .where(eq(recipeIngredients.recipeId, id))
    .orderBy(asc(recipeIngredients.position));

  const steps = await db
    .select()
    .from(recipeSteps)
    .where(eq(recipeSteps.recipeId, id))
    .orderBy(asc(recipeSteps.position));

  return {
    id: recipe.id,
    name: recipe.name,
    baseServings: recipe.baseServings,
    createdAt: recipe.createdAt.toISOString(),
    ingredients: ingredients.map((ingredient) => ({
      name: ingredient.name,
      amount: Number(ingredient.amount),
      unit: ingredient.unit,
    })),
    steps: steps.map((step) => step.text),
  };
}

export async function createRecipe(
  householdId: string,
  userId: string,
  input: RecipeInput,
): Promise<RecipeView> {
  const id = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(recipes)
      .values({
        householdId,
        name: input.name.trim(),
        baseServings: input.baseServings,
        createdBy: userId,
      })
      .returning({ id: recipes.id });

    if (!created) {
      throw new Error('No se pudo crear la receta');
    }

    await insertChildren(tx, created.id, input);
    return created.id;
  });

  const view = await getRecipe(householdId, id);
  if (!view) {
    throw new Error('No se pudo leer la receta recién creada');
  }
  return view;
}

export async function updateRecipe(
  householdId: string,
  id: string,
  input: RecipeInput,
): Promise<RecipeView | null> {
  const found = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: recipes.id })
      .from(recipes)
      .where(and(eq(recipes.householdId, householdId), eq(recipes.id, id)))
      .limit(1);

    if (!existing) {
      return false;
    }

    await tx
      .update(recipes)
      .set({
        name: input.name.trim(),
        baseServings: input.baseServings,
      })
      .where(eq(recipes.id, id));

    await tx
      .delete(recipeIngredients)
      .where(eq(recipeIngredients.recipeId, id));
    await tx.delete(recipeSteps).where(eq(recipeSteps.recipeId, id));

    await insertChildren(tx, id, input);
    return true;
  });

  if (!found) {
    return null;
  }

  return getRecipe(householdId, id);
}

export async function listRecipes(
  householdId: string,
): Promise<RecipeSummary[]> {
  const rows = await db
    .select({
      id: recipes.id,
      name: recipes.name,
      baseServings: recipes.baseServings,
      createdAt: recipes.createdAt,
    })
    .from(recipes)
    .where(eq(recipes.householdId, householdId))
    .orderBy(asc(recipes.name));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    baseServings: row.baseServings,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function deleteRecipe(
  householdId: string,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(recipes)
    .where(and(eq(recipes.householdId, householdId), eq(recipes.id, id)))
    .returning({ id: recipes.id });

  return deleted.length > 0;
}
