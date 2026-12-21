import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { db } from '../../db/client.js';
import { householdMembers, households, user } from '../../db/schema.js';
import { requireSession } from '../../plugins/require-session.js';

export function registerMeRoutes(app: FastifyInstance): void {
  app.get(
    '/api/v1/me',
    {
      preValidation: requireSession,
      schema: {
        tags: ['auth'],
        summary: 'Devuelve el usuario, el hogar y el rol actuales',
      },
    },
    async (request, reply) => {
      const { userId } = request.auth;

      const [row] = await db
        .select({
          userId: user.id,
          email: user.email,
          name: user.name,
          householdId: households.id,
          householdName: households.name,
          role: householdMembers.role,
        })
        .from(user)
        .innerJoin(householdMembers, eq(householdMembers.userId, user.id))
        .innerJoin(
          households,
          eq(households.id, householdMembers.householdId),
        )
        .where(eq(user.id, userId))
        .limit(1);

      if (!row) {
        return reply.code(404).send({
          error: {
            code: 'NOT_FOUND',
            message: 'Usuario no encontrado',
          },
        });
      }

      return {
        user: { id: row.userId, email: row.email, name: row.name },
        household: { id: row.householdId, name: row.householdName },
        role: row.role,
      };
    },
  );
}
