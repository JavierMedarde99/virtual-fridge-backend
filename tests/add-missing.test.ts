import { describe, it, expect } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

async function createRecipe(
  app: FastifyInstance,
  cookie: string,
  payload: unknown,
): Promise<string> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/recipes',
    headers: { cookie },
    payload,
  });
  expect(res.statusCode).toBe(201);
  return res.json().id;
}

async function addPantry(
  app: FastifyInstance,
  cookie: string,
  payload: unknown,
): Promise<void> {
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/pantry',
    headers: { cookie },
    payload,
  });
  expect(res.statusCode).toBe(201);
}

describe('añadir faltantes a la lista', () => {
  it('añade solo lo que falta con origen receta', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Tortilla',
      baseServings: 1,
      ingredients: [
        { name: 'Huevo', amount: 4, unit: 'ud' },
        { name: 'Harina', amount: 200, unit: 'g' },
      ],
      steps: ['Mezclar'],
    });
    await addPantry(app, cookie, { name: 'Huevo', amount: 4, unit: 'ud' });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().added).toEqual([
      { name: 'Harina', amount: 200, unit: 'g', merged: false },
    ]);

    const shopping = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie },
    });
    expect(shopping.json().pending).toHaveLength(1);
    expect(shopping.json().pending[0]).toMatchObject({
      name: 'Harina',
      source: 'recipe',
      amount: 200,
    });
    await app.close();
  });

  it('la segunda vez suma en vez de duplicar', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Huevos',
      baseServings: 2,
      ingredients: [{ name: 'Huevo', amount: 4, unit: 'ud' }],
      steps: ['Cocer'],
    });

    const first = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie },
      payload: { servings: 3 },
    });
    expect(first.json().added).toEqual([
      { name: 'Huevo', amount: 6, unit: 'ud', merged: false },
    ]);

    const second = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie },
      payload: { servings: 3 },
    });
    expect(second.json().added).toEqual([
      { name: 'Huevo', amount: 12, unit: 'ud', merged: true },
    ]);

    const shopping = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie },
    });
    expect(shopping.json().pending).toHaveLength(1);
    expect(shopping.json().pending[0].amount).toBe(12);
    await app.close();
  });

  it('unidad de otra familia crea una línea separada', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Leche',
      baseServings: 1,
      ingredients: [{ name: 'Leche', amount: 200, unit: 'ml' }],
      steps: ['Servir'],
    });
    await app.inject({
      method: 'POST',
      url: '/api/v1/shopping',
      headers: { cookie },
      payload: { name: 'Leche', amount: 2, unit: 'ud' },
    });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.json().added).toEqual([
      { name: 'Leche', amount: 200, unit: 'ml', merged: false },
    ]);

    const shopping = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie },
    });
    expect(shopping.json().pending).toHaveLength(2);
    await app.close();
  });

  it('con el inventario lleno no añade nada', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Harina',
      baseServings: 1,
      ingredients: [{ name: 'Harina', amount: 200, unit: 'g' }],
      steps: ['Pesar'],
    });
    await addPantry(app, cookie, { name: 'Harina', amount: 500, unit: 'g' });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().added).toEqual([]);

    const shopping = await app.inject({
      method: 'GET',
      url: '/api/v1/shopping',
      headers: { cookie },
    });
    expect(shopping.json().pending).toHaveLength(0);
    await app.close();
  });

  it('receta de otro hogar responde 404', async () => {
    const app = buildApp();
    const ana = await registerUser(app, 'ana@example.com');
    const carla = await registerUser(app, 'carla@example.com');
    const recipeId = await createRecipe(app, ana.cookie, {
      name: 'Privada',
      baseServings: 1,
      ingredients: [{ name: 'Pan', amount: 1, unit: 'ud' }],
      steps: ['Comer'],
    });
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/add-missing-to-list`,
      headers: { cookie: carla.cookie },
      payload: { servings: 1 },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });
});
