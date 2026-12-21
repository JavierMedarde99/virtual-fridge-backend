import type { IncomingMessage } from 'node:http';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { toNodeHandler } from 'better-auth/node';
import Fastify, { type FastifyInstance } from 'fastify';
import {
  jsonSchemaTransform,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';
import { ZodError } from 'zod';
import { auth } from './auth.js';
import { env } from './env.js';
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

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(cors, {
    origin: env.CORS_ORIGIN,
    credentials: true,
  });

  app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'Nevera API',
        description:
          'API REST de Nevera: inventario, lista de la compra y recetario.',
        version: '1.0.0',
      },
      servers: [{ url: 'http://localhost:3000' }],
    },
    transform: jsonSchemaTransform,
  });

  app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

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

  // Las rutas se registran en un plugin para que carguen después de Swagger y
  // queden documentadas en el OpenAPI.
  app.register(async (instance) => {
    // Better Auth necesita el cuerpo tal cual, así que se lo cedemos.
    instance.all('/api/auth/*', async (request, reply) => {
      reply.hijack();
      reply.raw.setHeader('Access-Control-Allow-Origin', env.CORS_ORIGIN);
      reply.raw.setHeader('Access-Control-Allow-Credentials', 'true');
      reply.raw.setHeader('Vary', 'Origin');
      const raw = request.raw as IncomingMessage & { body?: unknown };
      raw.body = request.body;
      await toNodeHandler(auth)(request.raw, reply.raw);
    });

    registerMeRoutes(instance);
    registerHouseholdRoutes(instance);
    registerProductRoutes(instance);
    registerPantryRoutes(instance);
    registerShoppingRoutes(instance);
    registerRecipeRoutes(instance);

    instance.get(
      '/api/v1/health',
      { schema: { tags: ['health'], summary: 'Comprueba que la API responde' } },
      async () => ({ status: 'ok' }),
    );
  });

  return app;
}
