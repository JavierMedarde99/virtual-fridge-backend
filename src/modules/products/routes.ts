import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { requireSession } from '../../plugins/require-session.js';
import { searchProducts } from './service.js';

const querySchema = z.object({
  q: z.string().optional().default(''),
});

export function registerProductRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/products',
    {
      preValidation: requireSession,
      schema: {
        tags: ['products'],
        summary: 'Busca productos del hogar por nombre',
        querystring: querySchema,
      },
    },
    async (request) => {
      const { q } = querySchema.parse(request.query);
      return {
        products: await searchProducts(request.auth.householdId, q),
      };
    },
  );
}
