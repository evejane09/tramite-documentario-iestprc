import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { requireAuth } from '../middlewares/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
const DOMINIO_INSTITUCIONAL = '@iestpramoncopaja.edu.pe';
const REGEX_CORREO_ESTUDIANTE = /^[0-9]{8}@iestpramoncopaja\.edu\.pe$/;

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
    const correoEsperado = `${dni}${DOMINIO_INSTITUCIONAL}`;
    if (emailNorm !== correoEsperado) {
      return res.status(400).json({
        error: `El correo institucional del estudiante debe ser exactamente: ${correoEsperado}`
      });
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return res.status(400).json({
        error: 'La contraseña de estudiante debe tener mínimo 8 caracteres, incluyendo letras y números'
      });
    }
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
  if (canal === 'estudiante') {
    if ((perfil.tipo_solicitante || '').toUpperCase() !== 'ESTUDIANTE') {
      return res.status(403).json({
        error: 'Esta cuenta está registrada como Usuario Externo. Ingresa por la pestaña "Externo".'
      });
    }
    if (!REGEX_CORREO_ESTUDIANTE.test(emailNorm)) {
      return res.status(403).json({
        error: 'El correo del estudiante debe tener el formato DNI@iestpramoncopaja.edu.pe.'
      });
    }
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


// POST /api/auth/cambiar-password
router.post('/cambiar-password', requireAuth, asyncHandler(async (req, res) => {
  const { password_actual, password_nueva } = req.body;

  if (!password_actual || !password_nueva) {
    return res.status(400).json({ error: 'Debes ingresar tu contraseña actual y la nueva contraseña' });
  }
  if (password_nueva.length < 6) {
    return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 6 caracteres' });
  }
  if ((req.auth.perfil.tipo_solicitante || '').toUpperCase() === 'ESTUDIANTE') {
    if (password_nueva.length < 8 || !/[A-Za-z]/.test(password_nueva) || !/\d/.test(password_nueva)) {
      return res.status(400).json({
        error: 'Para estudiantes, la nueva contraseña debe tener mínimo 8 caracteres con letras y números'
      });
    }
  }

  // Verificar que la contraseña actual sea correcta
  const { error: checkErr } = await supabaseAdmin.auth.signInWithPassword({
    email: req.auth.perfil.email,
    password: password_actual
  });
  if (checkErr) {
    return res.status(401).json({ error: 'La contraseña actual ingresada es incorrecta' });
  }

  // Actualizar contraseña en Supabase Auth
  const { error: updateErr } = await supabaseAdmin.auth.admin.updateUserById(req.auth.user.id, {
    password: password_nueva
  });
  if (updateErr) {
    return res.status(400).json({ error: updateErr.message });
  }

  res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente' });
}));

export default router;