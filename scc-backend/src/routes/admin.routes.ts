import { Router } from 'express';
import {
  actualizarCorralonAdminController,
  actualizarUsuarioAdminController,
  buscarInfraccionesController,
  crearCorralonAdminController,
  crearUsuarioAdminController,
  descargarZipEvidenciasController,
  listarCorralonesAdminController,
  listarUsuariosAdminController,
  modificarInfraccionController,
  obtenerAuditoriaInfraccionController,
  obtenerEstadisticasController,
} from '../controllers/admin.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { requireRoles } from '../middlewares/roles.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/admin/:
 *   get:
 *     tags: [Admin]
 *     summary: Búsqueda dinámica y paginada de infracciones (HU006)
 *     description: 'Combina filtros con AND. Rol requerido: admin_scc.'
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1, minimum: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 10, minimum: 1, maximum: 100 }
 *       - in: query
 *         name: placa_vehiculo
 *         schema: { type: string }
 *         description: Coincidencia parcial case-insensitive sobre la placa.
 *       - in: query
 *         name: estatus
 *         schema:
 *           type: string
 *           enum: [registrada, esperando_grua, en_traslado, en_deposito, pagada, anulada]
 *       - in: query
 *         name: fecha_inicio
 *         schema: { type: string, format: date }
 *         description: ISO o YYYY-MM-DD (inicio del día UTC).
 *       - in: query
 *         name: fecha_fin
 *         schema: { type: string, format: date }
 *         description: ISO o YYYY-MM-DD (fin del día UTC, 23:59:59.999).
 *     responses:
 *       200:
 *         description: Listado paginado de infracciones con filtros aplicados.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id: { type: string, format: uuid }
 *                           placa_vehiculo: { type: string, example: ABC123 }
 *                           motivo: { type: string }
 *                           estatus: { type: string, example: registrada }
 *                           estado: { type: string, example: registrada }
 *                           created_at: { type: string, format: date-time }
 *                           fecha_hora: { type: string, format: date-time }
 *                           oficial_id: { type: string, format: uuid }
 *                           latitud: { type: string }
 *                           longitud: { type: string }
 *                           direccion_formateada: { type: string, nullable: true }
 *                           edad_conductor: { type: integer, nullable: true, example: 32 }
 *                           en_deposito: { type: boolean, example: false, description: 'true solo si el vehículo sigue activo en depósito (fecha_salida null).' }
 *                           deposito:
 *                             type: object
 *                             nullable: true
 *                             properties:
 *                               folio_ingreso: { type: string }
 *                               corralon_id: { type: string, format: uuid }
 *                               corralon_nombre: { type: string }
 *                               fecha_ingreso: { type: string, format: date-time }
 *                               fecha_salida: { type: string, format: date-time, nullable: true }
 *                               deposito_estado: { type: string, enum: [activo, egresado] }
 *                               activo: { type: boolean, example: true }
 *                     pagination:
 *                       type: object
 *                       properties:
 *                         page: { type: integer, example: 1 }
 *                         limit: { type: integer, example: 10 }
 *                         total: { type: integer, example: 25 }
 *                         total_pages: { type: integer, example: 3 }
 *                         has_next_page: { type: boolean, example: true }
 *                         has_previous_page: { type: boolean, example: false }
 *                     filters:
 *                       type: object
 *                       properties:
 *                         placa_vehiculo: { type: string, example: ABC }
 *                         estatus: { type: string, example: registrada }
 *                         fecha_inicio: { type: string, example: '2026-07-01' }
 *                         fecha_fin: { type: string, example: '2026-07-07' }
 *       400:
 *         description: Parámetros inválidos (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Rol sin permisos (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/',
  authMiddleware,
  requireRoles(['admin_scc']),
  buscarInfraccionesController,
);

/**
 * @openapi
 * /api/admin/estadisticas:
 *   get:
 *     tags: [Admin]
 *     summary: KPIs agregados de infracciones (HU010)
 *     description: >-
 *       Devuelve resumen, desglose por estatus, tipo, zona, edad y tendencia diaria.
 *       Los filtros de fecha aplican a todos los cálculos. Rol requerido: admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: fecha_inicio
 *         schema: { type: string, format: date }
 *         description: ISO o YYYY-MM-DD (inicio del día UTC).
 *       - in: query
 *         name: fecha_fin
 *         schema: { type: string, format: date }
 *         description: ISO o YYYY-MM-DD (fin del día UTC, 23:59:59.999).
 *     responses:
 *       200:
 *         description: Estadísticas agregadas de infracciones.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     resumen:
 *                       type: object
 *                       properties:
 *                         total_infracciones: { type: integer }
 *                         registradas: { type: integer }
 *                         esperando_grua: { type: integer }
 *                         en_traslado: { type: integer }
 *                         en_deposito: { type: integer }
 *                         pagadas: { type: integer }
 *                         anuladas: { type: integer }
 *                         porcentaje_anuladas: { type: number }
 *                         porcentaje_en_deposito: { type: number }
 *                     por_estatus:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           estatus: { type: string }
 *                           total: { type: integer }
 *                     por_tipo:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           motivo: { type: string }
 *                           total: { type: integer }
 *                     por_zona:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           zona: { type: string }
 *                           total: { type: integer }
 *                     por_edad:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           rango: { type: string, example: '26-35' }
 *                           total: { type: integer }
 *                     tendencia_diaria:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           fecha: { type: string, format: date }
 *                           total: { type: integer }
 *                     filters:
 *                       type: object
 *                       properties:
 *                         fecha_inicio: { type: string }
 *                         fecha_fin: { type: string }
 *       400:
 *         description: Parámetros inválidos (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Rol sin permisos (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/estadisticas',
  authMiddleware,
  requireRoles(['admin_scc']),
  obtenerEstadisticasController,
);

router.get(
  '/usuarios',
  authMiddleware,
  requireRoles(['admin_scc']),
  listarUsuariosAdminController,
);

router.post(
  '/usuarios',
  authMiddleware,
  requireRoles(['admin_scc']),
  crearUsuarioAdminController,
);

router.patch(
  '/usuarios/:id',
  authMiddleware,
  requireRoles(['admin_scc']),
  actualizarUsuarioAdminController,
);

router.get(
  '/corralones',
  authMiddleware,
  requireRoles(['admin_scc']),
  listarCorralonesAdminController,
);

router.post(
  '/corralones',
  authMiddleware,
  requireRoles(['admin_scc']),
  crearCorralonAdminController,
);

router.patch(
  '/corralones/:id',
  authMiddleware,
  requireRoles(['admin_scc']),
  actualizarCorralonAdminController,
);

/**
 * @openapi
 * /api/admin/{id}:
 *   patch:
 *     tags: [Admin]
 *     summary: Modifica una infracción con auditoría transaccional (HU007/HU008)
 *     description: >-
 *       Aplica solo el diff de campos cambiados y registra la auditoría en la
 *       misma transacción. Rol requerido: admin_scc.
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
 *             properties:
 *               placa_vehiculo: { type: string, example: ABC124 }
 *               motivo: { type: string }
 *               estatus:
 *                 type: string
 *                 enum: [registrada, esperando_grua, en_traslado, en_deposito, pagada, anulada]
 *               motivo_anulacion:
 *                 type: string
 *                 description: Obligatorio si estatus=anulada (mínimo 10 caracteres).
 *               autorizacion_anulacion:
 *                 type: boolean
 *                 description: Debe ser true para anular una infracción.
 *               edad_conductor:
 *                 type: integer
 *                 nullable: true
 *                 minimum: 16
 *                 maximum: 120
 *                 description: Edad del conductor; null limpia el valor registrado.
 *     responses:
 *       200:
 *         description: Infracción actualizada con registro de auditoría.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Infracción actualizada correctamente }
 *                 data:
 *                   type: object
 *                   properties:
 *                     infraccion:
 *                       type: object
 *                       properties:
 *                         id: { type: string, format: uuid }
 *                         placa_vehiculo: { type: string }
 *                         motivo: { type: string }
 *                         estatus: { type: string }
 *                         edad_conductor: { type: integer, nullable: true }
 *                         created_at: { type: string, format: date-time }
 *                         updated_at: { type: string, format: date-time }
 *                     auditoria:
 *                       type: object
 *                       properties:
 *                         id: { type: string, format: uuid }
 *                         infraccion_id: { type: string, format: uuid }
 *                         administrador_id: { type: string, format: uuid }
 *                         cambios_json: { type: object }
 *                         created_at: { type: string, format: date-time }
 *       400:
 *         description: >-
 *           Datos inválidos, sin cambios, corrección de placa excesiva o
 *           anulación sin autorización (codes VALIDATION_ERROR, SIN_CAMBIOS,
 *           PLACA_CORRECCION_EXCESIVA, ANULACION_REQUIERE_AUTORIZACION).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Rol sin permisos / acción no autorizada (code FORBIDDEN / UNAUTHORIZED_ACTION).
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
router.patch(
  '/:id',
  authMiddleware,
  requireRoles(['admin_scc']),
  modificarInfraccionController,
);

/**
 * @openapi
 * /api/admin/{id}/auditoria:
 *   get:
 *     tags: [Admin]
 *     summary: Consulta el historial de auditoría de una infracción (HU008)
 *     description: >-
 *       Devuelve los cambios registrados en orden descendente por fecha,
 *       incluyendo la placa del administrador que realizó cada modificación.
 *       Rol requerido: admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Historial de auditoría de la infracción.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 data:
 *                   type: object
 *                   properties:
 *                     infraccion_id: { type: string, format: uuid }
 *                     items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           id: { type: string, format: uuid }
 *                           infraccion_id: { type: string, format: uuid }
 *                           administrador_id: { type: string, format: uuid }
 *                           administrador_placa: { type: string, example: ADMIN-001 }
 *                           cambios_json: { type: object }
 *                           created_at: { type: string, format: date-time }
 *       404:
 *         description: Infracción inexistente (code INFRACCION_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/:id/auditoria',
  authMiddleware,
  requireRoles(['admin_scc']),
  obtenerAuditoriaInfraccionController,
);

/**
 * @openapi
 * /api/admin/{id}/evidencias/zip:
 *   get:
 *     tags: [Admin]
 *     summary: Descarga carpeta ZIP de evidencias de una infracción (HU009)
 *     description: >-
 *       Genera en memoria un archivo ZIP con infraccion.json, resumen.txt,
 *       auditoria.json, deposito.json y las fotografías en evidencias/.
 *       Rol requerido: admin_scc.
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string, format: uuid }
 *     responses:
 *       200:
 *         description: Archivo ZIP con la carpeta de evidencias.
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *         headers:
 *           Content-Disposition:
 *             schema:
 *               type: string
 *               example: attachment; filename="evidencias-<uuid>.zip"
 *       400:
 *         description: UUID inválido (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: >-
 *           Infracción inexistente, sin evidencias o archivo no legible
 *           (codes INFRACCION_NOT_FOUND, EVIDENCIA_NOT_FOUND, FILE_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: Rol sin permisos (code FORBIDDEN).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get(
  '/:id/evidencias/zip',
  authMiddleware,
  requireRoles(['admin_scc']),
  descargarZipEvidenciasController,
);

export default router;
