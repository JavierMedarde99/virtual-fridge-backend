import { execFileSync } from 'node:child_process';

/**
 * Aplica las migraciones a la base de datos de tests antes de arrancar
 * cualquier worker de Vitest. Se ejecuta una sola vez por suite.
 */
export default function globalSetup(): void {
  const databaseUrl =
    process.env.TEST_DATABASE_URL ??
    'postgresql://postgres:postgres@localhost:5432/nevera_test';

  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: databaseUrl,
    BETTER_AUTH_SECRET:
      process.env.BETTER_AUTH_SECRET ?? 'test-secret-nevera-suite-0123456789',
    BETTER_AUTH_URL:
      process.env.BETTER_AUTH_URL ?? 'http://localhost:3000',
  };

  execFileSync('npx', ['tsx', 'scripts/migrate.ts'], {
    stdio: 'inherit',
    env,
  });
}
