import { Router } from 'express';
import { descargarEvidenciaController } from '../controllers/evidencias.controller.js';
import { authMiddleware } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/:filename', authMiddleware, descargarEvidenciaController);

export default router;
