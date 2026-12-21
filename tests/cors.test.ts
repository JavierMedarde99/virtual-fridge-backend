import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/app.js';

describe('CORS', () => {
  it('responde al preflight del frontend local con credenciales', async () => {
    const app = buildApp();
    const res = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/pantry',
      headers: {
        origin: 'http://localhost:5173',
        'access-control-request-method': 'GET',
      },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(
      'http://localhost:5173',
    );
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    await app.close();
  });
});
