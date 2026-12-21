import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from './db/client.js';
import * as schema from './db/schema.js';
import { env } from './env.js';
import { createHouseholdForUser } from './modules/households/service.js';

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: 'pg', schema }),
  emailAndPassword: {
    enabled: true,
  },
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  basePath: '/api/auth',
  trustedOrigins: [env.BETTER_AUTH_URL, env.CORS_ORIGIN],
  databaseHooks: {
    user: {
      create: {
        after: async (createdUser: { id: string }) => {
          await createHouseholdForUser(createdUser.id, 'Mi hogar');
        },
      },
    },
  },
});

export type Auth = typeof auth;
