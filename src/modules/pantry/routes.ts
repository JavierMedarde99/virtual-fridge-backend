import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../lib/errors.js';
import {
  amountSchema,
  expiresOnSchema,
  idParamsSchema,
  locationSchema,
  nameSchema,
  unitSchema,
} from '../../lib/validation.js';
import { requireSession } from '../../plugins/require-session.js';
import {
  addPantryItem,
  deletePantryItem,
  listPantry,
  updatePantryItem,
} from './service.js';

const addPantrySchema = z.object({
  name: nameSchema,
  amount: amountSchema,
  unit: unitSchema,
  location: locationSchema.optional().default('pantry'),
  expiresOn: expiresOnSchema.nullable().optional(),
});

const updatePantrySchema = z.object({
  name: nameSchema.optional(),
  amount: amountSchema.optional(),
  unit: unitSchema.optional(),
  location: locationSchema.optional(),
  expiresOn: expiresOnSchema.nullable().optional(),
});

export function registerPantryRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/pantry',
    {
      preValidation: requireSession,
      schema: { tags: ['pantry'], summary: 'Lista el inventario por ubicación' },
    },
    async (request) => {
      return listPantry(request.auth.householdId);
    },
  );

  app.post(
    '/api/v1/pantry',
    {
      preValidation: requireSession,
      schema: {
        tags: ['pantry'],
        summary: 'Añade un producto al inventario',
        body: addPantrySchema,
      },
    },
    async (request, reply) => {
      const input = addPantrySchema.parse(request.body);
      const item = await addPantryItem(request.auth.householdId, input);
      return reply.code(201).send(item);
    },
  );

  app.patch(
    '/api/v1/pantry/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['pantry'],
        summary: 'Actualiza un producto del inventario',
        params: idParamsSchema,
        body: updatePantrySchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const patch = updatePantrySchema.parse(request.body);
      const item = await updatePantryItem(
        request.auth.householdId,
        id,
        patch,
      );
      if (!item) {
        throw ApiError.notFound('Producto de inventario no encontrado');
      }
      return item;
    },
  );

  app.delete(
    '/api/v1/pantry/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['pantry'],
        summary: 'Elimina un producto del inventario',
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const { id } = idParamsSchema.parse(request.params);
      const deleted = await deletePantryItem(
        request.auth.householdId,
        id,
      );
      if (!deleted) {
        throw ApiError.notFound('Producto de inventario no encontrado');
      }
      return reply.code(204).send();
    },
  );
}
