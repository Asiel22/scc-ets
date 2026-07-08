import { Router } from 'express';
import {
  cambiarPassword,
  login,
  logoutController,
  updatePassword,
} from '../controllers/auth.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';
import { authLimiter } from '../middlewares/rate-limit.middleware.js';

const router = Router();

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Inicia sesión y emite un JWT
 *     description: >-
 *       Autentica por placa y contraseña. Protegido por `authLimiter`
 *       (configurable vía AUTH_RATE_LIMIT_*; por defecto 50 intentos fallidos
 *       por 15 min por IP, sin contar logins exitosos). Aplica la regla de
 *       sesión única por dispositivo (rota el device_id).
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [placa_empleado, password]
 *             properties:
 *               placa_empleado:
 *                 type: string
 *                 example: TRANS-001
 *               password:
 *                 type: string
 *                 format: password
 *                 example: Trans123!
 *     responses:
 *       200:
 *         description: Autenticación exitosa.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 token: { type: string }
 *                 expiresIn: { type: string, example: 8h }
 *                 usuario:
 *                   type: object
 *                   properties:
 *                     id: { type: string, format: uuid }
 *                     placa_empleado: { type: string }
 *                     rol:
 *                       type: string
 *                       enum: [transito, medio_ambiente, admin_scc, operador_grua, encargado_deposito]
 *                     requires_password_change: { type: boolean, example: true }
 *       401:
 *         description: Credenciales inválidas (code INVALID_CREDENTIALS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/login', authLimiter, login);

/**
 * @openapi
 * /api/auth/update-password:
 *   post:
 *     tags: [Auth]
 *     summary: Actualiza la contraseña del usuario autenticado
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [new_password]
 *             properties:
 *               new_password:
 *                 type: string
 *                 format: password
 *                 description: Mínimo 8 caracteres, una mayúscula y un carácter especial.
 *                 example: NuevaPass1!
 *     responses:
 *       200:
 *         description: Contraseña actualizada correctamente.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Contraseña actualizada correctamente. }
 *                 updated: { type: boolean, example: true }
 *       400:
 *         description: Contraseña inválida (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Sesión inválida o usuario no encontrado (code INVALID_SESSION / USER_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/update-password', authMiddleware, updatePassword);

/**
 * @openapi
 * /api/auth/cambiar-password:
 *   post:
 *     tags: [Auth]
 *     summary: Cambio de contraseña obligatorio tras el primer login (HU002)
 *     description: >-
 *       Requiere JWT válido. Re-hashea la contraseña con bcrypt y baja la
 *       bandera `requires_password_change` a false para el usuario autenticado.
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nuevaContrasena]
 *             properties:
 *               nuevaContrasena:
 *                 type: string
 *                 format: password
 *                 description: Mínimo 8 caracteres, una mayúscula y un carácter especial.
 *                 example: NuevaPass1!
 *     responses:
 *       200:
 *         description: Contraseña actualizada correctamente.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Contraseña actualizada correctamente. }
 *                 updated: { type: boolean, example: true }
 *       400:
 *         description: Contraseña inválida (code VALIDATION_ERROR).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: No autenticado (code TOKEN_MISSING / INVALID_TOKEN / USER_NOT_FOUND).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/cambiar-password', authMiddleware, cambiarPassword);

/**
 * @openapi
 * /api/auth/logout:
 *   post:
 *     tags: [Auth]
 *     summary: Cierra la sesión (invalida el device_id)
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Sesión cerrada exitosamente.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean, example: true }
 *                 message: { type: string, example: Sesión cerrada exitosamente. }
 *       401:
 *         description: No autenticado.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post('/logout', authMiddleware, logoutController);

export default router;
