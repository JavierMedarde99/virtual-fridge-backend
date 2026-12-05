import { eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  householdMembers,
  households,
  type HouseholdRole,
} from '../../db/schema.js';

export interface Membership {
  householdId: string;
  role: HouseholdRole;
}

export async function createHouseholdForUser(
  userId: string,
  name: string,
): Promise<{ householdId: string }> {
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(households)
      .values({ name })
      .returning({ id: households.id });

    if (!created) {
      throw new Error('No se pudo crear el hogar');
    }

    await tx.insert(householdMembers).values({
      householdId: created.id,
      userId,
      role: 'owner',
    });

    return { householdId: created.id };
  });
}

export async function getMembership(
  userId: string,
): Promise<Membership | null> {
  const [row] = await db
    .select({
      householdId: householdMembers.householdId,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .where(eq(householdMembers.userId, userId))
    .limit(1);

  return row ?? null;
}
