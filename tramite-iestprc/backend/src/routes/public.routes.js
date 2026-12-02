import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { callRpc } from '../utils/rpc.js';

const router = Router();

// GET /api/public/tramite/:codigo?dni=12345678
router.get('/tramite/:codigo', asyncHandler(async (req, res) => {
  const { codigo } = req.params;
  const { dni } = req.query;

  if (!codigo || !dni) {
    return res.status(400).json({ error: 'Debe enviar codigo del tramite y DNI' });
  }
  if (!/^\d{8}$/.test(String(dni))) {
    return res.status(400).json({ error: 'El DNI debe tener 8 digitos' });
  }

  const data = await callRpc(supabaseAdmin, 'fn_consultar_tramite_publico', {
    p_codigo: codigo,
    p_dni: String(dni)
  });

  if (!data || data.encontrado === false) {
    return res.status(404).json({ error: 'Tramite no encontrado o DNI no coincide' });
  }

  res.json(data);
}));

// GET /api/public/tupa - Catálogo TUPA público
router.get('/tupa', asyncHandler(async (_req, res) => {
  const { data, error } = await supabaseAdmin
    .from('tupa')
    .select('id, codigo, categoria, denominacion, requisitos, plazo_dias, autoridad_resuelve, costo_soles')
    .eq('activo', true)
    .order('id', { ascending: true });

  if (error) throw new Error(error.message);
  res.json(data || []);
}));

export default router;