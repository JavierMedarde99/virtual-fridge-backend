import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { auth } from '../auth.js';
import type { HouseholdRole } from '../db/schema.js';
import { getMembership } from '../modules/households/service.js';

export interface AuthContext {
  userId: string;
  householdId: string;
  role: HouseholdRole;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext;
  }
}

/**
 * Hook de autenticación para todas las rutas de datos. Resuelve la sesión de
 * Better Auth y la membresía al hogar; responde 401/403 si faltan.
 */
export async function requireSession(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(request.headers),
  });

  if (!session) {
    await reply.code(401).send({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Debes iniciar sesión para acceder a este recurso',
      },
    });
    return;
  }

  const membership = await getMembership(session.user.id);

  if (!membership) {
    await reply.code(403).send({
      error: {
        code: 'FORBIDDEN',
        message: 'No perteneces a ningún hogar',
      },
    });
    return;
  }

  request.auth = {
    userId: session.user.id,
    householdId: membership.householdId,
    role: membership.role,
  };
}
