import { Router } from 'express';
import {
  iniciarTrasladoConChecklistController,
  listarCorralonesController,
  listarGruaActivosController,
  listarIngresosDepositoController,
  listarPendientesGruaController,
  listarPendientesIngresoDepositoController,
  registrarEgresoDepositoController,
  registrarIngresoDepositoController,
} from '../controllers/operaciones.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { requireRoles } from '../middlewares/roles.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/operaciones/grua/pendientes:
 *   get:
 *     tags: [Operaciones]
 *     summary: Lista solicitudes de grúa pendientes (HU012)
 *     description: >-
 *       Devuelve infracciones en esperando_grua con solicitud activa.
 *       Roles: operador_grua, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Listado de pendientes de traslado.
 */
router.get(
  '/grua/pendientes',
  authMiddleware,
  requireRoles(['operador_grua', 'admin_scc']),
  listarPendientesGruaController,
);

/**
 * @openapi
 * /api/operaciones/grua/activos:
 *   get:
 *     tags: [Operaciones]
 *     summary: Lista traslados activos de grúa (HU012)
 *     description: >-
 *       Devuelve infracciones en estatus `en_traslado` con solicitud en
 *       `en_camino` o `completada`. El operador de grúa solo ve sus traslados
 *       asignados; admin_scc ve todos. Ordenado por `updated_at` DESC.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Listado de traslados activos (puede ser vacío).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       solicitud_id: { type: string, format: uuid }
 *                       infraccion_id: { type: string, format: uuid }
 *                       folio_corto: { type: string, example: E6EBDC2E }
 *                       placa_vehiculo: { type: string, example: AAA1212 }
 *                       motivo: { type: string, example: Parquímetro vencido }
 *                       edad_conductor: { type: integer, nullable: true, example: 22 }
 *                       latitud: { type: string, example: '19.33' }
 *                       longitud: { type: string, example: '-99.02' }
 *                       direccion_formateada: { type: string, nullable: true }
 *                       estatus_infraccion: { type: string, example: en_traslado }
 *                       estatus_solicitud: { type: string, example: en_camino }
 *                       prioridad: { type: integer, example: 1 }
 *                       operador_placa: { type: string, nullable: true, example: GRUA-001 }
 *                       created_at: { type: string, format: date-time }
 *                       updated_at: { type: string, format: date-time }
 */
router.get(
  '/grua/activos',
  authMiddleware,
  requireRoles(['operador_grua', 'admin_scc']),
  listarGruaActivosController,
);

/**
 * @openapi
 * /api/operaciones/grua/{infraccion_id}/iniciar-traslado:
 *   post:
 *     tags: [Operaciones]
 *     summary: Inicia traslado con checklist obligatorio (HU012)
 *     description: >-
 *       Actualiza infracción a en_traslado, solicitud a en_camino y persiste
 *       checklist en auditoría. Las evidencias se suben vía POST
 *       /api/infracciones/{id}/evidencias. Roles: operador_grua, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: infraccion_id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [checklist]
 *             properties:
 *               checklist:
 *                 type: object
 *                 required: [cristales, carroceria, luces, objetos_visibles]
 *                 properties:
 *                   cristales:
 *                     type: string
 *                     enum: [sin_danos, danados, no_aplica]
 *                   carroceria:
 *                     type: string
 *                     enum: [sin_danos, danada, no_aplica]
 *                   luces:
 *                     type: string
 *                     enum: [funcionando, danadas, no_aplica]
 *                   objetos_visibles: { type: string }
 *                   observaciones: { type: string }
 *     responses:
 *       200:
 *         description: Traslado iniciado.
 *       400:
 *         description: Checklist inválido (VALIDATION_ERROR).
 *       404:
 *         description: Infracción o solicitud no encontrada.
 *       409:
 *         description: >-
 *           Estatus inválido (INVALID_STATUS) u operador con traslado activo
 *           (OPERADOR_GRUA_OCUPADO).
 */
router.post(
  '/grua/:infraccion_id/iniciar-traslado',
  authMiddleware,
  requireRoles(['operador_grua', 'admin_scc']),
  iniciarTrasladoConChecklistController,
);

/**
 * @openapi
 * /api/operaciones/corralones:
 *   get:
 *     tags: [Operaciones]
 *     summary: Capacidad disponible de corralones (HU013)
 *     description: >-
 *       Sin coordenadas: ordenado por capacidad_disponible DESC.
 *       Con latitud/longitud válidas: incluye distancia_km y ordena por
 *       distancia ASC y luego capacidad_disponible DESC.
 *       Roles: encargado_deposito, operador_grua, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: latitud
 *         schema:
 *           oneOf: [{ type: number }, { type: string }]
 *         description: Coordenada de referencia (requiere longitud).
 *       - in: query
 *         name: longitud
 *         schema:
 *           oneOf: [{ type: number }, { type: string }]
 *         description: Coordenada de referencia (requiere latitud).
 *     responses:
 *       200:
 *         description: Listado de corralones con ocupación y distancia opcional.
 */
router.get(
  '/corralones',
  authMiddleware,
  requireRoles(['encargado_deposito', 'operador_grua', 'admin_scc']),
  listarCorralonesController,
);

/**
 * @openapi
 * /api/operaciones/deposito/pendientes-ingreso:
 *   get:
 *     tags: [Operaciones]
 *     summary: Lista vehículos listos para ingreso a depósito (HU014)
 *     description: >-
 *       Devuelve infracciones en estatus en_traslado sin ingreso activo en
 *       depósito. Roles: encargado_deposito, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Listado de infracciones pendientes de ingreso.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       infraccion_id: { type: string, format: uuid }
 *                       folio_corto: { type: string, example: F23E11EE }
 *                       placa_vehiculo: { type: string, example: ABC123 }
 *                       motivo: { type: string }
 *                       edad_conductor: { type: integer, nullable: true }
 *                       estatus: { type: string, example: en_traslado }
 *                       latitud: { type: string }
 *                       longitud: { type: string }
 *                       direccion_formateada: { type: string, nullable: true }
 *                       created_at: { type: string, format: date-time }
 *                       updated_at: { type: string, format: date-time }
 */
router.get(
  '/deposito/pendientes-ingreso',
  authMiddleware,
  requireRoles(['encargado_deposito', 'admin_scc']),
  listarPendientesIngresoDepositoController,
);

/**
 * @openapi
 * /api/operaciones/deposito/ingresos:
 *   get:
 *     tags: [Operaciones]
 *     summary: Lista ingresos a depósito (HU014/HU015)
 *     description: 'Roles: encargado_deposito, admin_scc.'
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: activos
 *         schema:
 *           type: string
 *           enum: ['true', 'false']
 *         description: Filtra ingresos sin fecha_salida cuando activos=true.
 *     responses:
 *       200:
 *         description: Listado de ingresos.
 *   post:
 *     tags: [Operaciones]
 *     summary: Registra ingreso a depósito (HU014)
 *     description: >-
 *       Genera folio único, valida capacidad y evita placa duplicada activa.
 *       Roles: encargado_deposito, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [infraccion_id, corralon_id, estado_vehiculo]
 *             properties:
 *               infraccion_id: { type: string, format: uuid }
 *               corralon_id: { type: string, format: uuid }
 *               estado_vehiculo:
 *                 type: object
 *                 required: [cristales, carroceria, luces, objetos_visibles]
 *     responses:
 *       201:
 *         description: Ingreso registrado.
 *       409:
 *         description: Sin capacidad o ingreso duplicado.
 */
router.get(
  '/deposito/ingresos',
  authMiddleware,
  requireRoles(['encargado_deposito', 'admin_scc']),
  listarIngresosDepositoController,
);

router.post(
  '/deposito/ingresos',
  authMiddleware,
  requireRoles(['encargado_deposito', 'admin_scc']),
  registrarIngresoDepositoController,
);

/**
 * @openapi
 * /api/operaciones/deposito/{ingreso_id}/egreso:
 *   post:
 *     tags: [Operaciones]
 *     summary: Registra egreso de depósito (HU015)
 *     description: >-
 *       Actualiza fecha_salida, decrementa ocupación y marca infracción como
 *       pagada (el enum no incluye fuera_de_deposito). Roles: encargado_deposito, admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: ingreso_id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               motivo_egreso: { type: string, example: Pago confirmado }
 *     responses:
 *       200:
 *         description: Egreso registrado.
 *       409:
 *         description: Egreso ya registrado (EGRESO_YA_REGISTRADO).
 */
router.post(
  '/deposito/:ingreso_id/egreso',
  authMiddleware,
  requireRoles(['encargado_deposito', 'admin_scc']),
  registrarEgresoDepositoController,
);

export default router;
