import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../lib/errors.js';
import { requireSession } from '../../plugins/require-session.js';
import {
  addPantryItem,
  deletePantryItem,
  listPantry,
  updatePantryItem,
} from './service.js';

const unitSchema = z.enum(['g', 'ml', 'ud'], {
  error: 'La unidad debe ser g, ml o ud',
});

const locationSchema = z.enum(['fridge', 'freezer', 'pantry'], {
  error: 'La ubicación debe ser fridge, freezer o pantry',
});

const nameSchema = z
  .string({ error: 'El nombre es obligatorio' })
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(120, 'El nombre es demasiado largo');

const amountSchema = z
  .number({ error: 'La cantidad debe ser un número' })
  .finite('La cantidad debe ser un número finito')
  .positive('La cantidad debe ser mayor que cero');

const expiresOnSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD');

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

const idParamsSchema = z.object({
  id: z.uuid('El identificador no es válido'),
});

export function registerPantryRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/pantry',
    { preHandler: requireSession },
    async (request) => {
      return listPantry(request.auth.householdId);
    },
  );

  app.post(
    '/api/v1/pantry',
    { preHandler: requireSession },
    async (request, reply) => {
      const input = addPantrySchema.parse(request.body);
      const item = await addPantryItem(request.auth.householdId, input);
      return reply.code(201).send(item);
    },
  );

  app.patch(
    '/api/v1/pantry/:id',
    { preHandler: requireSession },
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
    { preHandler: requireSession },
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
