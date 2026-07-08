import { Router } from 'express';
import {
  actualizarEstatusQuejaController,
  crearQuejaController,
  listarQuejasController,
  obtenerQuejaController,
} from '../controllers/quejas.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { publicLimiter } from '../middlewares/rate-limit.middleware.js';
import { requireRoles } from '../middlewares/roles.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/quejas:
 *   post:
 *     tags: [Quejas]
 *     summary: Registra una queja ciudadana (HU019)
 *     description: >-
 *       Endpoint público con rate limit. Acepta quejas vinculadas a una infracción
 *       (`tipo: infraccion`) usando UUID completo o folio corto (#173AC5FB), y quejas
 *       generales o sugerencias (`tipo: general`) sin infracción asociada.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             oneOf:
 *               - type: object
 *                 required: [tipo, referencia_infraccion, motivo_queja]
 *                 properties:
 *                   tipo:
 *                     type: string
 *                     enum: [infraccion]
 *                   referencia_infraccion:
 *                     type: string
 *                     description: UUID completo o folio corto (con o sin #).
 *                     example: "#173AC5FB"
 *                   placa_vehiculo:
 *                     type: string
 *                     description: Requerida si el folio corto es ambiguo; opcional para validación.
 *                     example: ASEL22
 *                   motivo_queja:
 *                     type: string
 *                     minLength: 20
 *                     maxLength: 2000
 *               - type: object
 *                 required: [tipo, motivo_queja]
 *                 properties:
 *                   tipo:
 *                     type: string
 *                     enum: [general]
 *                   placa_vehiculo:
 *                     type: string
 *                     example: ASEL22
 *                   motivo_queja:
 *                     type: string
 *                     minLength: 20
 *                     maxLength: 2000
 *     responses:
 *       201:
 *         description: >-
 *           Queja registrada. Incluye `tipo`, `folio_infraccion` (si aplica) y `id`
 *           para seguimiento.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       404:
 *         description: Infracción no encontrada (INFRACCION_NOT_FOUND).
 *       409:
 *         description: Placa no coincide (PLACA_NO_COINCIDE) o folio ambiguo (FOLIO_AMBIGUO).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.post('/', publicLimiter, crearQuejaController);

/**
 * @openapi
 * /api/quejas:
 *   get:
 *     tags: [Quejas]
 *     summary: Lista quejas para administración (HU019)
 *     description: >-
 *       Incluye quejas generales y vinculadas a infracciones con `tipo`,
 *       `folio_infraccion`, `infraccion_id`, `placa_vehiculo` y `respuesta_admin`.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: estatus
 *         schema:
 *           type: string
 *           enum: [recibida, en_revision, resuelta]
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
 *         description: Listado paginado de quejas.
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Solo admin_scc (FORBIDDEN).
 */
router.get(
  '/',
  authMiddleware,
  requireRoles(['admin_scc']),
  listarQuejasController,
);

/**
 * @openapi
 * /api/quejas/{id}:
 *   get:
 *     tags: [Quejas]
 *     summary: Consulta el estatus de una queja (HU019)
 *     description: >-
 *       Endpoint público con rate limit para que el conductor consulte el
 *       seguimiento de su queja mediante el identificador devuelto al registrarla.
 *       Devuelve `tipo`, `folio_infraccion`, `placa_vehiculo` y `respuesta_admin`
 *       (cuando la queja fue resuelta) cuando aplican.
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Detalle de la queja y su estatus actual.
 *       404:
 *         description: Queja no encontrada (QUEJA_NOT_FOUND).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.get('/:id', publicLimiter, obtenerQuejaController);

/**
 * @openapi
 * /api/quejas/{id}/estatus:
 *   patch:
 *     tags: [Quejas]
 *     summary: Actualiza el estatus de una queja (HU019)
 *     description: >-
 *       Solo administradores. Transiciones: `recibida` → `en_revision` → `resuelta`.
 *       Al marcar como `resuelta`, `respuesta_admin` es obligatoria (mín. 20 caracteres)
 *       para informar al ciudadano la resolución del caso.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [estatus]
 *             properties:
 *               estatus:
 *                 type: string
 *                 enum: [recibida, en_revision, resuelta]
 *               respuesta_admin:
 *                 type: string
 *                 minLength: 20
 *                 maxLength: 2000
 *                 description: >-
 *                   Obligatoria al marcar `resuelta`. Opcional en `en_revision`.
 *                 example: Se revisó el caso y se determinó que el procedimiento fue correcto.
 *     responses:
 *       200:
 *         description: Estatus actualizado.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Solo admin_scc (FORBIDDEN).
 *       404:
 *         description: Queja no encontrada (QUEJA_NOT_FOUND).
 *       409:
 *         description: Transición inválida (INVALID_STATUS).
 */
router.patch(
  '/:id/estatus',
  authMiddleware,
  requireRoles(['admin_scc']),
  actualizarEstatusQuejaController,
);

export default router;
