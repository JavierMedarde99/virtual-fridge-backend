import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

describe('inventario', () => {
  it('añade a nevera y lista agrupado', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const post = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: {
        name: 'Leche',
        amount: 1000,
        unit: 'ml',
        location: 'fridge',
        expiresOn: '2026-12-20',
      },
    });
    expect(post.statusCode).toBe(201);
    expect(post.json()).toMatchObject({
      name: 'Leche',
      amount: 1000,
      unit: 'ml',
      location: 'fridge',
      expiresOn: '2026-12-20',
    });

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/pantry',
      headers: { cookie },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().fridge).toHaveLength(1);
    expect(list.json().freezer).toHaveLength(0);
    expect(list.json().pantry).toHaveLength(0);
    await app.close();
  });

  it('reutiliza producto con nombre repetido sin distinguir tildes ni mayúsculas', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'Plátano', amount: 3, unit: 'ud' },
    });
    const second = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'PLATANO', amount: 5, unit: 'ud' },
    });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(201);
    expect(first.json().productId).toBe(second.json().productId);

    const search = await app.inject({
      method: 'GET',
      url: '/api/v1/products?q=platano',
      headers: { cookie },
    });
    expect(search.statusCode).toBe(200);
    expect(search.json().products).toHaveLength(1);
    await app.close();
  });

  it('valida unidad y ubicación', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const badUnit = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'Harina', amount: 1, unit: 'kg' },
    });
    expect(badUnit.statusCode).toBe(400);
    expect(badUnit.json().error.code).toBe('VALIDATION');

    const badLocation = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'Harina', amount: 1, unit: 'g', location: 'garage' },
    });
    expect(badLocation.statusCode).toBe(400);

    const badAmount = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'Harina', amount: 0, unit: 'g' },
    });
    expect(badAmount.statusCode).toBe(400);
    await app.close();
  });

  it('no deja tocar inventario de otro hogar', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const carla = await registerUser(app, 'carla@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie: ana.cookie },
      payload: { name: 'Arroz', amount: 500, unit: 'g' },
    });
    const foreignId = created.json().id;

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/pantry/${foreignId}`,
      headers: { cookie: carla.cookie },
      payload: { amount: 1 },
    });
    expect(patch.statusCode).toBe(404);

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/pantry/${foreignId}`,
      headers: { cookie: carla.cookie },
    });
    expect(remove.statusCode).toBe(404);

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/pantry',
      headers: { cookie: carla.cookie },
    });
    expect(list.json().fridge).toHaveLength(0);
    expect(list.json().freezer).toHaveLength(0);
    expect(list.json().pantry).toHaveLength(0);
    await app.close();
  });

  it('actualiza y borra un item propio', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/pantry',
      headers: { cookie },
      payload: { name: 'Huevo', amount: 6, unit: 'ud', location: 'fridge' },
    });
    const id = created.json().id;

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/pantry/${id}`,
      headers: { cookie },
      payload: { amount: 12, location: 'pantry', expiresOn: '2027-01-10' },
    });
    expect(patch.statusCode).toBe(200);
    expect(patch.json()).toMatchObject({ amount: 12, location: 'pantry' });

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/pantry/${id}`,
      headers: { cookie },
    });
    expect(remove.statusCode).toBe(204);

    const missing = await app.inject({
      method: 'PATCH',
      url: `/api/v1/pantry/${id}`,
      headers: { cookie },
      payload: { amount: 1 },
    });
    expect(missing.statusCode).toBe(404);
    await app.close();
  });
});
