import { Router } from 'express';
import { supabaseAdmin } from '../config/supabase.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { callRpc } from '../utils/rpc.js';

const router = Router();

// --- RATE LIMITER EN MEMORIA ANTI-FUERZA BRUTA (SIN DEPENDENCIAS EXTERNAS) ---
const intentosPorIp = new Map();
const VENTANA_MS = 60 * 1000; // 1 minuto
const MAX_CONSULTAS_POR_MINUTO = 10;

// Limpieza periódica de IPs expiradas para evitar fuga de memoria
setInterval(() => {
  const ahora = Date.now();
  for (const [ip, registro] of intentosPorIp.entries()) {
    if (ahora - registro.inicio > VENTANA_MS) {
      intentosPorIp.delete(ip);
    }
  }
}, VENTANA_MS).unref();

function rateLimitConsultaPublica(req, res, next) {
  const ip =
    (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
    req.socket?.remoteAddress ||
    'desconocida';

  const ahora = Date.now();
  const registro = intentosPorIp.get(ip);

  if (!registro || ahora - registro.inicio > VENTANA_MS) {
    intentosPorIp.set(ip, { count: 1, inicio: ahora });
    return next();
  }

  registro.count += 1;
  if (registro.count > MAX_CONSULTAS_POR_MINUTO) {
    const segundosRestantes = Math.ceil((VENTANA_MS - (ahora - registro.inicio)) / 1000);
    return res.status(429).json({
      error: `Demasiadas consultas desde esta dirección. Intente nuevamente en ${segundosRestantes} segundos.`
    });
  }

  return next();
}

function enmascararNombre(nombreCompleto) {
  if (!nombreCompleto) return 'Solicitante verificado';
  return String(nombreCompleto)
    .trim()
    .split(/\s+/)
    .map((parte, idx) => (idx === 0 ? parte : `${parte[0]}${'*'.repeat(Math.max(parte.length - 1, 2))}`))
    .join(' ');
}

// GET /api/public/tramite/:codigo?dni=12345678
router.get('/tramite/:codigo', rateLimitConsultaPublica, asyncHandler(async (req, res) => {
  const codigoLimpio = String(req.params.codigo || '').trim().toUpperCase();
  const dniLimpio = String(req.query.dni || '').trim();

  // Validación estricta de formato antes de consultar PostgreSQL
  if (!/^TRM-\d{4}-\d{6}$/.test(codigoLimpio)) {
    return res.status(400).json({ error: 'Formato de código inválido (Ejemplo: TRM-2026-000001).' });
  }
  if (!/^\d{8}$/.test(dniLimpio)) {
    return res.status(400).json({ error: 'El DNI debe tener exactamente 8 dígitos numéricos.' });
  }

  const data = await callRpc(supabaseAdmin, 'fn_consultar_tramite_publico', {
    p_codigo: codigoLimpio,
    p_dni: dniLimpio
  });

  // Mensaje uniforme para evitar enumeración de códigos existentes vs DNIs
  if (!data || data.encontrado === false) {
    return res.status(404).json({ error: 'No se encontró ningún expediente con los datos ingresados.' });
  }

  const raw = data.tramite || data;
  const historialRaw = Array.isArray(data.historial)
    ? data.historial
    : (Array.isArray(raw.historial) ? raw.historial : []);

  // Minimización de datos: solo se expone trazabilidad pública sin datos sensibles ni enlaces a PDFs
  const respuestaSegura = {
    encontrado: true,
    tramite: {
      codigo: raw.codigo || codigoLimpio,
      solicitante: enmascararNombre(raw.nombre_remitente || raw.solicitante),
      asunto: raw.asunto || '-',
      estado: raw.estado || raw.estado_actual || 'REGISTRADO',
      area_actual: raw.area_actual || raw.area_destino || 'Mesa de Partes',
      fecha_registro: raw.fecha_registro || raw.created_at,
      observacion: raw.observacion || null
    },
    historial: historialRaw.map((h) => ({
      accion: h.accion || 'MOVIMIENTO',
      estado_nuevo: h.estado_nuevo || null,
      comentario: h.comentario || '',
      area: h.area || 'Mesa de Partes',
      fecha: h.fecha || h.created_at
    }))
  };

  res.json(respuestaSegura);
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