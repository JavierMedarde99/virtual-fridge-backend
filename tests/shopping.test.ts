import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

describe('lista de la compra', () => {
  it('marcar comprado lo mueve al inventario', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const line = await app.inject({
      method: 'POST',
      url: '/api/v1/shopping',
      headers: { cookie },
      payload: { name: 'Arroz', amount: 500, unit: 'g' },
    });
    expect(line.statusCode).toBe(201);
    expect(line.json().source).toBe('manual');

    const check = await app.inject({
      method: 'POST',
      url: `/api/v1/shopping/${line.json().id}/check`,
      headers: { cookie },
    });
    expect(check.statusCode).toBe(200);

    const pantry = await app.inject({
      method: 'GET',
      url: '/api/v1/pantry',
      headers: { cookie },
    });
    expect(pantry.json().pantry[0]).toMatchObject({ name: 'Arroz', amount: 500 });

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie },
    });
    expect(list.json().pending).toHaveLength(0);
    expect(list.json().done).toHaveLength(1);
    await app.close();
  });

  it('comprobar dos veces no duplica en el inventario', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const line = await app.inject({
      method: 'POST',
      url: '/api/v1/shopping',
      headers: { cookie },
      payload: { name: 'Arroz', amount: 500, unit: 'g' },
    });
    const url = `/api/v1/shopping/${line.json().id}/check`;
    await app.inject({ method: 'POST', url, headers: { cookie } });
    const second = await app.inject({ method: 'POST', url, headers: { cookie } });
    expect(second.statusCode).toBe(200);

    const pantry = await app.inject({
      method: 'GET',
      url: '/api/v1/pantry',
      headers: { cookie },
    });
    expect(pantry.json().pantry).toHaveLength(1);
    expect(pantry.json().pantry[0].amount).toBe(500);
    await app.close();
  });

  it('edita cantidad y unidad y borra la línea', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const line = await app.inject({
      method: 'POST',
      url: '/api/v1/shopping',
      headers: { cookie },
      payload: { name: 'Leche', amount: 1, unit: 'ud' },
    });
    const id = line.json().id;

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/shopping/${id}`,
      headers: { cookie },
      payload: { amount: 1500, unit: 'ml' },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json()).toMatchObject({ amount: 1500, unit: 'ml' });

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/shopping/${id}`,
      headers: { cookie },
    });
    expect(remove.statusCode).toBe(204);

    const missing = await app.inject({
      method: 'POST',
      url: `/api/v1/shopping/${id}/check`,
      headers: { cookie },
    });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });

  it('no deja tocar líneas de otro hogar', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const carla = await registerUser(app, 'carla@example.com');
    const line = await app.inject({
      method: 'POST',
      url: '/api/v1/shopping',
      headers: { cookie: ana.cookie },
      payload: { name: 'Pan', amount: 1, unit: 'ud' },
    });
    const id = line.json().id;

    const check = await app.inject({
      method: 'POST',
      url: `/api/v1/shopping/${id}/check`,
      headers: { cookie: carla.cookie },
    });
    expect(check.statusCode).toBe(404);

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/shopping/${id}`,
      headers: { cookie: carla.cookie },
    });
    expect(remove.statusCode).toBe(404);

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie: carla.cookie },
    });
    expect(list.json().pending).toHaveLength(0);
    await app.close();
  });
});
