import { z } from 'zod';

export const unitSchema = z.enum(['g', 'ml', 'ud'], {
  error: 'La unidad debe ser g, ml o ud',
});

export const locationSchema = z.enum(['fridge', 'freezer', 'pantry'], {
  error: 'La ubicación debe ser fridge, freezer o pantry',
});

export const nameSchema = z
  .string({ error: 'El nombre es obligatorio' })
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(120, 'El nombre es demasiado largo');

export const amountSchema = z
  .number({ error: 'La cantidad debe ser un número' })
  .finite('La cantidad debe ser un número finito')
  .positive('La cantidad debe ser mayor que cero');

export const expiresOnSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD');

export const idParamsSchema = z.object({
  id: z.uuid('El identificador no es válido'),
});
