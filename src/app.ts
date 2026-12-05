import type { IncomingMessage } from 'node:http';
import { toNodeHandler } from 'better-auth/node';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { auth } from './auth.js';
import { ApiError } from './lib/errors.js';
import { registerMeRoutes } from './modules/auth/routes.js';
import { registerHouseholdRoutes } from './modules/households/routes.js';
import { registerPantryRoutes } from './modules/pantry/routes.js';
import { registerProductRoutes } from './modules/products/routes.js';
import { registerRecipeRoutes } from './modules/recipes/routes.js';
import { registerShoppingRoutes } from './modules/shopping/routes.js';

/**
 * Construye una instancia de Fastify sin escuchar en un puerto.
 * Registra Better Auth, el endpoint de salud y el manejador central de errores.
 */
export function buildApp(): FastifyInstance {
  const app = Fastify({ logger: false });

  // Better Auth necesita el cuerpo tal cual, así que se lo cedemos.
  app.all('/api/auth/*', async (request, reply) => {
    reply.hijack();
    const raw = request.raw as IncomingMessage & { body?: unknown };
    raw.body = request.body;
    await toNodeHandler(auth)(request.raw, reply.raw);
  });

  registerMeRoutes(app);
  registerHouseholdRoutes(app);
  registerProductRoutes(app);
  registerPantryRoutes(app);
  registerShoppingRoutes(app);
  registerRecipeRoutes(app);

  app.get('/api/v1/health', async () => ({ status: 'ok' }));

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiError) {
      return reply
        .code(error.statusCode)
        .send({ error: { code: error.code, message: error.message } });
    }

    if (error instanceof ZodError) {
      const message = error.issues
        .map((issue) => issue.message)
        .filter(Boolean)
        .join('; ');
      return reply.code(400).send({
        error: { code: 'VALIDATION', message: message || 'Datos inválidos' },
      });
    }

    request.log.error(error);

    const maybeStatus =
      typeof error === 'object' && error !== null
        ? (error as { statusCode?: unknown }).statusCode
        : undefined;
    const statusCode = typeof maybeStatus === 'number' ? maybeStatus : 500;
    const errorMessage = error instanceof Error ? error.message : '';

    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({
        error: {
          code: 'VALIDATION',
          message: errorMessage || 'Datos inválidos',
        },
      });
    }

    return reply.code(500).send({
      error: { code: 'INTERNAL', message: 'Error interno del servidor' },
    });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({
      error: { code: 'NOT_FOUND', message: 'Recurso no encontrado' },
    });
  });

  return app;
}
