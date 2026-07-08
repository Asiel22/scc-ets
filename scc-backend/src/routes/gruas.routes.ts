import { Router } from 'express';
import {
  activarRecordatorioGruaController,
  crearSolicitudGruaController,
  obtenerEstadoSolicitudGruaController,
} from '../controllers/gruas.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/gruas/solicitar:
 *   post:
 *     tags: [Grúas]
 *     summary: Registra una solicitud de grúa priorizada (HU003)
 *     description: >-
 *       Inserta un registro en `solicitudes_grua` con estatus 'pendiente' y
 *       calcula su prioridad: ALTA para parquímetros, servicios especiales y
 *       residentes; NORMAL para el resto. Ante empate de prioridad se atiende por
 *       orden de llegada (FIFO por `created_at`).
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [infraccion_id, latitud, longitud, tipo_infraccion]
 *             properties:
 *               infraccion_id: { type: string, format: uuid }
 *               latitud:
 *                 oneOf: [{ type: string }, { type: number }]
 *                 example: "19.4326"
 *               longitud:
 *                 oneOf: [{ type: string }, { type: number }]
 *                 example: "-99.1332"
 *               tipo_infraccion:
 *                 type: string
 *                 example: Parquímetro vencido
 *     responses:
 *       201:
 *         description: Solicitud de grúa registrada y priorizada.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Solicitud de grúa registrada correctamente }
 *                 data:
 *                   type: object
 *                   properties:
 *                     solicitud:
 *                       type: object
 *                       properties:
 *                         id: { type: string, format: uuid }
 *                         infraccion_id: { type: string, format: uuid }
 *                         estatus: { type: string, example: pendiente }
 *                         prioridad: { type: integer, example: 1 }
 *                         recordatorio_activo: { type: boolean, example: false }
 *                         created_at: { type: string, format: date-time }
 *                     prioridad_label: { type: string, enum: [ALTA, NORMAL], example: ALTA }
 *                     posicion_en_cola: { type: integer, example: 1 }
 *                     total_en_cola: { type: integer, example: 3 }
 *                     requiere_recordatorio: { type: boolean, example: false }
 *       400:
 *         description: Datos inválidos (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: No autenticado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: La infracción no pertenece al oficial (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: La infracción no existe (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Ya existe una solicitud activa para la infracción (code SOLICITUD_DUPLICADA).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/solicitar', authMiddleware, crearSolicitudGruaController);

/**
 * @openapi
 * /api/gruas/{id}/estado:
 *   get:
 *     tags: [Grúas]
 *     summary: Consulta el estado operativo de una solicitud de grúa (HU004)
 *     description: >-
 *       Devuelve el seguimiento de la solicitud, la infracción asociada y si el
 *       recordatorio de 2 horas ya está disponible. Si la solicitud lleva más de
 *       15 minutos en 'pendiente', la transiciona automáticamente a 'retrasada'.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *         description: ID de la solicitud de grúa
 *     responses:
 *       200:
 *         description: Estado operativo de la solicitud.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     solicitud:
 *                       type: object
 *                       properties:
 *                         id: { type: string, format: uuid }
 *                         infraccion_id: { type: string, format: uuid }
 *                         estatus: { type: string, example: pendiente }
 *                         prioridad: { type: integer, example: 1 }
 *                         recordatorio_activo: { type: boolean, example: false }
 *                         created_at: { type: string, format: date-time }
 *                         updated_at: { type: string, format: date-time }
 *                     infraccion:
 *                       type: object
 *                       properties:
 *                         id: { type: string, format: uuid }
 *                         placa_vehiculo: { type: string, example: ABC123 }
 *                         motivo: { type: string }
 *                         latitud: { type: string }
 *                         longitud: { type: string }
 *                         direccion_formateada: { type: string, nullable: true }
 *                     seguimiento:
 *                       type: object
 *                       properties:
 *                         estatus_operativo: { type: string, example: pendiente }
 *                         minutos_transcurridos: { type: integer, example: 7 }
 *                         umbral_recordatorio_minutos: { type: integer, example: 15 }
 *                     recordatorio:
 *                       type: object
 *                       properties:
 *                         activo: { type: boolean, example: false }
 *                         disponible: { type: boolean, example: false }
 *                         disponible_en_minutos: { type: integer, example: 8 }
 *                         inicio_at: { type: string, format: date-time, nullable: true }
 *                         fin_at: { type: string, format: date-time, nullable: true }
 *                         vencido: { type: boolean, example: false }
 *       400:
 *         description: ID inválido (code VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Sin permiso (code FORBIDDEN).
 *       404:
 *         description: Solicitud o infracción no encontrada.
 */
router.get('/:id/estado', authMiddleware, obtenerEstadoSolicitudGruaController);

/**
 * @openapi
 * /api/gruas/{id}/recordatorio:
 *   post:
 *     tags: [Grúas]
 *     summary: Activa el recordatorio de seguimiento de grúa (HU004)
 *     description: >-
 *       Activa un temporizador de 2 horas (120 min por defecto) cuando la grúa
 *       supera el umbral de espera. Es idempotente si el recordatorio ya estaba activo.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *         description: ID de la solicitud de grúa
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               duracion_minutos:
 *                 type: integer
 *                 example: 120
 *                 description: Duración del recordatorio en minutos (default 120)
 *     responses:
 *       200:
 *         description: Recordatorio activado (o ya estaba activo).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message:
 *                   type: string
 *                   example: Recordatorio de grúa activado correctamente
 *                 data:
 *                   type: object
 *                   properties:
 *                     solicitud_id: { type: string, format: uuid }
 *                     recordatorio_activo: { type: boolean, example: true }
 *                     recordatorio_inicio_at: { type: string, format: date-time }
 *                     recordatorio_fin_at: { type: string, format: date-time }
 *                     duracion_minutos: { type: integer, example: 120 }
 *                     notificacion:
 *                       type: object
 *                       properties:
 *                         tipo: { type: string, example: web }
 *                         mensaje: { type: string }
 *       400:
 *         description: Datos inválidos (code VALIDATION_ERROR).
 *       401:
 *         description: No autenticado.
 *       403:
 *         description: Sin permiso (code FORBIDDEN).
 *       404:
 *         description: Solicitud o infracción no encontrada.
 *       409:
 *         description: Recordatorio aún no disponible (code RECORDATORIO_NO_DISPONIBLE).
 */
router.post(
  '/:id/recordatorio',
  authMiddleware,
  activarRecordatorioGruaController,
);

export default router;
