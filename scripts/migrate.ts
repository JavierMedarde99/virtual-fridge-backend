import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db, pool } from '../src/db/client.js';

try {
  await migrate(db, { migrationsFolder: 'drizzle' });
  console.log('Migraciones aplicadas correctamente.');
} catch (error) {
  console.error('Error aplicando migraciones:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
