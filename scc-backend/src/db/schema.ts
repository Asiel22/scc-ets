import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

// ============================================================================
// ENUMS
// ============================================================================
export const roleEnum = pgEnum('role', [
  'transito',
  'medio_ambiente',
  'admin_scc',
  'operador_grua',
  'encargado_deposito',
]);

export const infraccionStatusEnum = pgEnum('infraccion_status', [
  'registrada',
  'esperando_grua',
  'en_traslado',
  'en_deposito',
  'pagada',
  'anulada',
]);

export const gruaStatusEnum = pgEnum('grua_status', [
  'pendiente',
  'asignada',
  'en_camino',
  'completada',
  'retrasada'
]);

export const quejaStatusEnum = pgEnum('queja_status', [
  'recibida',
  'en_revision',
  'resuelta',
]);

export const quejaTipoEnum = pgEnum('queja_tipo', ['infraccion', 'general']);

export const apoyoStatusEnum = pgEnum('apoyo_status', [
  'pendiente',
  'en_camino',
  'completada',
]);

export const lineaCapturaStatusEnum = pgEnum('linea_captura_status', [
  'pendiente',
  'pagada',
  'vencida',
  'cancelada',
]);

export const notificacionCiudadanaTipoEnum = pgEnum(
  'notificacion_ciudadana_tipo',
  ['nueva_infraccion'],
);

// ============================================================================
// TABLAS BASE
// ============================================================================
export const usuarios = pgTable('usuarios', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  placa_empleado: varchar('placa_empleado', { length: 50 }).notNull().unique(),
  password_hash: text('password_hash').notNull(),
  rol: roleEnum('rol').notNull(),
  device_id: varchar('device_id', { length: 255 }),
  // HU002: fuerza el cambio de contraseña en el primer login. notNull + default
  // garantiza que el claim del JWT sea siempre un boolean limpio (nunca null).
  requires_password_change: boolean('requires_password_change')
    .notNull()
    .default(true),
  activo: boolean('activo').notNull().default(true),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const infracciones = pgTable('infracciones', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  placa_vehiculo: varchar('placa_vehiculo', { length: 20 }).notNull(),
  motivo: varchar('motivo', { length: 255 }).notNull(),
  latitud: text('latitud').notNull(),
  longitud: text('longitud').notNull(),
  // Dirección legible resuelta por reverse geocoding (Nominatim) al sincronizar.
  // Nullable: las infracciones previas a esta columna no la tienen y el flujo
  // guarda un fallback si el servicio externo falla.
  direccion_formateada: text('direccion_formateada'),
  // HU010: edad del conductor capturada en campo (nullable para registros previos).
  edad_conductor: integer('edad_conductor'),
  oficial_id: uuid('oficial_id')
    .notNull()
    .references(() => usuarios.id, { onDelete: 'restrict' }),
  estatus: infraccionStatusEnum('estatus').notNull().default('registrada'),
  offline_sync_id: varchar('offline_sync_id', { length: 100 })
    .notNull()
    .unique(),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const evidencias = pgTable('evidencias', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  infraccion_id: uuid('infraccion_id')
    .notNull()
    .references(() => infracciones.id, { onDelete: 'cascade' }),
  url_archivo: text('url_archivo').notNull(),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const auditoriaInfracciones = pgTable('auditoria_infracciones', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  infraccion_id: uuid('infraccion_id')
    .notNull()
    .references(() => infracciones.id, { onDelete: 'cascade' }),
  administrador_id: uuid('administrador_id')
    .notNull()
    .references(() => usuarios.id, { onDelete: 'restrict' }),
  cambios_json: jsonb('cambios_json').notNull(),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ============================================================================
// NUEVAS TABLAS (OPERACIÓN EN CAMPO Y DEPÓSITOS)
// ============================================================================

export const solicitudesGrua = pgTable('solicitudes_grua', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  infraccion_id: uuid('infraccion_id')
    .notNull()
    .references(() => infracciones.id, { onDelete: 'cascade' }),
  operador_id: uuid('operador_id')
    .references(() => usuarios.id, { onDelete: 'set null' }),
  estatus: gruaStatusEnum('estatus').notNull().default('pendiente'),
  prioridad: integer('prioridad').notNull().default(1),
  recordatorio_activo: boolean('recordatorio_activo').notNull().default(false),
  // HU004: ventana del temporizador de seguimiento (nullable hasta activarse).
  recordatorio_inicio_at: timestamp('recordatorio_inicio_at', {
    withTimezone: true,
  }),
  recordatorio_fin_at: timestamp('recordatorio_fin_at', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const corralones = pgTable('corralones', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  nombre: varchar('nombre', { length: 255 }).notNull(),
  latitud: text('latitud'),
  longitud: text('longitud'),
  direccion: text('direccion'),
  zona: varchar('zona', { length: 100 }),
  capacidad_maxima: integer('capacidad_maxima').notNull(),
  ocupacion_actual: integer('ocupacion_actual').notNull().default(0),
  activo: boolean('activo').notNull().default(true),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ingresosDeposito = pgTable('ingresos_deposito', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  folio_ingreso: varchar('folio_ingreso', { length: 100 }).notNull().unique(),
  infraccion_id: uuid('infraccion_id')
    .notNull()
    .references(() => infracciones.id, { onDelete: 'restrict' }),
  corralon_id: uuid('corralon_id')
    .notNull()
    .references(() => corralones.id, { onDelete: 'restrict' }),
  encargado_id: uuid('encargado_id')
    .notNull()
    .references(() => usuarios.id, { onDelete: 'restrict' }),
  estado_vehiculo_json: jsonb('estado_vehiculo_json').notNull(), // Checklist de cristales, luces, etc.
  fecha_salida: timestamp('fecha_salida', { withTimezone: true }),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const quejas = pgTable('quejas', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  tipo: quejaTipoEnum('tipo').notNull(),
  infraccion_id: uuid('infraccion_id').references(() => infracciones.id, {
    onDelete: 'cascade',
  }),
  placa_vehiculo: varchar('placa_vehiculo', { length: 20 }),
  motivo_queja: text('motivo_queja').notNull(),
  respuesta_admin: text('respuesta_admin'),
  estatus: quejaStatusEnum('estatus').notNull().default('recibida'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const solicitudesApoyo = pgTable('solicitudes_apoyo', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  oficial_solicitante_id: uuid('oficial_solicitante_id')
    .notNull()
    .references(() => usuarios.id, { onDelete: 'cascade' }),
  oficial_asignado_id: uuid('oficial_asignado_id')
    .references(() => usuarios.id, { onDelete: 'set null' }),
  latitud: text('latitud').notNull(),
  longitud: text('longitud').notNull(),
  estatus: apoyoStatusEnum('estatus').notNull().default('pendiente'),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const notificacionesCiudadanas = pgTable(
  'notificaciones_ciudadanas',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    placa_vehiculo: varchar('placa_vehiculo', { length: 20 }).notNull(),
    infraccion_id: uuid('infraccion_id')
      .notNull()
      .references(() => infracciones.id, { onDelete: 'cascade' }),
    tipo: notificacionCiudadanaTipoEnum('tipo')
      .notNull()
      .default('nueva_infraccion'),
    mensaje: text('mensaje').notNull(),
    vista: boolean('vista').notNull().default(false),
    created_at: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    vista_at: timestamp('vista_at', { withTimezone: true }),
  },
  (table) => ({
    infraccionTipoUnique: uniqueIndex(
      'notificaciones_ciudadanas_infraccion_tipo_uidx',
    ).on(table.infraccion_id, table.tipo),
    placaIdx: index('notificaciones_ciudadanas_placa_idx').on(
      table.placa_vehiculo,
    ),
    infraccionIdx: index('notificaciones_ciudadanas_infraccion_idx').on(
      table.infraccion_id,
    ),
    vistaIdx: index('notificaciones_ciudadanas_vista_idx').on(table.vista),
  }),
);

export const lineasCaptura = pgTable('lineas_captura', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  infraccion_id: uuid('infraccion_id')
    .notNull()
    .references(() => infracciones.id, { onDelete: 'restrict' }),
  linea_captura: varchar('linea_captura', { length: 30 }).notNull().unique(),
  monto: integer('monto').notNull(),
  estatus: lineaCapturaStatusEnum('estatus').notNull().default('pendiente'),
  fecha_vencimiento: timestamp('fecha_vencimiento', {
    withTimezone: true,
  }).notNull(),
  pagada_at: timestamp('pagada_at', { withTimezone: true }),
  referencia_pago: varchar('referencia_pago', { length: 100 }),
  created_at: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updated_at: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// ============================================================================
// RELACIONES (Drizzle ORM)
// ============================================================================
export const usuariosRelations = relations(usuarios, ({ many }) => ({
  infracciones: many(infracciones),
  auditorias: many(auditoriaInfracciones),
  solicitudesGruaAsignadas: many(solicitudesGrua),
  ingresosRegistrados: many(ingresosDeposito),
  apoyosSolicitados: many(solicitudesApoyo, { relationName: 'solicitante' }),
  apoyosAtendidos: many(solicitudesApoyo, { relationName: 'asignado' }),
}));

export const infraccionesRelations = relations(
  infracciones,
  ({ one, many }) => ({
    oficial: one(usuarios, {
      fields: [infracciones.oficial_id],
      references: [usuarios.id],
    }),
    evidencias: many(evidencias),
    auditorias: many(auditoriaInfracciones),
    solicitudGrua: one(solicitudesGrua, {
      fields: [infracciones.id],
      references: [solicitudesGrua.infraccion_id],
    }),
    ingresoDeposito: one(ingresosDeposito, {
      fields: [infracciones.id],
      references: [ingresosDeposito.infraccion_id],
    }),
    quejas: many(quejas),
    lineasCaptura: many(lineasCaptura),
    notificacionesCiudadanas: many(notificacionesCiudadanas),
  }),
);

export const evidenciasRelations = relations(evidencias, ({ one }) => ({
  infraccion: one(infracciones, {
    fields: [evidencias.infraccion_id],
    references: [infracciones.id],
  }),
}));

export const auditoriaInfraccionesRelations = relations(
  auditoriaInfracciones,
  ({ one }) => ({
    infraccion: one(infracciones, {
      fields: [auditoriaInfracciones.infraccion_id],
      references: [infracciones.id],
    }),
    administrador: one(usuarios, {
      fields: [auditoriaInfracciones.administrador_id],
      references: [usuarios.id],
    }),
  }),
);

export const solicitudesGruaRelations = relations(solicitudesGrua, ({ one }) => ({
  infraccion: one(infracciones, {
    fields: [solicitudesGrua.infraccion_id],
    references: [infracciones.id],
  }),
  operador: one(usuarios, {
    fields: [solicitudesGrua.operador_id],
    references: [usuarios.id],
  }),
}));

export const corralonesRelations = relations(corralones, ({ many }) => ({
  ingresos: many(ingresosDeposito),
}));

export const ingresosDepositoRelations = relations(ingresosDeposito, ({ one }) => ({
  infraccion: one(infracciones, {
    fields: [ingresosDeposito.infraccion_id],
    references: [infracciones.id],
  }),
  corralon: one(corralones, {
    fields: [ingresosDeposito.corralon_id],
    references: [corralones.id],
  }),
  encargado: one(usuarios, {
    fields: [ingresosDeposito.encargado_id],
    references: [usuarios.id],
  }),
}));

export const quejasRelations = relations(quejas, ({ one }) => ({
  infraccion: one(infracciones, {
    fields: [quejas.infraccion_id],
    references: [infracciones.id],
  }),
}));

export const solicitudesApoyoRelations = relations(solicitudesApoyo, ({ one }) => ({
  solicitante: one(usuarios, {
    fields: [solicitudesApoyo.oficial_solicitante_id],
    references: [usuarios.id],
    relationName: 'solicitante'
  }),
  asignado: one(usuarios, {
    fields: [solicitudesApoyo.oficial_asignado_id],
    references: [usuarios.id],
    relationName: 'asignado'
  }),
}));

export const lineasCapturaRelations = relations(lineasCaptura, ({ one }) => ({
  infraccion: one(infracciones, {
    fields: [lineasCaptura.infraccion_id],
    references: [infracciones.id],
  }),
}));

export const notificacionesCiudadanasRelations = relations(
  notificacionesCiudadanas,
  ({ one }) => ({
    infraccion: one(infracciones, {
      fields: [notificacionesCiudadanas.infraccion_id],
      references: [infracciones.id],
    }),
  }),
);

// ============================================================================
// TIPOS EXPORTADOS
// ============================================================================
export type Role = (typeof roleEnum.enumValues)[number];
export type InfraccionStatus = (typeof infraccionStatusEnum.enumValues)[number];
export type GruaStatus = (typeof gruaStatusEnum.enumValues)[number];
export type QuejaStatus = (typeof quejaStatusEnum.enumValues)[number];
export type QuejaTipo = (typeof quejaTipoEnum.enumValues)[number];
export type ApoyoStatus = (typeof apoyoStatusEnum.enumValues)[number];
export type LineaCapturaStatus =
  (typeof lineaCapturaStatusEnum.enumValues)[number];
export type NotificacionCiudadanaTipo =
  (typeof notificacionCiudadanaTipoEnum.enumValues)[number];

export type Usuario = typeof usuarios.$inferSelect;
export type NuevoUsuario = typeof usuarios.$inferInsert;
export type Infraccion = typeof infracciones.$inferSelect;
export type NuevaInfraccion = typeof infracciones.$inferInsert;
export type Evidencia = typeof evidencias.$inferSelect;
export type NuevaEvidencia = typeof evidencias.$inferInsert;
export type AuditoriaInfraccion = typeof auditoriaInfracciones.$inferSelect;
export type NuevaAuditoriaInfraccion = typeof auditoriaInfracciones.$inferInsert;
export type SolicitudGrua = typeof solicitudesGrua.$inferSelect;
export type NuevaSolicitudGrua = typeof solicitudesGrua.$inferInsert;
export type Corralon = typeof corralones.$inferSelect;
export type NuevoCorralon = typeof corralones.$inferInsert;
export type IngresoDeposito = typeof ingresosDeposito.$inferSelect;
export type NuevoIngresoDeposito = typeof ingresosDeposito.$inferInsert;
export type Queja = typeof quejas.$inferSelect;
export type NuevaQueja = typeof quejas.$inferInsert;
export type SolicitudApoyo = typeof solicitudesApoyo.$inferSelect;
export type NuevaSolicitudApoyo = typeof solicitudesApoyo.$inferInsert;
export type LineaCaptura = typeof lineasCaptura.$inferSelect;
export type NuevaLineaCaptura = typeof lineasCaptura.$inferInsert;
export type NotificacionCiudadana =
  typeof notificacionesCiudadanas.$inferSelect;
export type NuevaNotificacionCiudadana =
  typeof notificacionesCiudadanas.$inferInsert;