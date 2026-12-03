import { supabaseAdmin, supabaseForToken } from '../config/supabase.js';

const PERFIL_SELECT = `
  id, nombres, apellidos, dni, email, telefono, rol_id, area_id, activo,
  tipo_solicitante, carrera,
  rol:rol(id, nombre),
  area:area(id, nombre, siglas)
`;

export async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Token requerido' });

    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: 'Token invalido o expirado' });

    const { data: perfil, error: perfilErr } = await supabaseAdmin
      .from('usuario')
      .select(PERFIL_SELECT)
      .eq('id', user.id)
      .maybeSingle();

    if (perfilErr) throw new Error(perfilErr.message);
    if (!perfil) return res.status(403).json({ error: 'Perfil de usuario no encontrado' });
    if (!perfil.activo) return res.status(403).json({ error: 'Usuario inactivo' });

    req.auth = { user, token, perfil };
    req.supabase = supabaseForToken(token);
    next();
  } catch (e) {
    next(e);
  }
}

export function requireRol(...rolesPermitidos) {
  return (req, res, next) => {
    const rolId = req.auth?.perfil?.rol_id;
    if (!rolId) return res.status(403).json({ error: 'Sin rol asignado' });
    if (!rolesPermitidos.includes(rolId)) {
      return res.status(403).json({ error: 'No tiene permiso para esta accion' });
    }
    next();
  };
}