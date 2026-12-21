import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

const tortilla = {
  name: 'Tortilla',
  baseServings: 2,
  ingredients: [
    { name: 'Huevo', amount: 3, unit: 'ud' },
    { name: 'Patata', amount: 400, unit: 'g' },
  ],
  steps: ['Batir los huevos', 'Freír la patata y mezclar'],
};

describe('recetario', () => {
  it('crea y devuelve una receta completa', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie },
      payload: tortilla,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().ingredients).toHaveLength(2);
    expect(created.json().steps).toEqual([
      'Batir los huevos',
      'Freír la patata y mezclar',
    ]);
    expect(created.json().baseServings).toBe(2);

    const got = await app.inject({
      method: 'GET',
      url: `/api/v1/recipes/${created.json().id}`,
      headers: { cookie },
    });
    expect(got.statusCode).toBe(200);
    expect(got.json()).toEqual(created.json());
    await app.close();
  });

  it('editar reemplaza ingredientes y pasos sin acumular', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie },
      payload: tortilla,
    });
    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/v1/recipes/${created.json().id}`,
      headers: { cookie },
      payload: {
        name: 'Tortilla de cebolla',
        baseServings: 4,
        ingredients: [{ name: 'Cebolla', amount: 1, unit: 'ud' }],
        steps: ['Picar la cebolla', 'Mezclar y cuajar'],
      },
    });
    expect(updated.statusCode).toBe(200);
    expect(updated.json().ingredients).toHaveLength(1);
    expect(updated.json().ingredients[0]).toMatchObject({
      name: 'Cebolla',
      amount: 1,
      unit: 'ud',
    });
    expect(updated.json().steps).toHaveLength(2);

    const got = await app.inject({
      method: 'GET',
      url: `/api/v1/recipes/${created.json().id}`,
      headers: { cookie },
    });
    expect(got.json().ingredients).toHaveLength(1);
    await app.close();
  });

  it('borrar devuelve 204 y luego 404', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie },
      payload: tortilla,
    });
    const id = created.json().id;
    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/recipes/${id}`,
      headers: { cookie },
    });
    expect(remove.statusCode).toBe(204);

    const got = await app.inject({
      method: 'GET',
      url: `/api/v1/recipes/${id}`,
      headers: { cookie },
    });
    expect(got.statusCode).toBe(404);
    await app.close();
  });

  it('valida raciones y unidades', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const badServings = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie },
      payload: { ...tortilla, baseServings: 0 },
    });
    expect(badServings.statusCode).toBe(400);
    expect(badServings.json().error.code).toBe('VALIDATION');

    const badUnit = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie },
      payload: {
        ...tortilla,
        ingredients: [{ name: 'Leche', amount: 1, unit: 'l' }],
      },
    });
    expect(badUnit.statusCode).toBe(400);
    await app.close();
  });

  it('no deja ver ni tocar recetas de otro hogar', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const carla = await registerUser(app, 'carla@example.com');
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/recipes',
      headers: { cookie: ana.cookie },
      payload: tortilla,
    });
    const id = created.json().id;

    const got = await app.inject({
      method: 'GET',
      url: `/api/v1/recipes/${id}`,
      headers: { cookie: carla.cookie },
    });
    expect(got.statusCode).toBe(404);

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/recipes/${id}`,
      headers: { cookie: carla.cookie },
      payload: tortilla,
    });
    expect(patch.statusCode).toBe(404);

    const remove = await app.inject({
      method: 'DELETE',
      url: `/api/v1/recipes/${id}`,
      headers: { cookie: carla.cookie },
    });
    expect(remove.statusCode).toBe(404);
    await app.close();
  });
});
