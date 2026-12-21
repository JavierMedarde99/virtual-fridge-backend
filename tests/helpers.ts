import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';

export interface RegisteredUser {
  cookie: string;
  userId: string;
  email: string;
}

/**
 * Registra un usuario real a través del handler HTTP de Better Auth y
 * devuelve la cookie de sesión lista para usar en `app.inject`.
 */
export async function registerUser(
  app: FastifyInstance,
  email?: string,
  password = 'secreto123',
): Promise<RegisteredUser> {
  const finalEmail = email ?? `user-${randomUUID()}@example.com`;

  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: {
      email: finalEmail,
      password,
      name: 'Usuario de prueba',
    },
  });

  if (res.statusCode >= 400) {
    throw new Error(
      `Registro falló (${res.statusCode}): ${res.body || 'sin cuerpo'}`,
    );
  }

  const setCookie = res.headers['set-cookie'];
  const cookieHeaders = Array.isArray(setCookie)
    ? setCookie
    : setCookie
      ? [setCookie]
      : [];
  const cookie = cookieHeaders
    .map((header) => header.split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ');

  if (!cookie) {
    throw new Error('El registro no devolvió cookie de sesión');
  }

  const body = res.json() as { user?: { id?: string } };
  const userId = body.user?.id;
  if (!userId) {
    throw new Error('El registro no devolvió el id de usuario');
  }

  return { cookie, userId, email: finalEmail };
}
