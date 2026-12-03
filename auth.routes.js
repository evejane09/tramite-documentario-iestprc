import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middlewares/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const DOMINIO_INSTITUCIONAL = '@iestpramoncopaja.edu.pe';

const PERFIL_SELECT = `
  id, nombres, apellidos, dni, email, telefono, rol_id, area_id, activo,
  tipo_solicitante, carrera,
  rol:rol(id, nombre),
  area:area(id, nombre, siglas)
`;

// POST /api/auth/register
router.post('/register', asyncHandler(async (req, res) => {
  const { email, password, nombres, apellidos, dni, telefono, tipo_solicitante } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();
  const tipoSolicitado = (tipo_solicitante || 'EXTERNO').toUpperCase();

  if (!emailNorm || !password || !nombres || !apellidos || !dni) {
    return res.status(400).json({ error: 'Nombres, apellidos, DNI, correo y contraseña son obligatorios' });
  }
  if (!/^\d{8}$/.test(dni)) {
    return res.status(400).json({ error: 'El DNI debe tener exactamente 8 dígitos numéricos' });
  }

  let tipoFinal = 'EXTERNO';
  let carreraEstudiante = null;

  if (tipoSolicitado === 'ESTUDIANTE') {
    // 1. Validar correo institucional obligatorio para estudiantes
    if (!emailNorm.endsWith(DOMINIO_INSTITUCIONAL)) {
      return res.status(400).json({
        error: `Los estudiantes deben registrarse con su correo institucional (${DOMINIO_INSTITUCIONAL})`
      });
    }
    // 2. Exigir contraseña institucional robusta (mínimo 8 caracteres, letras y números)
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return res.status(400).json({
        error: 'La contraseña de estudiante debe tener mínimo 8 caracteres, incluyendo letras y números'
      });
    }
    // 3. Verificar DNI en el padrón de estudiantes del IESTP Ramón Copaja
    const { data: alumnoPadron } = await supabaseAdmin
      .from('padron_estudiantes')
      .select('dni, carrera, activo')
      .eq('dni', dni)
      .eq('activo', true)
      .maybeSingle();

    if (!alumnoPadron) {
      return res.status(403).json({
        error: 'El DNI ingresado no figura activo en el padrón de estudiantes del IESTP Ramón Copaja'
      });
    }

    tipoFinal = 'ESTUDIANTE';
    carreraEstudiante = alumnoPadron.carrera;
  } else {
    // Usuario Externo / Ciudadano: prohibir usar dominio institucional del IESTP
    if (emailNorm.endsWith(DOMINIO_INSTITUCIONAL)) {
      return res.status(400).json({
        error: 'Los correos institucionales son exclusivos para estudiantes y personal del IESTP. Usa un correo personal.'
      });
    }
    if (password.length < 6) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    }
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: emailNorm,
    password,
    email_confirm: true,
    user_metadata: { nombres, apellidos, dni, telefono: telefono || null }
  });
  if (error) return res.status(400).json({ error: error.message });

  // Guardar clasificación (ESTUDIANTE o EXTERNO) en public.usuario
  await supabaseAdmin
    .from('usuario')
    .update({
      tipo_solicitante: tipoFinal,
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
    verificado_como: tipoFinal
  });
}));

// POST /api/auth/login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, password, tipo_acceso } = req.body;
  const emailNorm = (email || '').trim().toLowerCase();

  if (!emailNorm || !password) {
    return res.status(400).json({ error: 'Correo y contraseña son obligatorios' });
  }

  const { data, error } = await supabaseAdmin.auth.signInWithPassword({ email: emailNorm, password });
  if (error) return res.status(401).json({ error: 'Credenciales inválidas' });

  const { data: perfil } = await supabaseAdmin
    .from('usuario')
    .select(PERFIL_SELECT)
    .eq('id', data.user.id)
    .maybeSingle();

  if (!perfil) return res.status(403).json({ error: 'Perfil no encontrado' });
  if (!perfil.activo) return res.status(403).json({ error: 'Usuario inactivo' });

  const rolId = Number(perfil.rol_id);
  const canal = (tipo_acceso || '').toLowerCase();

  // Bloqueo estricto en el servidor según el canal de ingreso
  if (canal === 'interno' && rolId === 4) {
    return res.status(403).json({
      error: 'Acceso denegado: Esta cuenta no pertenece al personal administrativo interno.'
    });
  }
  if ((canal === 'estudiante' || canal === 'externo') && [1, 2, 3].includes(rolId)) {
    return res.status(403).json({
      error: 'Acceso denegado: El personal interno debe ingresar exclusivamente por la pestaña "Interno".'
    });
  }
  if (canal === 'estudiante' && (perfil.tipo_solicitante || '').toUpperCase() !== 'ESTUDIANTE') {
    return res.status(403).json({
      error: 'Esta cuenta está registrada como Usuario Externo. Ingresa por la pestaña "Externo".'
    });
  }
  if (canal === 'externo' && (perfil.tipo_solicitante || '').toUpperCase() === 'ESTUDIANTE') {
    return res.status(403).json({
      error: 'Esta cuenta está registrada como Estudiante IESTPRC. Ingresa por la pestaña "Estudiante".'
    });
  }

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