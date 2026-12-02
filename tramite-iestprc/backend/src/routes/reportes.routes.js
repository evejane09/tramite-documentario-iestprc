import { Router } from 'express';
import { requireAuth, requireRol } from '../middlewares/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { callRpc } from '../utils/rpc.js';

const router = Router();
router.use(requireAuth);

// GET /api/reportes/estadisticas?desde=&hasta=
router.get('/estadisticas', requireRol(1, 2), asyncHandler(async (req, res) => {
  const { desde, hasta } = req.query;
  const data = await callRpc(req.supabase, 'fn_estadisticas', {
    p_desde: desde || null,
    p_hasta: hasta || null
  });
  res.json(data);
}));

// POST /api/reportes/cerrar-vencidos
router.post('/cerrar-vencidos', requireRol(1, 2), asyncHandler(async (req, res) => {
  const data = await callRpc(req.supabase, 'fn_cerrar_tramites_vencidos', {});
  res.json({ cerrados: data });
}));

export default router;