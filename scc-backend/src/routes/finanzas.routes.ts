import { Router } from 'express';
import {
  consultarLineaCapturaController,
  generarLineaCapturaController,
  listarHistorialController,
  listarPagosController,
  simularPagoController,
} from '../controllers/finanzas.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { publicLimiter } from '../middlewares/rate-limit.middleware.js';
import { requireRoles } from '../middlewares/roles.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/finanzas/lineas-captura:
 *   post:
 *     tags: [Finanzas]
 *     summary: Genera línea de captura para una infracción (HU017)
 *     description: >-
 *       Simula la integración con Finanzas. Si ya existe una línea pendiente
 *       vigente para la infracción, la devuelve con `idempotente: true`.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [infraccion_id, monto]
 *             properties:
 *               infraccion_id: { type: string, format: uuid }
 *               monto:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 999999
 *                 example: 1500
 *               dias_vigencia:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 60
 *                 default: 10
 *     responses:
 *       201:
 *         description: Línea de captura generada.
 *       200:
 *         description: Línea vigente existente (idempotente).
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       403:
 *         description: Solo admin_scc (FORBIDDEN).
 *       404:
 *         description: Infracción no encontrada (INFRACCION_NOT_FOUND).
 *       409:
 *         description: Infracción anulada (INVALID_STATUS).
 */
router.post(
  '/lineas-captura',
  authMiddleware,
  requireRoles(['admin_scc']),
  generarLineaCapturaController,
);

/**
 * @openapi
 * /api/finanzas/lineas-captura/{linea}:
 *   get:
 *     tags: [Finanzas]
 *     summary: Consulta una línea de captura (HU017/HU018)
 *     description: >-
 *       Endpoint público con rate limit. Devuelve la línea y un resumen de la
 *       infracción sin datos sensibles.
 *     parameters:
 *       - in: path
 *         name: linea
 *         required: true
 *         schema:
 *           type: string
 *           example: SCC-20260708-123456
 *     responses:
 *       200:
 *         description: Detalle de la línea e infracción resumida.
 *       404:
 *         description: Línea no encontrada (LINEA_NOT_FOUND).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.get(
  '/lineas-captura/:linea',
  publicLimiter,
  consultarLineaCapturaController,
);

/**
 * @openapi
 * /api/finanzas/pagos:
 *   get:
 *     tags: [Finanzas]
 *     summary: Lista pagos y líneas de captura (HU018)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: estatus
 *         schema:
 *           type: string
 *           enum: [pendiente, pagada, vencida, cancelada]
 *       - in: query
 *         name: placa_vehiculo
 *         schema: { type: string }
 *       - in: query
 *         name: fecha_inicio
 *         schema: { type: string, format: date-time }
 *       - in: query
 *         name: fecha_fin
 *         schema: { type: string, format: date-time }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 10 }
 *     responses:
 *       200:
 *         description: Listado paginado de líneas/pagos.
 *       403:
 *         description: Solo admin_scc (FORBIDDEN).
 */
router.get(
  '/pagos',
  authMiddleware,
  requireRoles(['admin_scc']),
  listarPagosController,
);

/**
 * @openapi
 * /api/finanzas/lineas-captura/{linea}/simular-pago:
 *   post:
 *     tags: [Finanzas]
 *     summary: Simula confirmación de pago desde Finanzas (HU017)
 *     description: >-
 *       Marca la línea como pagada y actualiza la infracción a `pagada`.
 *       Si la línea ya está pagada, responde con `idempotente: true`.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: linea
 *         required: true
 *         schema:
 *           type: string
 *           example: SCC-20260708-123456
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               referencia_pago:
 *                 type: string
 *                 example: BANCO-123456
 *     responses:
 *       200:
 *         description: Pago simulado o idempotente.
 *       404:
 *         description: Línea no encontrada (LINEA_NOT_FOUND).
 *       409:
 *         description: Línea vencida o cancelada (INVALID_STATUS).
 */
router.post(
  '/lineas-captura/:linea/simular-pago',
  authMiddleware,
  requireRoles(['admin_scc']),
  simularPagoController,
);

/**
 * @openapi
 * /api/finanzas/historial:
 *   get:
 *     tags: [Finanzas]
 *     summary: Consulta historial de pagos (HU018)
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: placa_vehiculo
 *         schema: { type: string }
 *       - in: query
 *         name: infraccion_id
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 10 }
 *     responses:
 *       200:
 *         description: Historial paginado de líneas/pagos.
 *       403:
 *         description: Solo admin_scc (FORBIDDEN).
 */
router.get(
  '/historial',
  authMiddleware,
  requireRoles(['admin_scc']),
  listarHistorialController,
);

export default router;
