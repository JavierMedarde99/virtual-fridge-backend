import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL es obligatoria')
    .describe('Cadena de conexión a PostgreSQL'),
  PORT: z.coerce
    .number()
    .int('PORT debe ser un entero')
    .positive('PORT debe ser positivo')
    .default(3000),
  BETTER_AUTH_SECRET: z
    .string()
    .min(16, 'BETTER_AUTH_SECRET debe tener al menos 16 caracteres'),
  BETTER_AUTH_URL: z
    .string()
    .url('BETTER_AUTH_URL debe ser una URL válida'),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  CORS_ORIGIN: z
    .string()
    .url('CORS_ORIGIN debe ser una URL válida')
    .default('http://localhost:5173'),
  TEST_DATABASE_URL: z.string().min(1).optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const details = parsed.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('\n');
  throw new Error(`Configuración de entorno inválida:\n${details}`);
}

export const env = parsed.data;

export type Env = typeof env;
