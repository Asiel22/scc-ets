import { Router } from 'express';
import {
  crearQuejaCiudadanoController,
  generarLineaCapturaCiudadanoController,
  listarInfraccionesCiudadanoController,
  listarNotificacionesCiudadanoController,
  marcarNotificacionesVistasCiudadanoController,
  registrarPagoDemoCiudadanoController,
} from '../controllers/ciudadano.controller.js';
import { publicLimiter } from '../middlewares/rate-limit.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/ciudadano/vehiculos/{placa}/infracciones:
 *   get:
 *     tags: [Ciudadano]
 *     summary: Consulta infracciones por placa (HU018/HU020)
 *     description: >-
 *       Endpoint público con rate limit. El ciudadano consulta sus infracciones
 *       usando la placa del vehículo. No expone UUIDs; usa `folio_ciudadano`.
 *       Incluye contador de notificaciones web no vistas (`notificaciones.total_no_vistas`)
 *       y marca infracciones con `nueva: true` cuando tienen aviso pendiente.
 *     parameters:
 *       - in: path
 *         name: placa
 *         required: true
 *         schema: { type: string, example: CARL12 }
 *       - in: query
 *         name: estatus
 *         schema:
 *           type: string
 *           enum: [registrada, esperando_grua, en_traslado, en_deposito, pagada, anulada]
 *       - in: query
 *         name: page
 *         schema: { type: integer, minimum: 1, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 10 }
 *     responses:
 *       200:
 *         description: Listado paginado de infracciones con información de pago.
 *       400:
 *         description: Parámetros inválidos (VALIDATION_ERROR).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.get(
  '/vehiculos/:placa/infracciones',
  publicLimiter,
  listarInfraccionesCiudadanoController,
);

/**
 * @openapi
 * /api/ciudadano/vehiculos/{placa}/notificaciones:
 *   get:
 *     tags: [Ciudadano]
 *     summary: Consulta notificaciones web por placa (HU020)
 *     description: >-
 *       Endpoint público con rate limit. Avisos de nuevas infracciones para el
 *       portal ciudadano. No expone UUID completo de infracción; usa
 *       `folio_ciudadano`. Correo electrónico no implementado (sin email ciudadano).
 *     parameters:
 *       - in: path
 *         name: placa
 *         required: true
 *         schema: { type: string, example: CARL12 }
 *       - in: query
 *         name: solo_no_vistas
 *         schema: { type: boolean, example: true }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 100, default: 20 }
 *     responses:
 *       200:
 *         description: Notificaciones web del vehículo con resumen de no vistas.
 *       400:
 *         description: Parámetros inválidos (VALIDATION_ERROR).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.get(
  '/vehiculos/:placa/notificaciones',
  publicLimiter,
  listarNotificacionesCiudadanoController,
);

/**
 * @openapi
 * /api/ciudadano/vehiculos/{placa}/notificaciones/marcar-vistas:
 *   post:
 *     tags: [Ciudadano]
 *     summary: Marca notificaciones como vistas (HU020)
 *     description: >-
 *       Endpoint público con rate limit. Si `ids` viene, marca solo esas
 *       notificaciones de la placa. Si no, marca todas las no vistas de la placa.
 *     parameters:
 *       - in: path
 *         name: placa
 *         required: true
 *         schema: { type: string, example: CARL12 }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               ids:
 *                 type: array
 *                 items: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Notificaciones marcadas como vistas.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.post(
  '/vehiculos/:placa/notificaciones/marcar-vistas',
  publicLimiter,
  marcarNotificacionesVistasCiudadanoController,
);

/**
 * @openapi
 * /api/ciudadano/vehiculos/{placa}/lineas-captura:
 *   post:
 *     tags: [Ciudadano]
 *     summary: Genera línea de captura por placa y folio (HU017)
 *     description: >-
 *       Endpoint público con rate limit. Identifica la infracción con
 *       `folio_ciudadano` + placa, sin requerir UUID.
 *     parameters:
 *       - in: path
 *         name: placa
 *         required: true
 *         schema: { type: string, example: CARL12 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [folio_ciudadano]
 *             properties:
 *               folio_ciudadano:
 *                 type: string
 *                 example: 8AC1C654
 *               monto:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 999999
 *                 default: 1500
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
 *       404:
 *         description: Infracción no encontrada (INFRACCION_NOT_FOUND).
 *       409:
 *         description: Infracción anulada o placa no coincide.
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.post(
  '/vehiculos/:placa/lineas-captura',
  publicLimiter,
  generarLineaCapturaCiudadanoController,
);

/**
 * @openapi
 * /api/ciudadano/vehiculos/{placa}/quejas:
 *   post:
 *     tags: [Ciudadano]
 *     summary: Registra queja ciudadana por placa (HU019)
 *     description: >-
 *       Endpoint público con rate limit. Permite quejas generales o vinculadas
 *       a una infracción identificada por `folio_ciudadano`, sin UUID.
 *     parameters:
 *       - in: path
 *         name: placa
 *         required: true
 *         schema: { type: string, example: CARL12 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             oneOf:
 *               - type: object
 *                 required: [tipo, motivo_queja]
 *                 properties:
 *                   tipo:
 *                     type: string
 *                     enum: [general]
 *                   motivo_queja:
 *                     type: string
 *                     minLength: 20
 *               - type: object
 *                 required: [tipo, folio_ciudadano, motivo_queja]
 *                 properties:
 *                   tipo:
 *                     type: string
 *                     enum: [infraccion]
 *                   folio_ciudadano:
 *                     type: string
 *                     example: 8AC1C654
 *                   motivo_queja:
 *                     type: string
 *                     minLength: 20
 *     responses:
 *       201:
 *         description: Queja registrada. Conservar `id` para seguimiento.
 *       400:
 *         description: Datos inválidos (VALIDATION_ERROR).
 *       404:
 *         description: Infracción no encontrada (INFRACCION_NOT_FOUND).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.post(
  '/vehiculos/:placa/quejas',
  publicLimiter,
  crearQuejaCiudadanoController,
);

/**
 * @openapi
 * /api/ciudadano/lineas-captura/{linea}/pago-demo:
 *   post:
 *     tags: [Ciudadano]
 *     summary: Registra pago demo desde portal ciudadano (HU017/HU018)
 *     description: >-
 *       **Endpoint demo ETS — no es integración bancaria real.**
 *       Simula la confirmación de pago desde el portal público para completar
 *       el flujo de líneas de captura sin depender del panel admin.
 *       Protegido con rate limit; no requiere JWT.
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
 *                 example: PORTAL-DEMO-123456
 *     responses:
 *       200:
 *         description: Pago demo registrado o idempotente si ya estaba pagada.
 *       404:
 *         description: Línea no encontrada (LINEA_NOT_FOUND).
 *       409:
 *         description: Línea vencida o cancelada (INVALID_STATUS).
 *       429:
 *         description: Demasiadas peticiones (TOO_MANY_REQUESTS).
 */
router.post(
  '/lineas-captura/:linea/pago-demo',
  publicLimiter,
  registrarPagoDemoCiudadanoController,
);

export default router;
