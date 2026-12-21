import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

describe('auth', () => {
  it('registra y devuelve /me con hogar de propietario', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: { cookie },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      user: { email: 'ana@example.com' },
      role: 'owner',
    });
    expect(res.json().household.id).toBeTruthy();
    await app.close();
  });

  it('rechaza /me sin sesión', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/v1/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
    await app.close();
  });

  it('responde 401 sin sesión antes de validar el cuerpo', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      payload: { name: '', amount: -1, unit: 'kg' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().error.code).toBe('UNAUTHORIZED');
    await app.close();
  });
});
