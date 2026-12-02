import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.routes.js';
import publicRoutes from './routes/public.routes.js';
import tramitesRoutes from './routes/tramites.routes.js';
import catalogosRoutes from './routes/catalogos.routes.js';
import reportesRoutes from './routes/reportes.routes.js';
import usuariosRoutes from './routes/usuarios.routes.js';
import auditoriaRoutes from './routes/auditoria.routes.js'; // <-- NUEVA IMPORTACIÓN

import { errorHandler, notFound } from './middlewares/errorHandler.js';

const app = express();

app.use(cors()); 
app.use(express.json({ limit: '1mb' }));

app.get('/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/tramites', tramitesRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/auditoria', auditoriaRoutes); // <-- NUEVA RUTA
app.use('/api', catalogosRoutes);
app.use('/api/reportes', reportesRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log('');
  console.log('  API Tramite Documentario IESTP Ramon Copaja');
  console.log(`  http://localhost:${PORT}`);
  console.log('');
});