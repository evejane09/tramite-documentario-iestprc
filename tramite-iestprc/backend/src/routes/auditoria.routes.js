import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js'; // <-- Usa la misma línea de tus otras rutas

const router = Router();

router.get('/', async (_req, res) => {
  const { data, error } = await supabaseAdmin
    .from('auditoria_logs')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) return res.status(500).json({ error: error.message });
  res.json(data || []);
});

export default router;