import { Router } from 'express';
import {
  actualizarEstatusSolicitudApoyoController,
  atenderSolicitudApoyoController,
  crearSolicitudApoyoController,
  listarSolicitudesApoyoController,
} from '../controllers/medio-ambiente.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/medio-ambiente/solicitudes:
 *   post:
 *     tags: [Medio Ambiente]
 *     summary: Envía solicitud de apoyo a tránsito (HU021)
 *     description: >-
 *       El oficial de medio ambiente captura su ubicación y registra una
 *       solicitud de apoyo en estatus `pendiente`.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [latitud, longitud]
 *             properties:
 *               latitud:
 *                 oneOf: [{ type: number }, { type: string }]
 *                 example: 19.4326
 *               longitud:
 *                 oneOf: [{ type: number }, { type: string }]
 *                 example: -99.1332
 *     responses:
 *       201:
 *         description: Solicitud registrada y en espera de asignación.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Rol no autorizado (FORBIDDEN).
 */
router.post('/solicitudes', authMiddleware, crearSolicitudApoyoController);

/**
 * @openapi
 * /api/medio-ambiente/solicitudes:
 *   get:
 *     tags: [Medio Ambiente]
 *     summary: Lista solicitudes de apoyo (HU005 / HU021)
 *     description: >-
 *       Medio ambiente consulta sus solicitudes. Tránsito consulta solicitudes
 *       pendientes como notificaciones. Admin consulta todas con filtros.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: estatus
 *         schema:
 *           type: string
 *           enum: [pendiente, en_camino, completada]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 50, default: 10 }
 *     responses:
 *       200:
 *         description: Listado paginado de solicitudes de apoyo.
 *       400:
 *         description: Parámetros inválidos (VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Rol no autorizado (FORBIDDEN).
 */
router.get('/solicitudes', authMiddleware, listarSolicitudesApoyoController);

/**
 * @openapi
 * /api/medio-ambiente/solicitudes/{id}/atender:
 *   post:
 *     tags: [Medio Ambiente]
 *     summary: Acepta una solicitud de apoyo (HU005)
 *     description: >-
 *       Un oficial de tránsito acepta la solicitud, la asigna a su usuario y
 *       cambia el estatus a `en_camino`. Devuelve coordenadas destino y una
 *       notificación simulada para el oficial de medio ambiente.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Solicitud aceptada y notificación generada.
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Rol no autorizado (FORBIDDEN).
 *       404:
 *         description: Solicitud no encontrada (SOLICITUD_NOT_FOUND).
 *       409:
 *         description: Estatus inválido (INVALID_STATUS).
 */
router.post(
  '/solicitudes/:id/atender',
  authMiddleware,
  atenderSolicitudApoyoController,
);

/**
 * @openapi
 * /api/medio-ambiente/solicitudes/{id}/estatus:
 *   patch:
 *     tags: [Medio Ambiente]
 *     summary: Actualiza el estatus de una solicitud de apoyo
 *     description: >-
 *       Transiciones permitidas: `pendiente` → `en_camino` → `completada`.
 *       Admin puede actualizar cualquier solicitud; medio ambiente solo puede
 *       marcar como `completada` sus propias solicitudes; tránsito puede
 *       completar solicitudes que le fueron asignadas.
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
 *                 enum: [pendiente, en_camino, completada]
 *     responses:
 *       200:
 *         description: Estatus actualizado.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Sin permisos (FORBIDDEN).
 *       404:
 *         description: Solicitud no encontrada (SOLICITUD_NOT_FOUND).
 *       409:
 *         description: Transición inválida (INVALID_STATUS).
 */
router.patch(
  '/solicitudes/:id/estatus',
  authMiddleware,
  actualizarEstatusSolicitudApoyoController,
);

export default router;
