import { describe, it, expect } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { registerUser } from './helpers.js';

function dateOffset(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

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

describe('cocinar receta', () => {
  it('calcula faltantes escalando por raciones', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Tortilla',
      baseServings: 2,
      ingredients: [
        { name: 'Huevo', amount: 4, unit: 'ud' },
        { name: 'Harina', amount: 200, unit: 'g' },
        { name: 'Leche', amount: 200, unit: 'ml' },
      ],
      steps: ['Mezclar todo'],
    });

    await addPantry(app, cookie, { name: 'Huevo', amount: 2, unit: 'ud' });
    await addPantry(app, cookie, {
      name: 'Harina',
      amount: 1000,
      unit: 'g',
      expiresOn: dateOffset(-1),
    });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/cook-preview`,
      headers: { cookie },
      payload: { servings: 4 },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      servings: 4,
      ingredients: [
        {
          name: 'Huevo',
          required: { amount: 8, unit: 'ud' },
          have: { amount: 2, unit: 'ud' },
          missing: { amount: 6, unit: 'ud' },
        },
        {
          name: 'Harina',
          required: { amount: 400, unit: 'g' },
          have: null,
          missing: { amount: 400, unit: 'g' },
        },
        {
          name: 'Leche',
          required: { amount: 400, unit: 'ml' },
          have: null,
          missing: { amount: 400, unit: 'ml' },
        },
      ],
    });
    await app.close();
  });

  it('no marca faltante si hay suficiente', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Harina simple',
      baseServings: 1,
      ingredients: [{ name: 'Harina', amount: 400, unit: 'g' }],
      steps: ['Pesar'],
    });
    await addPantry(app, cookie, { name: 'Harina', amount: 500, unit: 'g' });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/cook-preview`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.json().ingredients[0]).toEqual({
      name: 'Harina',
      required: { amount: 400, unit: 'g' },
      have: { amount: 500, unit: 'g' },
      missing: null,
    });
    await app.close();
  });

  it('unidad incompatible cuenta como faltante completo', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Leche rara',
      baseServings: 1,
      ingredients: [{ name: 'Leche', amount: 1, unit: 'ml' }],
      steps: ['Servir'],
    });
    await addPantry(app, cookie, { name: 'Leche', amount: 2, unit: 'ud' });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/cook-preview`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.json().ingredients[0]).toEqual({
      name: 'Leche',
      required: { amount: 1, unit: 'ml' },
      have: null,
      missing: { amount: 1, unit: 'ml' },
    });
    await app.close();
  });

  it('redondea a 2 decimales', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Pizca',
      baseServings: 3,
      ingredients: [{ name: 'Sal', amount: 1, unit: 'g' }],
      steps: ['Añadir'],
    });

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/recipes/${recipeId}/cook-preview`,
      headers: { cookie },
      payload: { servings: 1 },
    });
    expect(res.json().ingredients[0].required).toEqual({
      amount: 0.33,
      unit: 'g',
    });
    expect(res.json().ingredients[0].missing).toEqual({
      amount: 0.33,
      unit: 'g',
    });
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
      url: `/api/v1/recipes/${recipeId}/cook-preview`,
      headers: { cookie: carla.cookie },
      payload: { servings: 1 },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('servings inválido responde 400', async () => {
    const app = buildApp();
    const { cookie } = await registerUser(app, 'ana@example.com');
    const recipeId = await createRecipe(app, cookie, {
      name: 'Raciones',
      baseServings: 1,
      ingredients: [{ name: 'Pan', amount: 1, unit: 'ud' }],
      steps: ['Comer'],
    });

    for (const servings of [0, 1.5]) {
      const res = await app.inject({
        method: 'POST',
        url: `/api/v1/recipes/${recipeId}/cook-preview`,
        headers: { cookie },
        payload: { servings },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('VALIDATION');
    }
    await app.close();
  });
});
