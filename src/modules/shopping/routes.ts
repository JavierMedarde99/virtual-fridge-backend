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
import {
  addShoppingLine,
  checkShoppingLine,
  deleteShoppingLine,
  listShopping,
  updateShoppingLine,
} from './service.js';

const addSchema = z.object({
  name: nameSchema,
  amount: amountSchema,
  unit: unitSchema,
});

const updateSchema = z.object({
  amount: amountSchema.optional(),
  unit: unitSchema.optional(),
});

export function registerShoppingRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/shopping',
    {
      preValidation: requireSession,
      schema: {
        tags: ['shopping'],
        summary: 'Lista pendientes y comprados recientes',
      },
    },
    async (request) => {
      return listShopping(request.auth.householdId);
    },
  );

  app.post(
    '/api/v1/shopping',
    {
      preValidation: requireSession,
      schema: {
        tags: ['shopping'],
        summary: 'Añade una línea manual a la lista de la compra',
        body: addSchema,
      },
    },
    async (request, reply) => {
      const input = addSchema.parse(request.body);
      const line = await addShoppingLine(
        request.auth.householdId,
        request.auth.userId,
        input,
      );
      return reply.code(201).send(line);
    },
  );

  app.patch(
    '/api/v1/shopping/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['shopping'],
        summary: 'Actualiza cantidad o unidad de una línea',
        params: idParamsSchema,
        body: updateSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const patch = updateSchema.parse(request.body);
      const line = await updateShoppingLine(
        request.auth.householdId,
        id,
        patch,
      );
      if (!line) {
        throw ApiError.notFound('Línea de la compra no encontrada');
      }
      return line;
    },
  );

  app.delete(
    '/api/v1/shopping/:id',
    {
      preValidation: requireSession,
      schema: {
        tags: ['shopping'],
        summary: 'Elimina una línea de la lista de la compra',
        params: idParamsSchema,
      },
    },
    async (request, reply) => {
      const { id } = idParamsSchema.parse(request.params);
      const deleted = await deleteShoppingLine(
        request.auth.householdId,
        id,
      );
      if (!deleted) {
        throw ApiError.notFound('Línea de la compra no encontrada');
      }
      return reply.code(204).send();
    },
  );

  app.post(
    '/api/v1/shopping/:id/check',
    {
      preValidation: requireSession,
      schema: {
        tags: ['shopping'],
        summary: 'Marca una línea como comprada y la mueve al inventario',
        params: idParamsSchema,
      },
    },
    async (request) => {
      const { id } = idParamsSchema.parse(request.params);
      const item = await checkShoppingLine(request.auth.householdId, id);
      if (!item) {
        throw ApiError.notFound('Línea de la compra no encontrada');
      }
      return item;
    },
  );
}
