import path from 'node:path';
import { unlink } from 'node:fs/promises';
import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from 'express';
import multer, { MulterError, type FileFilterCallback } from 'multer';
import {
  syncInfracciones,
  getInfracciones,
} from '../controllers/infracciones.controller.js';
import {
  uploadEvidenciaController,
  descargarEvidenciaInfraccionController,
} from '../controllers/evidencias.controller.js';
import { solicitarGruaController } from '../controllers/gruas.controller.js';
import {
  iniciarTrasladoController,
  ingresarADepositoController,
} from '../controllers/operaciones.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { requireRoles } from '../middlewares/roles.middleware.js';

/**
 * @openapi
 * components:
 *   schemas:
 *     Infraccion:
 *       type: object
 *       properties:
 *         id: { type: string, format: uuid }
 *         placa_vehiculo: { type: string, example: ABC123 }
 *         motivo: { type: string, example: Estacionado en parquímetro sin pago }
 *         latitud: { type: string, example: "19.4326" }
 *         longitud: { type: string, example: "-99.1332" }
 *         direccion_formateada:
 *           type: string
 *           nullable: true
 *           example: "Av. Paseo de la Reforma, Cuauhtémoc, Ciudad de México, México"
 *         edad_conductor:
 *           type: integer
 *           nullable: true
 *           minimum: 16
 *           maximum: 120
 *           example: 32
 *         oficial_id: { type: string, format: uuid }
 *         estatus:
 *           type: string
 *           enum: [registrada, esperando_grua, en_traslado, en_deposito, pagada, anulada]
 *         offline_sync_id: { type: string }
 *         created_at: { type: string, format: date-time }
 *         updated_at: { type: string, format: date-time }
 *     ErrorResponse:
 *       type: object
 *       properties:
 *         success: { type: boolean, example: false }
 *         code: { type: string, example: INVALID_STATUS }
 *         error: { type: string, example: Mensaje de error en español. }
 *         details:
 *           type: object
 *           additionalProperties: true
 */

const router = Router();

const ALLOWED_MIME_TYPES = new Set<string>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const extension = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${extension}`);
  },
});

const fileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback,
): void => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
    return;
  }
  cb(new Error('INVALID_FILE_TYPE'));
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
});

async function uploadErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  if (!err) {
    next();
    return;
  }

  if (req.file?.path) {
    try {
      await unlink(req.file.path);
    } catch (cleanupError) {
      console.error(
        `[upload] No se pudo eliminar archivo parcial '${req.file.path}':`,
        cleanupError,
      );
    }
  }

  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        success: false,
        code: 'FILE_TOO_LARGE',
        error: `El archivo excede el tamaño máximo permitido (${
          MAX_FILE_SIZE_BYTES / (1024 * 1024)
        } MB).`,
      });
      return;
    }
    res.status(400).json({
      success: false,
      code: err.code,
      error: err.message,
    });
    return;
  }

  if (err instanceof Error && err.message === 'INVALID_FILE_TYPE') {
    res.status(400).json({
      success: false,
      code: 'INVALID_FILE_TYPE',
      error:
        'Tipo de archivo no permitido. Solo se aceptan imágenes JPEG, PNG o WEBP.',
    });
    return;
  }

  next(err);
}

/**
 * @openapi
 * /api/infracciones/sync:
 *   post:
 *     tags: [Infracciones]
 *     summary: Sincroniza un lote de infracciones capturadas offline (HU001)
 *     description: >-
 *       Inserta de forma idempotente (onConflictDoNothing sobre offline_sync_id)
 *       y devuelve alertas de vehículos con reporte de robo o adeudos.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: array
 *             items:
 *               type: object
 *               required: [placa_vehiculo, motivo, latitud, longitud, offline_sync_id]
 *               properties:
 *                 placa_vehiculo: { type: string, example: ABC123 }
 *                 motivo: { type: string, example: Estacionado en parquímetro sin pago }
 *                 latitud: { type: string, example: "19.4326" }
 *                 longitud: { type: string, example: "-99.1332" }
 *                 offline_sync_id: { type: string, example: device-1-0001 }
 *                 edad_conductor:
 *                   type: integer
 *                   minimum: 16
 *                   maximum: 120
 *                   description: Edad del conductor (opcional).
 *     responses:
 *       200:
 *         description: Lote procesado. `insertadas` < `recibidas` indica duplicados ignorados.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     recibidas: { type: integer, example: 5 }
 *                     insertadas: { type: integer, example: 4 }
 *                     alertas:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           placa: { type: string }
 *                           infracciones_previas: { type: integer, example: 4 }
 *                           inmovilizar: { type: boolean }
 *                           reporte_robo: { type: boolean }
 *                           adeudos: { type: boolean }
 *       400:
 *         description: Payload inválido o vacío (code VALIDATION_ERROR / EMPTY_PAYLOAD / INVALID_PAYLOAD / DUPLICATE_SYNC_IDS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get('/', authMiddleware, getInfracciones);
router.post('/sync', authMiddleware, syncInfracciones);

/**
 * @openapi
 * /api/infracciones/{id}/solicitar-grua:
 *   post:
 *     tags: [Grúas]
 *     summary: Solicita una grúa para una infracción propia (HU003)
 *     description: >-
 *       Valida propiedad (IDOR) y que el estatus sea 'registrada'. Ejecuta el
 *       algoritmo de asignación priorizado por tipo de infracción y cercanía.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: >-
 *           Resultado de la solicitud. Si `logistica.asignada` es true la grúa
 *           fue asignada y la infracción pasó a 'esperando_grua'; si es false
 *           hay retraso (>15 min) y `requiere_temporizador` es true.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     infraccion:
 *                       $ref: '#/components/schemas/Infraccion'
 *                     logistica:
 *                       type: object
 *                       properties:
 *                         asignada: { type: boolean }
 *                         grua_id: { type: string, nullable: true, example: GRU-5500 }
 *                         tiempo_llegada_mins: { type: integer, example: 8 }
 *                         prioridad_aplicada: { type: string, example: P1 - Parquímetros }
 *                     requiere_temporizador: { type: boolean, example: false }
 *       404:
 *         description: La infracción no existe o no pertenece al oficial (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: El estatus actual no permite solicitar grúa (code INVALID_STATUS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/:id/solicitar-grua', authMiddleware, solicitarGruaController);

/**
 * @openapi
 * /api/infracciones/{id}/iniciar-traslado:
 *   patch:
 *     tags: [Operaciones]
 *     summary: Transición de estado 'esperando_grua' a 'en_traslado' (HU012/HU014)
 *     description: 'Roles permitidos: operador_grua, admin_scc.'
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Infracción actualizada a 'en_traslado'.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   $ref: '#/components/schemas/Infraccion'
 *       403:
 *         description: Rol sin permisos (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Infracción inexistente (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Estatus actual distinto de 'esperando_grua' (code INVALID_STATUS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.patch(
  '/:id/iniciar-traslado',
  authMiddleware,
  requireRoles(['operador_grua', 'admin_scc']),
  iniciarTrasladoController,
);

/**
 * @openapi
 * /api/infracciones/{id}/ingresar-deposito:
 *   patch:
 *     tags: [Operaciones]
 *     summary: Transición de estado 'en_traslado' a 'en_deposito' (HU014)
 *     description: 'Roles permitidos: encargado_deposito, admin_scc.'
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Infracción actualizada a 'en_deposito'.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   $ref: '#/components/schemas/Infraccion'
 *       403:
 *         description: Rol sin permisos (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Infracción inexistente (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: Estatus actual distinto de 'en_traslado' (code INVALID_STATUS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.patch(
  '/:id/ingresar-deposito',
  authMiddleware,
  requireRoles(['encargado_deposito', 'admin_scc']),
  ingresarADepositoController,
);

/**
 * @openapi
 * /api/infracciones/{id}/evidencias:
 *   post:
 *     tags: [Evidencias]
 *     summary: Adjunta una foto de evidencia a una infracción (HU001)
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
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [foto]
 *             properties:
 *               foto:
 *                 type: string
 *                 format: binary
 *                 description: Imagen JPEG, PNG o WEBP (máx 5 MB).
 *     responses:
 *       201:
 *         description: Evidencia registrada.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     id: { type: string, format: uuid }
 *                     infraccion_id: { type: string, format: uuid }
 *                     url_archivo:
 *                       type: string
 *                       example: /uploads/1700000000-123.jpg
 *                       description: >-
 *                         Ruta de almacenamiento. En local: /uploads/...;
 *                         en producción GCS: gcs://bucket/prefix/archivo.
 *                     created_at: { type: string, format: date-time }
 *       400:
 *         description: Archivo ausente, demasiado grande o tipo no permitido (code FILE_TOO_LARGE / INVALID_FILE_TYPE).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: Infracción inexistente (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  '/:id/evidencias',
  authMiddleware,
  upload.single('foto'),
  uploadEvidenciaController,
  uploadErrorHandler,
);

/**
 * @openapi
 * /api/infracciones/{id}/evidencias:
 *   get:
 *     tags: [Evidencias]
 *     summary: Descarga la foto de evidencia de una infracción (Vista Detallada)
 *     description: >-
 *       Devuelve el archivo binario de la evidencia más reciente asociada a la
 *       infracción. Soporta almacenamiento local (`/uploads/...`) y Cloud
 *       Storage (`gcs://...`). Si la infracción tiene varias evidencias se sirve
 *       la última registrada.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Imagen de la evidencia.
 *         content:
 *           image/jpeg:
 *             schema:
 *               type: string
 *               format: binary
 *           image/png:
 *             schema:
 *               type: string
 *               format: binary
 *           image/webp:
 *             schema:
 *               type: string
 *               format: binary
 *       401:
 *         description: No autenticado (falta o es inválido el token).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: >-
 *           La infracción no tiene evidencia registrada (code EVIDENCIA_NOT_FOUND)
 *           o el archivo no existe en el servidor (code FILE_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/:id/evidencias',
  authMiddleware,
  descargarEvidenciaInfraccionController,
);

export default router;
