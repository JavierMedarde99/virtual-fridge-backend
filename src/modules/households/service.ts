import { randomUUID } from 'node:crypto';
import { and, count, eq, ne } from 'drizzle-orm';
import { db } from '../../db/client.js';
import {
  householdInvites,
  householdMembers,
  households,
  user,
  type HouseholdRole,
} from '../../db/schema.js';
import { ApiError } from '../../lib/errors.js';

export interface Membership {
  householdId: string;
  role: HouseholdRole;
}

export interface Invite {
  token: string;
  expiresAt: string;
}

export interface Member {
  userId: string;
  email: string;
  role: HouseholdRole;
}

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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

export async function createInvite(
  householdId: string,
  email: string,
): Promise<Invite> {
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS);

  const [created] = await db
    .insert(householdInvites)
    .values({ householdId, email, token, expiresAt })
    .returning({ token: householdInvites.token, expiresAt: householdInvites.expiresAt });

  if (!created) {
    throw new Error('No se pudo crear la invitación');
  }

  return { token: created.token, expiresAt: created.expiresAt.toISOString() };
}

export async function joinHousehold(
  token: string,
  userId: string,
): Promise<{ householdId: string }> {
  return db.transaction(async (tx) => {
    const [invite] = await tx
      .select()
      .from(householdInvites)
      .where(eq(householdInvites.token, token))
      .limit(1)
      .for('update');

    if (!invite) {
      throw ApiError.validation('La invitación no es válida');
    }
    if (invite.usedAt) {
      throw ApiError.validation('La invitación ya se ha utilizado');
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      throw ApiError.validation('La invitación ha caducado');
    }

    const [alreadyMember] = await tx
      .select({ householdId: householdMembers.householdId })
      .from(householdMembers)
      .where(
        and(
          eq(householdMembers.userId, userId),
          eq(householdMembers.householdId, invite.householdId),
        ),
      )
      .limit(1);

    if (!alreadyMember) {
      const previous = await tx
        .select({ householdId: householdMembers.householdId })
        .from(householdMembers)
        .where(
          and(
            eq(householdMembers.userId, userId),
            ne(householdMembers.householdId, invite.householdId),
          ),
        );

      await tx
        .delete(householdMembers)
        .where(
          and(
            eq(householdMembers.userId, userId),
            ne(householdMembers.householdId, invite.householdId),
          ),
        );

      // Retira hogares que se quedan sin miembros tras el cambio.
      for (const old of previous) {
        const [remaining] = await tx
          .select({ total: count() })
          .from(householdMembers)
          .where(eq(householdMembers.householdId, old.householdId));
        if (Number(remaining?.total ?? 0) === 0) {
          await tx
            .delete(households)
            .where(eq(households.id, old.householdId));
        }
      }

      await tx.insert(householdMembers).values({
        householdId: invite.householdId,
        userId,
        role: 'member',
      });
    }

    await tx
      .update(householdInvites)
      .set({ usedAt: new Date() })
      .where(eq(householdInvites.id, invite.id));

    return { householdId: invite.householdId };
  });
}

export async function listMembers(householdId: string): Promise<Member[]> {
  return db
    .select({
      userId: user.id,
      email: user.email,
      role: householdMembers.role,
    })
    .from(householdMembers)
    .innerJoin(user, eq(user.id, householdMembers.userId))
    .where(eq(householdMembers.householdId, householdId));
}
