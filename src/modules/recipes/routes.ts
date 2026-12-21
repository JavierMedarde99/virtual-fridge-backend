import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../lib/errors.js';
import {
  amountSchema,
  idParamsSchema,
  nameSchema,
  unitSchema,
} from '../../lib/validation.js';
import { requireSession } from '../../plugins/require-session.js';
import { addMissingToShopping, previewCook } from './cook.js';
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  listRecipes,
  updateRecipe,
} from './service.js';

const ingredientSchema = z.object({
  name: nameSchema,
  amount: amountSchema,
  unit: unitSchema,
});

const recipeSchema = z.object({
  name: nameSchema,
  baseServings: z
    .number({ error: 'Las raciones deben ser un número' })
    .int('Las raciones deben ser un número entero')
    .positive('Las raciones deben ser mayores que cero')
    .max(100, 'Las raciones no pueden superar 100'),
  ingredients: z
    .array(ingredientSchema)
    .min(1, 'La receta debe tener al menos un ingrediente'),
  steps: z
    .array(
      z
        .string({ error: 'El paso debe ser texto' })
        .trim()
        .min(1, 'El paso no puede estar vacío'),
    )
    .min(1, 'La receta debe tener al menos un paso'),
});

const cookPreviewSchema = z.object({
  servings: z
    .number({ error: 'Las raciones deben ser un número' })
    .int('Las raciones deben ser un número entero')
    .positive('Las raciones deben ser mayores que cero')
    .max(100, 'Las raciones no pueden superar 100'),
});

export function registerRecipeRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/recipes',
    {
      preValidation: requireSession,
      schema: { tags: ['recipes'], summary: 'Lista las recetas del hogar' },
    },
    async (request) => {
      return { recipes: await listRecipes(request.auth.householdId) };
    },
  );

  app.post(
    '/api/v1/recipes',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Crea una receta con ingredientes y pasos',
        body: recipeSchema,
      },
    },
    async (request, reply) => {
      const input = recipeSchema.parse(request.body);
      const recipe = await createRecipe(
        request.auth.householdId,
        request.auth.userId,
        input,
      );
      return reply.code(201).send(recipe);
    },
  );

  app.get(
    '/api/v1/recipes/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Devuelve una receta completa',
        params: idParamsSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const recipe = await getRecipe(request.auth.householdId, id);
      if (!recipe) {
        throw ApiError.notFound('Receta no encontrada');
      }
      return recipe;
    },
  );

  app.post(
    '/api/v1/recipes/:id/cook-preview',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Calcula los ingredientes que faltan para cocinar',
        params: idParamsSchema,
        body: cookPreviewSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const { servings } = cookPreviewSchema.parse(request.body);
      return previewCook({
        householdId: request.auth.householdId,
        recipeId: id,
        servings,
      });
    },
  );

  app.post(
    '/api/v1/recipes/:id/add-missing-to-list',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Añade los ingredientes que faltan a la lista de la compra',
        params: idParamsSchema,
        body: cookPreviewSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const { servings } = cookPreviewSchema.parse(request.body);
      return addMissingToShopping({
        householdId: request.auth.householdId,
        recipeId: id,
        servings,
        userId: request.auth.userId,
      });
    },
  );

  app.patch(
    '/api/v1/recipes/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Reemplaza los datos de una receta',
        params: idParamsSchema,
        body: recipeSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const input = recipeSchema.parse(request.body);
      const recipe = await updateRecipe(
        request.auth.householdId,
        id,
        input,
      );
      if (!recipe) {
        throw ApiError.notFound('Receta no encontrada');
      }
      return recipe;
    },
  );

  app.delete(
    '/api/v1/recipes/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['recipes'],
        summary: 'Elimina una receta',
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const { id } = idParamsSchema.parse(request.params);
      const deleted = await deleteRecipe(request.auth.householdId, id);
      if (!deleted) {
        throw ApiError.notFound('Receta no encontrada');
      }
      return reply.code(204).send();
    },
  );
}
