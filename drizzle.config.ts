import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const defaultUrl = 'postgresql://postgres:postgres@localhost:5432/nevera';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? defaultUrl,
  },
  strict: true,
  verbose: true,
});
