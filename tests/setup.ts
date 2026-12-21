import { afterAll, beforeEach } from 'vitest';
import { sql } from 'drizzle-orm';

// Se ejecuta antes de importar la aplicación en cada fichero de test.
// Fija valores de entorno seguros para tests sin depender de un .env local.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/nevera_test';
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ?? 'test-secret-nevera-suite-0123456789';
process.env.BETTER_AUTH_URL =
  process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
process.env.PORT = process.env.PORT ?? '3000';
process.env.CORS_ORIGIN =
  process.env.CORS_ORIGIN ?? 'http://localhost:5173';

let dbModule: typeof import('../src/db/client.js') | undefined;

async function getDb() {
  if (!dbModule) {
    dbModule = await import('../src/db/client.js');
  }
  return dbModule;
}

/**
 * Limpia todas las tablas de aplicación entre tests. Los tests comparten
 * una única base de datos, así que cada caso arranca desde un estado vacío.
 */
beforeEach(async () => {
  const { db } = await getDb();
  const tables = await db.execute<{ tablename: string }>(sql`
    select tablename from pg_tables
    where schemaname = 'public' and tablename not like '__drizzle%'
  `);
  const names = tables.rows.map((row) => `"${row.tablename}"`).join(', ');
  if (names.length > 0) {
    await db.execute(
      sql.raw(`TRUNCATE TABLE ${names} RESTART IDENTITY CASCADE`),
    );
  }
});

afterAll(async () => {
  if (dbModule) {
    await dbModule.pool.end();
  }
});
