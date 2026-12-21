import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';

describe('OpenAPI', () => {
  it('publica el OpenAPI con todas las rutas de dominio', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/docs/json' });
    expect(res.statusCode).toBe(200);
    const spec = res.json();
    expect(spec.openapi).toMatch(/^3\.1/);
    expect(Object.keys(spec.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/me',
        '/api/v1/households/invites',
        '/api/v1/households/join',
        '/api/v1/households/members',
        '/api/v1/products',
        '/api/v1/pantry',
        '/api/v1/pantry/{id}',
        '/api/v1/shopping',
        '/api/v1/shopping/{id}',
        '/api/v1/shopping/{id}/check',
        '/api/v1/recipes',
        '/api/v1/recipes/{id}',
        '/api/v1/recipes/{id}/cook-preview',
        '/api/v1/recipes/{id}/add-missing-to-list',
      ]),
    );
    await app.close();
  });

  it('sirve Swagger UI en /docs', async () => {
    const app = buildApp();
    const res = await app.inject({ method: 'GET', url: '/docs' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    await app.close();
  });
});
