import { z } from 'zod';

export const checklistVehiculoSchema = z.object({
  cristales: z.enum(['sin_danos', 'danados', 'no_aplica']),
  carroceria: z.enum(['sin_danos', 'danada', 'no_aplica']),
  luces: z.enum(['funcionando', 'danadas', 'no_aplica']),
  objetos_visibles: z
    .string()
    .trim()
    .min(1, 'objetos_visibles es obligatorio.'),
  observaciones: z.string().trim().optional(),
});

export type ChecklistVehiculo = z.infer<typeof checklistVehiculoSchema>;

export const iniciarTrasladoBodySchema = z.object({
  checklist: checklistVehiculoSchema,
});

export const registrarIngresoDepositoBodySchema = z.object({
  infraccion_id: z.uuid(),
  corralon_id: z.uuid(),
  estado_vehiculo: checklistVehiculoSchema,
});

export const registrarEgresoDepositoBodySchema = z
  .object({
    motivo_egreso: z.string().trim().min(1).optional(),
  })
  .optional();

export const listarIngresosQuerySchema = z.object({
  activos: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((valor) => {
      if (valor === undefined) {
        return undefined;
      }
      return valor === 'true';
    }),
});
