import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { buildApp } from '../src/app.js';
import { db } from '../src/db/client.js';
import { householdInvites } from '../src/db/schema.js';
import { registerUser } from './helpers.js';

describe('hogares', () => {
  it('invita a otra persona y comparte hogar', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const invite = await app.inject({
      method: 'POST',
      url: '/api/v1/households/invites',
      headers: { cookie: ana.cookie },
      payload: { email: 'luis@example.com' },
    });
    expect(invite.statusCode).toBe(201);
    expect(invite.json().token).toBeTruthy();

    const luis = await registerUser(app, 'luis@example.com');
    const join = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      headers: { cookie: luis.cookie },
      payload: { token: invite.json().token },
    });
    expect(join.statusCode).toBe(200);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie: luis.cookie },
    });
    expect(me.json().role).toBe('member');

    const members = await app.inject({
      method: 'GET',
      url: '/api/v1/households/members',
      headers: { cookie: ana.cookie },
    });
    expect(members.json().members.map((m: { email: string }) => m.email).sort()).toEqual([
      'ana@example.com',
      'luis@example.com',
    ]);
    await app.close();
  });

  it('un token ya usado responde 400', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const invite = await app.inject({
      method: 'POST',
      url: '/api/v1/households/invites',
      headers: { cookie: ana.cookie },
      payload: { email: 'luis@example.com' },
    });
    const luis = await registerUser(app, 'luis@example.com');
    await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      headers: { cookie: luis.cookie },
      payload: { token: invite.json().token },
    });
    const again = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      headers: { cookie: luis.cookie },
      payload: { token: invite.json().token },
    });
    expect(again.statusCode).toBe(400);
    expect(again.json().error.code).toBe('VALIDATION');
    await app.close();
  });

  it('un token caducado responde 400', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const invite = await app.inject({
      method: 'POST',
      url: '/api/v1/households/invites',
      headers: { cookie: ana.cookie },
      payload: { email: 'luis@example.com' },
    });
    await db
      .update(householdInvites)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(householdInvites.token, invite.json().token));

    const luis = await registerUser(app, 'luis@example.com');
    const join = await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      headers: { cookie: luis.cookie },
      payload: { token: invite.json().token },
    });
    expect(join.statusCode).toBe(400);
    await app.close();
  });

  it('solo el owner invita', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const invite = await app.inject({
      method: 'POST',
      url: '/api/v1/households/invites',
      headers: { cookie: ana.cookie },
      payload: { email: 'luis@example.com' },
    });
    const luis = await registerUser(app, 'luis@example.com');
    await app.inject({
      method: 'POST',
      url: '/api/v1/households/join',
      headers: { cookie: luis.cookie },
      payload: { token: invite.json().token },
    });

    const forbidden = await app.inject({
      method: 'POST',
      url: '/api/v1/households/invites',
      headers: { cookie: luis.cookie },
      payload: { email: 'carla@example.com' },
    });
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.json().error.code).toBe('FORBIDDEN');
    await app.close();
  });

  it('aísla los hogares de cada usuario', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const carla = await registerUser(app, 'carla@example.com');

    const anaMembers = await app.inject({
      method: 'GET',
      url: '/api/v1/households/members',
      headers: { cookie: ana.cookie },
    });
    const carlaMembers = await app.inject({
      method: 'GET',
      url: '/api/v1/households/members',
      headers: { cookie: carla.cookie },
    });

    expect(anaMembers.json().members.map((m: { email: string }) => m.email)).toEqual([
      'ana@example.com',
    ]);
    expect(carlaMembers.json().members.map((m: { email: string }) => m.email)).toEqual([
      'carla@example.com',
    ]);
    await app.close();
  });
});
