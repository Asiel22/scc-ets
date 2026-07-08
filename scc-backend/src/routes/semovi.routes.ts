import { Router } from 'express';
import {
  obtenerEstadisticasSemoviController,
  recibirInfraccionController,
} from '../controllers/semovi.controller.js';
import { apiKeyMiddleware } from '../middlewares/api-key.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/semovi/infracciones:
 *   post:
 *     tags: [SEMOVI]
 *     summary: Recibe infracción automática de cámara/SEMOVI (HU011)
 *     description: >-
 *       Integración sistema-a-sistema autenticada por API key (header x-api-key).
 *       Idempotente por offline_sync_id determinístico
 *       semovi:{camara_id}:{placa}:{capturada_en}. Compatible con payload legado
 *       que usa folio_semovi.
 *     security:
 *       - apiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [placa_vehiculo, motivo, latitud, longitud]
 *             properties:
 *               placa_vehiculo: { type: string, example: ABC123 }
 *               motivo: { type: string, example: Exceso de velocidad }
 *               edad_conductor:
 *                 type: integer
 *                 minimum: 16
 *                 maximum: 120
 *               latitud: { oneOf: [{ type: number }, { type: string }], example: 19.4326 }
 *               longitud: { oneOf: [{ type: number }, { type: string }], example: -99.1332 }
 *               direccion_formateada:
 *                 type: string
 *                 example: Av. Insurgentes Sur, CDMX
 *               camara_id:
 *                 type: string
 *                 example: CAM-INSURGENTES-001
 *               capturada_en:
 *                 type: string
 *                 format: date-time
 *                 example: '2026-07-08T02:15:00.000Z'
 *               evidencia_url:
 *                 type: string
 *                 format: uri
 *                 example: https://cdn.semovi.gob.mx/evidencias/001.jpg
 *               folio_semovi:
 *                 type: string
 *                 description: Legado; alternativa a camara_id para idempotencia.
 *     responses:
 *       201:
 *         description: Infracción automática registrada.
 *       200:
 *         description: Evento idempotente ya registrado.
 *       400:
 *         description: Payload inválido (VALIDATION_ERROR).
 *       401:
 *         description: API key inválida o ausente (API_KEY_INVALID).
 *       503:
 *         description: Usuario SISTEMA-SEMOVI no configurado (SISTEMA_NO_DISPONIBLE).
 */
router.post('/infracciones', apiKeyMiddleware, recibirInfraccionController);

/**
 * @openapi
 * /api/semovi/estadisticas:
 *   get:
 *     tags: [SEMOVI]
 *     summary: Consulta estadísticas agregadas (HU016)
 *     description: >-
 *       Integración sistema-a-sistema autenticada por API key (header x-api-key).
 *       Devuelve KPIs agregados de infracciones manuales y automáticas SEMOVI.
 *       No expone datos sensibles ni información administrativa interna.
 *     security:
 *       - apiKeyAuth: []
 *     parameters:
 *       - in: query
 *         name: fecha_inicio
 *         schema:
 *           type: string
 *           example: '2026-07-01'
 *         description: YYYY-MM-DD o ISO 8601.
 *       - in: query
 *         name: fecha_fin
 *         schema:
 *           type: string
 *           example: '2026-07-08'
 *         description: YYYY-MM-DD o ISO 8601.
 *     responses:
 *       200:
 *         description: Estadísticas agregadas con origen manual/SEMOVI.
 *       400:
 *         description: Parámetros inválidos (VALIDATION_ERROR).
 *       401:
 *         description: API key inválida o ausente (API_KEY_INVALID).
 */
router.get('/estadisticas', apiKeyMiddleware, obtenerEstadisticasSemoviController);

export default router;
