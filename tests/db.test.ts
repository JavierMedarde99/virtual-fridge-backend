import { describe, it, expect } from 'vitest';
import { sql } from 'drizzle-orm';
import { db } from '../src/db/client.js';

describe('esquema', () => {
  it('todas las tablas de dominio existen', async () => {
    const expected = [
      'households',
      'household_members',
      'household_invites',
      'products',
      'pantry_items',
      'shopping_list_items',
      'recipes',
      'recipe_ingredients',
      'recipe_steps',
    ];
    const rows = await db.execute<{ table_name: string }>(
      sql`select table_name from information_schema.tables where table_schema = 'public'`,
    );
    const names = rows.rows.map((r) => r.table_name);
    for (const t of expected) expect(names).toContain(t);
  });
});
