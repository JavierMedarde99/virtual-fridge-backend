import { buildApp } from '../src/app.js';
import { pool } from '../src/db/client.js';

const DEMO_EMAIL = 'demo@nevera.local';
const DEMO_PASSWORD = 'secreto123';
const DEMO_NAME = 'Usuario de demostración';

function cookieFrom(headers: Record<string, unknown>): string {
  const setCookie = headers['set-cookie'];
  const cookieHeaders = Array.isArray(setCookie)
    ? setCookie
    : setCookie
      ? [String(setCookie)]
      : [];
  return cookieHeaders
    .map((header) => header.split(';')[0] ?? '')
    .filter(Boolean)
    .join('; ');
}

function dateInDays(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function authenticate(
  app: ReturnType<typeof buildApp>,
): Promise<string> {
  const signUp = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-up/email',
    payload: { email: DEMO_EMAIL, password: DEMO_PASSWORD, name: DEMO_NAME },
  });

  if (signUp.statusCode < 400) {
    return cookieFrom(signUp.headers);
  }

  const signIn = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    payload: { email: DEMO_EMAIL, password: DEMO_PASSWORD },
  });

  if (signIn.statusCode >= 400) {
    throw new Error(
      `No se pudo autenticar el usuario de demo (${signIn.statusCode}): ${signIn.body}`,
    );
  }

  return cookieFrom(signIn.headers);
}

const pantrySeed = [
  { name: 'Leche', amount: 1000, unit: 'ml', location: 'fridge', expiresOn: dateInDays(5) },
  { name: 'Huevos', amount: 12, unit: 'ud', location: 'fridge', expiresOn: dateInDays(12) },
  { name: 'Yogur', amount: 4, unit: 'ud', location: 'fridge', expiresOn: dateInDays(8) },
  { name: 'Mantequilla', amount: 250, unit: 'g', location: 'fridge', expiresOn: dateInDays(20) },
  { name: 'Guisantes', amount: 500, unit: 'g', location: 'freezer' },
  { name: 'Merluza', amount: 600, unit: 'g', location: 'freezer', expiresOn: dateInDays(60) },
  { name: 'Helado', amount: 500, unit: 'ml', location: 'freezer', expiresOn: dateInDays(120) },
  { name: 'Harina', amount: 1000, unit: 'g', location: 'pantry', expiresOn: dateInDays(180) },
  { name: 'Arroz', amount: 1000, unit: 'g', location: 'pantry', expiresOn: dateInDays(365) },
  { name: 'Tomate frito', amount: 400, unit: 'g', location: 'pantry', expiresOn: dateInDays(300) },
] as const;

const recipeSeed = [
  {
    name: 'Tortilla de patatas',
    baseServings: 2,
    ingredients: [
      { name: 'Huevo', amount: 4, unit: 'ud' },
      { name: 'Patata', amount: 500, unit: 'g' },
      { name: 'Cebolla', amount: 150, unit: 'g' },
      { name: 'Aceite de oliva', amount: 100, unit: 'ml' },
    ],
    steps: [
      'Pelar y cortar la patata y la cebolla en juliana.',
      'Pochar en aceite a fuego medio hasta que estén tiernas.',
      'Batir los huevos, mezclar con la verdura escurrida y cuajar en la sartén.',
    ],
  },
  {
    name: 'Pasta con tomate',
    baseServings: 2,
    ingredients: [
      { name: 'Pasta', amount: 200, unit: 'g' },
      { name: 'Tomate frito', amount: 400, unit: 'g' },
      { name: 'Queso rallado', amount: 50, unit: 'g' },
    ],
    steps: [
      'Cocer la pasta según las instrucciones del paquete.',
      'Calentar el tomate frito y mezclar con la pasta.',
      'Servir con queso rallado por encima.',
    ],
  },
  {
    name: 'Ensalada mixta',
    baseServings: 2,
    ingredients: [
      { name: 'Lechuga', amount: 1, unit: 'ud' },
      { name: 'Tomate', amount: 2, unit: 'ud' },
      { name: 'Atún', amount: 2, unit: 'ud' },
      { name: 'Aceite de oliva', amount: 30, unit: 'ml' },
    ],
    steps: [
      'Lavar y trocear la lechuga y el tomate.',
      'Escurrir el atún y añadirlo al bol.',
      'Aliñar con aceite de oliva y servir.',
    ],
  },
] as const;

const app = buildApp();

try {
  const cookie = await authenticate(app);

  const pantry = await app.inject({
    method: 'GET',
    url: '/api/v1/pantry',
    headers: { cookie },
  });
  const recipes = await app.inject({
    method: 'GET',
    url: '/api/v1/recipes',
    headers: { cookie },
  });

  if (pantry.statusCode !== 200 || recipes.statusCode !== 200) {
    throw new Error(
      `No se pudo consultar el hogar de demo: pantry=${pantry.statusCode}, recipes=${recipes.statusCode}`,
    );
  }

  const pantryBody = pantry.json() as {
    fridge: unknown[];
    freezer: unknown[];
    pantry: unknown[];
  };
  const recipesBody = recipes.json() as { recipes: unknown[] };
  const alreadySeeded =
    pantryBody.fridge.length +
      pantryBody.freezer.length +
      pantryBody.pantry.length >
      0 || recipesBody.recipes.length > 0;

  if (alreadySeeded) {
    console.log(
      `El hogar de demo (${DEMO_EMAIL} / ${DEMO_PASSWORD}) ya tiene datos; no se vuelve a sembrar.`,
    );
  } else {
    for (const item of pantrySeed) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/pantry',
        headers: { cookie },
        payload: item,
      });
      if (res.statusCode >= 400) {
        throw new Error(
          `No se pudo añadir ${item.name} (${res.statusCode}): ${res.body}`,
        );
      }
    }

    for (const recipe of recipeSeed) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/recipes',
        headers: { cookie },
        payload: recipe,
      });
      if (res.statusCode >= 400) {
        throw new Error(
          `No se pudo crear la receta ${recipe.name} (${res.statusCode}): ${res.body}`,
        );
      }
    }

    console.log(
      `Seed completado: usuario ${DEMO_EMAIL} / ${DEMO_PASSWORD}, ${pantrySeed.length} productos y ${recipeSeed.length} recetas.`,
    );
  }
} catch (error) {
  console.error('Error ejecutando el seed:', error);
  process.exitCode = 1;
} finally {
  await app.close();
  await pool.end();
}
