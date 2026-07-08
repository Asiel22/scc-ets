import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import dotenv from 'dotenv';
import { swaggerSpec } from './config/swagger.js';
import { globalLimiter } from './middlewares/rate-limit.middleware.js';
import infraccionesRouter from './routes/infracciones.routes.js';
import authRouter from './routes/auth.routes.js';
import adminRouter from './routes/admin.routes.js';
import semoviRouter from './routes/semovi.routes.js';
import evidenciasRouter from './routes/evidencias.routes.js';
import gruasRouter from './routes/gruas.routes.js';
import operacionesRouter from './routes/operaciones.routes.js';
import medioAmbienteRouter from './routes/medio-ambiente.routes.js';
import quejasRouter from './routes/quejas.routes.js';
import finanzasRouter from './routes/finanzas.routes.js';
import ciudadanoRouter from './routes/ciudadano.routes.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 8080;

// Confía en el primer proxy (balanceador de carga / proxy inverso). Necesario
// para que express-rate-limit lea la IP real del cliente desde X-Forwarded-For
// en lugar de la IP del proxy, evitando que todos compartan el mismo límite.
app.set('trust proxy', 1);

app.use(helmet());
app.use(morgan('dev'));
app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Documentación interactiva (pública). Va antes del rate limit para no
// bloquear a quien explore la API.
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use(globalLimiter);

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

app.use('/api/auth', authRouter);
app.use('/api/infracciones', infraccionesRouter);
app.use('/api/gruas', gruasRouter);
app.use('/api/operaciones', operacionesRouter);
app.use('/api/medio-ambiente', medioAmbienteRouter);
app.use('/api/quejas', quejasRouter);
app.use('/api/finanzas', finanzasRouter);
app.use('/api/ciudadano', ciudadanoRouter);
app.use('/api/admin', adminRouter);
app.use('/api/semovi', semoviRouter);
app.use('/uploads', evidenciasRouter);

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
