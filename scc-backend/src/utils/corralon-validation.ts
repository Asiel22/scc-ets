import { z } from 'zod';

export const CAPACIDAD_MAXIMA_CORRALON = 10_000;

function normalizarCoordenadaEntrada(valor: unknown): unknown {
  if (valor === undefined) {
    return undefined;
  }
  if (valor === null) {
    return null;
  }
  if (typeof valor === 'string' && valor.trim().length === 0) {
    return null;
  }
  return valor;
}

export const latitudCorralonValueSchema = z.preprocess(
  normalizarCoordenadaEntrada,
  z.union([
    z.null(),
    z.coerce
      .number()
      .refine((valor) => Number.isFinite(valor) && valor >= -90 && valor <= 90, {
        message: 'La latitud debe estar entre -90 y 90.',
      }),
  ]),
);

export const longitudCorralonValueSchema = z.preprocess(
  normalizarCoordenadaEntrada,
  z.union([
    z.null(),
    z.coerce
      .number()
      .refine(
        (valor) => Number.isFinite(valor) && valor >= -180 && valor <= 180,
        {
          message: 'La longitud debe estar entre -180 y 180.',
        },
      ),
  ]),
);

export const capacidadMaximaCorralonSchema = z.coerce
  .number()
  .int()
  .min(1, 'La capacidad máxima debe estar entre 1 y 10000.')
  .max(
    CAPACIDAD_MAXIMA_CORRALON,
    'La capacidad máxima debe estar entre 1 y 10000.',
  );

export const nombreCorralonSchema = z
  .string()
  .trim()
  .min(3, 'El nombre debe tener entre 3 y 120 caracteres.')
  .max(120, 'El nombre debe tener entre 3 y 120 caracteres.');

export const direccionCorralonSchema = z
  .string()
  .trim()
  .max(500, 'La dirección no puede exceder 500 caracteres.');

export const zonaCorralonSchema = z
  .string()
  .trim()
  .max(80, 'La zona no puede exceder 80 caracteres.');

export const crearCorralonBodySchema = z.object({
  nombre: nombreCorralonSchema,
  capacidad_maxima: capacidadMaximaCorralonSchema,
  latitud: latitudCorralonValueSchema.optional().default(null),
  longitud: longitudCorralonValueSchema.optional().default(null),
  direccion: z
    .union([direccionCorralonSchema, z.literal(''), z.null()])
    .optional()
    .transform((valor) => {
      if (valor === undefined || valor === null || valor === '') {
        return null;
      }
      return valor;
    }),
  zona: z
    .union([zonaCorralonSchema, z.literal(''), z.null()])
    .optional()
    .transform((valor) => {
      if (valor === undefined || valor === null || valor === '') {
        return null;
      }
      return valor;
    }),
  activo: z.boolean().optional().default(true),
});

export const actualizarCorralonBodySchema = z
  .object({
    nombre: nombreCorralonSchema.optional(),
    capacidad_maxima: capacidadMaximaCorralonSchema.optional(),
    latitud: latitudCorralonValueSchema.optional(),
    longitud: longitudCorralonValueSchema.optional(),
    direccion: z
      .union([direccionCorralonSchema, z.literal(''), z.null()])
      .optional()
      .transform((valor) => {
        if (valor === undefined) {
          return undefined;
        }
        if (valor === null || valor === '') {
          return null;
        }
        return valor;
      }),
    zona: z
      .union([zonaCorralonSchema, z.literal(''), z.null()])
      .optional()
      .transform((valor) => {
        if (valor === undefined) {
          return undefined;
        }
        if (valor === null || valor === '') {
          return null;
        }
        return valor;
      }),
    activo: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.nombre !== undefined ||
      data.capacidad_maxima !== undefined ||
      data.latitud !== undefined ||
      data.longitud !== undefined ||
      data.direccion !== undefined ||
      data.zona !== undefined ||
      data.activo !== undefined,
    {
      message: 'Debe enviar al menos un campo para actualizar.',
      path: ['body'],
    },
  );

export type CrearCorralonInput = z.infer<typeof crearCorralonBodySchema>;
export type ActualizarCorralonInput = z.infer<typeof actualizarCorralonBodySchema>;

export function buildCorralonValidationDetails(
  error: z.ZodError,
): Record<string, string[]> {
  const { fieldErrors } = error.flatten();
  const details: Record<string, string[]> = {};

  for (const [campo, mensajes] of Object.entries(fieldErrors)) {
    if (Array.isArray(mensajes) && mensajes.length > 0) {
      details[campo] = mensajes;
    }
  }

  return details;
}

export function serializarCoordenadaCorralon(
  valor: number | null | undefined,
): string | null {
  if (valor === undefined || valor === null) {
    return null;
  }
  return String(valor);
}

export function corralonTieneCoordenadasValidas(
  latitud: string | null,
  longitud: string | null,
): boolean {
  if (latitud === null || longitud === null) {
    return false;
  }

  const lat = Number(latitud);
  const lng = Number(longitud);

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
