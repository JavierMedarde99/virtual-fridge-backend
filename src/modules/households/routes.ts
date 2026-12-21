import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { ApiError } from '../../lib/errors.js';
import { requireSession } from '../../plugins/require-session.js';
import { createInvite, joinHousehold, listMembers } from './service.js';

const inviteSchema = z.object({
  email: z.email('El email no es válido'),
});

const joinSchema = z.object({
  token: z.string().min(1, 'El token es obligatorio'),
});

export function registerHouseholdRoutes(app: FastifyInstance): void {
  app.post(
    '/api/v1/households/invites',
    {
      preValidation: requireSession,
      schema: {
        tags: ['households'],
        summary: 'Genera una invitación para unirse al hogar',
        body: inviteSchema,
      },
    },
    async (request, reply) => {
      if (request.auth.role !== 'owner') {
        throw ApiError.forbidden(
          'Solo el propietario del hogar puede invitar',
        );
      }
      const { email } = inviteSchema.parse(request.body);
      const invite = await createInvite(request.auth.householdId, email);
      return reply.code(201).send(invite);
    },
  );

  app.post(
    '/api/v1/households/join',
    {
      preValidation: requireSession,
      schema: {
        tags: ['households'],
        summary: 'Se une a un hogar con un token de invitación',
        body: joinSchema,
      },
    },
    async (request) => {
      const { token } = joinSchema.parse(request.body);
      return joinHousehold(token, request.auth.userId);
    },
  );

  app.get(
    '/api/v1/households/members',
    {
      preValidation: requireSession,
      schema: {
        tags: ['households'],
        summary: 'Lista los miembros del hogar',
      },
    },
    async (request) => {
      return { members: await listMembers(request.auth.householdId) };
    },
  );
}
