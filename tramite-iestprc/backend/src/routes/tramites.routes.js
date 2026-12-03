import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middlewares/auth.js';
import { supabaseAdmin } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { callRpc } from '../utils/rpc.js';

const router = Router();
router.use(requireAuth);

const BUCKET = process.env.STORAGE_BUCKET || 'documentos';
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// POST /api/tramites
router.post('/', asyncHandler(async (req, res) => {
  const {
    asunto, descripcion, tipo = 'SOLICITUD',
    dni_remitente, nombre_remitente, email_remitente, telefono_remitente,
    area_destino_id, prioridad = 'MEDIA',
    programa_estudios, semestre
  } = req.body;

  if (!asunto || asunto.trim().length < 5) return res.status(400).json({ error: 'Asunto minimo 5 caracteres' });
  if (!dni_remitente || !/^\d{8}$/.test(dni_remitente)) return res.status(400).json({ error: 'DNI del remitente debe tener 8 digitos' });
  if (!nombre_remitente || nombre_remitente.trim().length < 3) return res.status(400).json({ error: 'Nombre del remitente obligatorio' });
  if (!area_destino_id) return res.status(400).json({ error: 'Area destino obligatoria' });

  const data = await callRpc(req.supabase, 'fn_crear_tramite', {
    p_asunto: asunto.trim(),
    p_descripcion: descripcion || null,
    p_tipo: tipo,
    p_dni_remitente: dni_remitente,
    p_nombre_remitente: nombre_remitente.trim(),
    p_email_remitente: email_remitente || null,
    p_telefono_remitente: telefono_remitente || null,
    p_area_destino_id: Number(area_destino_id),
    p_prioridad: prioridad,
    p_documentos: []
  });

  // Guardar columnas reales programa_estudios y semestre si fueron enviadas
  if (data?.id && (programa_estudios || semestre)) {
    await supabaseAdmin
      .from('tramite')
      .update({
        programa_estudios: programa_estudios || null,
        semestre: semestre || null
      })
      .eq('id', data.id);
  }

  res.status(201).json({
    ...data,
    programa_estudios: programa_estudios || null,
    semestre: semestre || null
  });
}));

// GET /api/tramites/mios
router.get('/mios', asyncHandler(async (req, res) => {
  const data = await callRpc(req.supabase, 'fn_mis_tramites', {});
  res.json(data);
}));

// GET /api/tramites/bandeja?estado=&area_id=&buscar=&limit=&offset=
router.get('/bandeja', asyncHandler(async (req, res) => {
  const { estado, area_id, buscar, limit = 50, offset = 0 } = req.query;
  const data = await callRpc(req.supabase, 'fn_bandeja_area', {
    p_estado: estado || null,
    p_area_id: area_id ? Number(area_id) : null,
    p_buscar: buscar || null,
    p_limit: Number(limit),
    p_offset: Number(offset)
  });
  res.json(data);
}));

// POST /api/tramites/:id/derivar
router.post('/:id/derivar', asyncHandler(async (req, res) => {
  const { area_destino_id, comentario, prioridad } = req.body;
  if (!area_destino_id) return res.status(400).json({ error: 'area_destino_id obligatorio' });

  const data = await callRpc(req.supabase, 'fn_derivar_tramite', {
    p_tramite_id: req.params.id,
    p_area_destino_id: Number(area_destino_id),
    p_comentario: comentario || null,
    p_prioridad: prioridad || null
  });
  res.json(data);
}));

// PATCH /api/tramites/:id/estado
router.patch('/:id/estado', asyncHandler(async (req, res) => {
  const { estado, comentario } = req.body;
  if (!estado) return res.status(400).json({ error: 'estado obligatorio' });

  const data = await callRpc(req.supabase, 'fn_cambiar_estado_tramite', {
    p_tramite_id: req.params.id,
    p_estado: estado,
    p_comentario: comentario || null
  });
  res.json(data);
}));

// GET /api/tramites/:id/documentos
router.get('/:id/documentos', asyncHandler(async (req, res) => {
  const { data: docs, error } = await req.supabase
    .from('documento')
    .select('id, nombre, tipo_mime, tamanio_bytes, storage_path, created_at')
    .eq('tramite_id', req.params.id)
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);

  const resultado = await Promise.all((docs || []).map(async (d) => {
    const { data: signed } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(d.storage_path, 3600);
    return {
      ...d,
      url: signed?.signedUrl || ''
    };
  }));

  res.json(resultado);
}));

// POST /api/tramites/:id/documentos (Si estaba OBSERVADO y sube el solicitante, pasa a EN_PROCESO)
router.post('/:id/documentos', upload.single('archivo'), asyncHandler(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'archivo requerido' });

  const idTramite = req.params.id;
  const safeName = req.file.originalname.replace(/[^\w.\-]/g, '_');
  const path = `tramites/${idTramite}/${Date.now()}_${safeName}`;

  const { error: upErr } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(path, req.file.buffer, { contentType: req.file.mimetype, upsert: false });
  if (upErr) throw new Error(`Storage: ${upErr.message}`);

  const data = await callRpc(req.supabase, 'fn_registrar_documento', {
    p_tramite_id: idTramite,
    p_nombre: req.file.originalname,
    p_storage_path: path,
    p_tipo_mime: req.file.mimetype,
    p_tamanio_bytes: req.file.size,
    p_hash_sha256: null
  });

  // Verificar si el trámite estaba OBSERVADO para subsanarlo automáticamente
  const { data: tramiteInfo } = await supabaseAdmin
    .from('tramite')
    .select('estado, area_destino_id')
    .eq('id', idTramite)
    .single();

  let subsanado = false;
  if (tramiteInfo && tramiteInfo.estado === 'OBSERVADO') {
    await supabaseAdmin
      .from('tramite')
      .update({
        estado: 'EN_PROCESO',
        fecha_actualizacion: new Date().toISOString()
      })
      .eq('id', idTramite);

    await supabaseAdmin.from('historial').insert({
      tramite_id: idTramite,
      usuario_id: req.auth?.perfil?.id || null,
      area_id: tramiteInfo.area_destino_id,
      accion: 'CAMBIO_ESTADO',
      estado_anterior: 'OBSERVADO',
      estado_nuevo: 'EN_PROCESO',
      comentario: `Subsanación presentada por el solicitante (archivo: ${req.file.originalname}).`
    });
    subsanado = true;
  }

  const { data: signed } = await supabaseAdmin.storage.from(BUCKET).createSignedUrl(path, 3600);
  res.status(201).json({ ...data, storage_path: path, url_temporal: signed?.signedUrl, subsanado });
}));

// GET /api/tramites/:id/historial
router.get('/:id/historial', asyncHandler(async (req, res) => {
  const data = await callRpc(req.supabase, 'fn_historial_tramite', { p_tramite_id: req.params.id });
  res.json(data);
}));

export default router;