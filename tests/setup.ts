// Se ejecuta antes de importar la aplicación en cada fichero de test.
// Fija valores de entorno seguros para tests sin depender de un .env local.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  process.env.DATABASE_URL ??
  'postgresql://postgres:postgres@localhost:5432/nevera_test';
process.env.BETTER_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET ?? 'test-secret-nevera-suite';
process.env.BETTER_AUTH_URL =
  process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
process.env.PORT = process.env.PORT ?? '0';
