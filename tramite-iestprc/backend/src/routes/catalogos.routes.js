import { Router } from 'express';
import { requireAuth, requireRol } from '../middlewares/auth.js';
import { supabaseAdmin } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(requireAuth);

// --- ÁREAS ---
router.get('/areas', asyncHandler(async (_req, res) => {
  const { data, error } = await supabaseAdmin
    .from('area')
    .select('id, nombre, siglas, descripcion, activo')
    .order('id', { ascending: true });

  if (error) throw new Error(error.message);
  res.json(data || []);
}));

router.post('/areas', requireRol(1), asyncHandler(async (req, res) => {
  const { siglas, nombre, descripcion } = req.body;
  if (!siglas || !nombre) return res.status(400).json({ error: 'Siglas y nombre son obligatorios' });

  const { data, error } = await supabaseAdmin
    .from('area')
    .insert({ siglas: siglas.trim().toUpperCase(), nombre: nombre.trim(), descripcion: descripcion?.trim() || null, activo: true })
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  await supabaseAdmin.from('auditoria_logs').insert({
    modulo: 'OFICINAS',
    accion: 'CREAR_AREA',
    entidad_id: data.siglas,
    detalle: `Oficina creada: ${data.nombre} (${data.siglas})`,
    usuario_id: req.auth?.perfil?.id,
    usuario_nombre: `${req.auth?.perfil?.nombres || ''} ${req.auth?.perfil?.apellidos || ''}`.trim()
  });

  res.status(201).json(data);
}));

router.put('/areas/:id', requireRol(1), asyncHandler(async (req, res) => {
  const { siglas, nombre, descripcion, activo } = req.body;
  const updates = {};
  if (siglas !== undefined) updates.siglas = siglas.trim().toUpperCase();
  if (nombre !== undefined) updates.nombre = nombre.trim();
  if (descripcion !== undefined) updates.descripcion = descripcion?.trim() || null;
  if (activo !== undefined) updates.activo = Boolean(activo);

  const { data, error } = await supabaseAdmin
    .from('area')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  await supabaseAdmin.from('auditoria_logs').insert({
    modulo: 'OFICINAS',
    accion: 'EDITAR_AREA',
    entidad_id: data.siglas,
    detalle: `Oficina actualizada: ${data.nombre}`,
    usuario_id: req.auth?.perfil?.id,
    usuario_nombre: `${req.auth?.perfil?.nombres || ''} ${req.auth?.perfil?.apellidos || ''}`.trim()
  });

  res.json(data);
}));

// --- ROLES ---
router.get('/roles', asyncHandler(async (_req, res) => {
  const { data, error } = await supabaseAdmin.from('rol').select('id, nombre').order('id');
  if (error) throw new Error(error.message);
  res.json(data || []);
}));

// --- TUPA ---
router.get('/tupa', asyncHandler(async (_req, res) => {
  const { data, error } = await supabaseAdmin
    .from('tupa')
    .select('*')
    .order('id', { ascending: true });

  if (error) throw new Error(error.message);
  res.json(data || []);
}));

router.post('/tupa', requireRol(1), asyncHandler(async (req, res) => {
  const { codigo, categoria, denominacion, requisitos, plazo_dias, autoridad_resuelve, costo_soles } = req.body;
  if (!codigo || !denominacion || !requisitos) {
    return res.status(400).json({ error: 'Código, denominación y requisitos son obligatorios' });
  }

  const { data, error } = await supabaseAdmin
    .from('tupa')
    .insert({
      codigo: String(codigo).trim(),
      categoria: (categoria || 'General').trim(),
      denominacion: denominacion.trim(),
      requisitos: requisitos.trim(),
      plazo_dias: (plazo_dias || '2 días hábiles').trim(),
      autoridad_resuelve: (autoridad_resuelve || 'Secretaría Académica').trim(),
      costo_soles: Number(costo_soles || 0),
      activo: true
    })
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  await supabaseAdmin.from('auditoria_logs').insert({
    modulo: 'TUPA',
    accion: 'CREAR_TUPA',
    entidad_id: data.codigo,
    detalle: `Procedimiento TUPA agregado: ${data.codigo} - ${data.denominacion} (S/ ${data.costo_soles})`,
    usuario_id: req.auth?.perfil?.id,
    usuario_nombre: `${req.auth?.perfil?.nombres || ''} ${req.auth?.perfil?.apellidos || ''}`.trim()
  });

  res.status(201).json(data);
}));

router.put('/tupa/:id', requireRol(1), asyncHandler(async (req, res) => {
  const { codigo, categoria, denominacion, requisitos, plazo_dias, autoridad_resuelve, costo_soles, activo } = req.body;
  const updates = {};
  if (codigo !== undefined) updates.codigo = String(codigo).trim();
  if (categoria !== undefined) updates.categoria = categoria.trim();
  if (denominacion !== undefined) updates.denominacion = denominacion.trim();
  if (requisitos !== undefined) updates.requisitos = requisitos.trim();
  if (plazo_dias !== undefined) updates.plazo_dias = plazo_dias.trim();
  if (autoridad_resuelve !== undefined) updates.autoridad_resuelve = autoridad_resuelve.trim();
  if (costo_soles !== undefined) updates.costo_soles = Number(costo_soles);
  if (activo !== undefined) updates.activo = Boolean(activo);

  const { data, error } = await supabaseAdmin
    .from('tupa')
    .update(updates)
    .eq('id', req.params.id)
    .select()
    .single();

  if (error) return res.status(400).json({ error: error.message });

  await supabaseAdmin.from('auditoria_logs').insert({
    modulo: 'TUPA',
    accion: 'EDITAR_TUPA',
    entidad_id: data.codigo,
    detalle: `Procedimiento TUPA modificado: ${data.codigo} - ${data.denominacion}`,
    usuario_id: req.auth?.perfil?.id,
    usuario_nombre: `${req.auth?.perfil?.nombres || ''} ${req.auth?.perfil?.apellidos || ''}`.trim()
  });

  res.json(data);
}));

// --- AUDITORÍA ---
router.get('/auditoria', requireRol(1), asyncHandler(async (req, res) => {
  const { limit = 200 } = req.query;
  const { data, error } = await supabaseAdmin
    .from('auditoria_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(Number(limit));

  if (error) throw new Error(error.message);
  res.json(data || []);
}));

export default router;