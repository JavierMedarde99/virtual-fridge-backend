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

  it('acepta el origen del frontend y añade cabeceras CORS a la respuesta real', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      headers: { origin: 'http://localhost:5173' },
      payload: {
        email: 'origen@example.com',
        password: 'secreto123',
        name: 'Origen',
      },
    });
    expect([200, 201]).toContain(res.statusCode);
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(String(res.headers.vary ?? '')).toContain('Origin');
    await app.close();
  });
});
