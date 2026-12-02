import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middlewares/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

const PERFIL_SELECT = `
  id, nombres, apellidos, dni, email, telefono, rol_id, area_id, activo,
  tipo_solicitante, carrera,
  rol:rol(id, nombre),
  area:area(id, nombre, siglas)
`;

// POST /api/auth/register
router.post('/register', asyncHandler(async (req, res) => {
  const { email, password, nombres, apellidos, dni, telefono } = req.body;
  if (!email || !password || !nombres || !apellidos) {
    return res.status(400).json({ error: 'email, password, nombres y apellidos son obligatorios' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'La contrasena debe tener al menos 6 caracteres' });
  }
  if (dni && !/^\d{8}$/.test(dni)) {
    return res.status(400).json({ error: 'DNI debe tener 8 digitos' });
  }

  // Verificar si el DNI pertenece al padrón de estudiantes del IESTP Ramón Copaja
  let tipoSolicitante = 'EXTERNO';
  let carreraEstudiante = null;

  if (dni) {
    const { data: alumnoPadron } = await supabaseAdmin
      .from('padron_estudiantes')
      .select('dni, carrera, activo')
      .eq('dni', dni)
      .eq('activo', true)
      .maybeSingle();

    if (alumnoPadron) {
      tipoSolicitante = 'ESTUDIANTE';
      carreraEstudiante = alumnoPadron.carrera;
    }
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { nombres, apellidos, dni: dni || null, telefono: telefono || null }
  });
  if (error) return res.status(400).json({ error: error.message });

  // Actualizar la clasificación institucional (ESTUDIANTE vs EXTERNO) en public.usuario
  await supabaseAdmin
    .from('usuario')
    .update({
      tipo_solicitante: tipoSolicitante,
      carrera: carreraEstudiante
    })
    .eq('id', data.user.id);

  const { data: perfil } = await supabaseAdmin
    .from('usuario')
    .select(PERFIL_SELECT)
    .eq('id', data.user.id)
    .maybeSingle();

  res.status(201).json({
    user: perfil,
    verificado_como: tipoSolicitante
  });
}));

// POST /api/auth/login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'email y password son obligatorios' });
  }

  const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email, password });
  if (error) return res.status(401).json({ error: 'Credenciales invalidas' });

  const { data: perfil } = await supabaseAdmin
    .from('usuario')
    .select(PERFIL_SELECT)
    .eq('id', data.user.id)
    .maybeSingle();

  if (!perfil) return res.status(403).json({ error: 'Perfil no encontrado' });
  if (!perfil.activo) return res.status(403).json({ error: 'Usuario inactivo' });

  res.json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: data.session.expires_at,
    user: perfil
  });
}));

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => res.json({ user: req.auth.perfil }));

// POST /api/auth/logout
router.post('/logout', requireAuth, (req, res) => res.json({ ok: true }));

export default router;