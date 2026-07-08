import { z } from 'zod';

export const EDAD_CONDUCTOR_MIN = 16;
export const EDAD_CONDUCTOR_MAX = 120;

/** HU001/HU011: edad opcional al sincronizar o recibir infracciones. */
export const edadConductorOpcionalSchema = z.preprocess(
  (valor) => (valor === '' || valor === undefined ? undefined : valor),
  z.coerce
    .number()
    .int('edad_conductor debe ser un entero.')
    .min(
      EDAD_CONDUCTOR_MIN,
      `edad_conductor debe ser al menos ${EDAD_CONDUCTOR_MIN}.`,
    )
    .max(
      EDAD_CONDUCTOR_MAX,
      `edad_conductor no puede exceder ${EDAD_CONDUCTOR_MAX}.`,
    )
    .optional(),
);

/** HU007: permite establecer o limpiar (null) la edad en PATCH admin. */
export const edadConductorModificacionSchema = z.preprocess(
  (valor) => (valor === '' ? undefined : valor),
  z
    .union([
      z.coerce
        .number()
        .int('edad_conductor debe ser un entero.')
        .min(EDAD_CONDUCTOR_MIN)
        .max(EDAD_CONDUCTOR_MAX),
      z.null(),
    ])
    .optional(),
);
