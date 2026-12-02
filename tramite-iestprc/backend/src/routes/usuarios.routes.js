import express from 'express';
import { supabaseAdmin } from '../config/supabase.js';

const router = express.Router();

// Middleware para verificar que el usuario autenticado es Administrador (rol_id = 1)
async function verificarAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'Token no proporcionado' });

    const token = authHeader.split(' ')[1];
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !user) return res.status(401).json({ error: 'Token inválido o expirado' });

    const { data: perfil } = await supabaseAdmin
      .from('usuario')
      .select('id, rol_id, activo')
      .eq('id', user.id)
      .single();

    if (!perfil || Number(perfil.rol_id) !== 1 || !perfil.activo) {
      return res.status(403).json({ error: 'Acceso denegado. Se requiere rol de Administrador.' });
    }

    req.adminUser = perfil;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Error de autenticación' });
  }
}

router.use(verificarAdmin);

// 1. Listar todos los usuarios con su rol y área (GET /api/usuarios)
router.get('/', async (req, res) => {
  try {
    const { data, error } = await supabaseAdmin
      .from('usuario')
      .select(`
        id,
        rol_id,
        area_id,
        dni,
        nombres,
        apellidos,
        email,
        telefono,
        activo,
        created_at,
        rol:rol_id ( id, nombre ),
        area:area_id ( id, nombre, siglas )
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json(data || []);
  } catch (error) {
    console.error('Error al listar usuarios:', error);
    res.status(500).json({ error: 'Error al obtener la lista de usuarios' });
  }
});

// 2. Crear un usuario (POST /api/usuarios) - Si password está vacío, usa su DNI
router.post('/', async (req, res) => {
  const { email, password, nombres, apellidos, dni, telefono, rol_id, area_id } = req.body;

  if (!email || !nombres || !apellidos || !dni || !rol_id) {
    return res.status(400).json({ error: 'Faltan campos obligatorios (nombres, apellidos, DNI, correo y rol)' });
  }

  const dniLimpio = String(dni).trim();
  if (!/^[0-9]{8}$/.test(dniLimpio)) {
    return res.status(400).json({ error: 'El DNI debe tener exactamente 8 dígitos numéricos' });
  }

  // Si no se envía contraseña o es vacía, se asigna el DNI como contraseña por defecto
  const passwordFinal = (password && String(password).trim().length >= 6)
    ? String(password).trim()
    : dniLimpio;

  try {
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password: passwordFinal,
      email_confirm: true,
      user_metadata: {
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        dni: dniLimpio,
        telefono: telefono ? String(telefono).trim() : null
      }
    });

    if (authError) {
      return res.status(400).json({ error: authError.message });
    }

    const rolNumerico = parseInt(rol_id, 10);
    const areaNumerica = (rolNumerico === 4 || !area_id) ? null : parseInt(area_id, 10);

    const { error: dbError } = await supabaseAdmin
      .from('usuario')
      .upsert({
        id: authData.user.id,
        rol_id: rolNumerico,
        area_id: areaNumerica,
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        dni: dniLimpio,
        email: email.trim().toLowerCase(),
        telefono: telefono ? String(telefono).trim() : null,
        activo: true
      });

    if (dbError) throw dbError;

    return res.status(201).json({
      ok: true,
      mensaje: 'Usuario creado correctamente (contraseña asignada = DNI)',
      id: authData.user.id
    });
  } catch (error) {
    console.error('Error al crear usuario:', error);
    return res.status(500).json({ error: 'Error interno del servidor al crear el usuario' });
  }
});

// 3. Actualizar usuario (PUT /api/usuarios/:id) - Permite resetear clave a DNI opcionalmente
router.put('/:id', async (req, res) => {
  const { id } = req.params;
  const { nombres, apellidos, dni, telefono, rol_id, area_id, activo, password, resetear_a_dni } = req.body;

  try {
    const updatesDb = {};
    if (nombres !== undefined) updatesDb.nombres = nombres.trim();
    if (apellidos !== undefined) updatesDb.apellidos = apellidos.trim();
    if (dni !== undefined) {
      const dniLimpio = String(dni).trim();
      if (!/^[0-9]{8}$/.test(dniLimpio)) {
        return res.status(400).json({ error: 'El DNI debe tener 8 dígitos numéricos' });
      }
      updatesDb.dni = dniLimpio;
    }
    if (telefono !== undefined) updatesDb.telefono = telefono ? String(telefono).trim() : null;
    if (rol_id !== undefined) {
      const rolNum = parseInt(rol_id, 10);
      updatesDb.rol_id = rolNum;
      updatesDb.area_id = (rolNum === 4 || !area_id) ? null : parseInt(area_id, 10);
    } else if (area_id !== undefined) {
      updatesDb.area_id = area_id ? parseInt(area_id, 10) : null;
    }
    if (activo !== undefined) updatesDb.activo = Boolean(activo);

    const { error: dbError } = await supabaseAdmin
      .from('usuario')
      .update(updatesDb)
      .eq('id', id);

    if (dbError) throw dbError;

    // Si se pide resetear contraseña a DNI o se envió nueva contraseña
    if (resetear_a_dni && updatesDb.dni) {
      await supabaseAdmin.auth.admin.updateUserById(id, { password: updatesDb.dni });
    } else if (password && String(password).trim().length >= 6) {
      await supabaseAdmin.auth.admin.updateUserById(id, { password: String(password).trim() });
    }

    res.json({ ok: true, mensaje: 'Usuario actualizado correctamente' });
  } catch (error) {
    console.error('Error al actualizar usuario:', error);
    res.status(500).json({ error: 'Error interno al actualizar el usuario' });
  }
});

// 4. Activar / Desactivar usuario (PATCH /api/usuarios/:id/estado)
router.patch('/:id/estado', async (req, res) => {
  const { id } = req.params;
  const { activo } = req.body;

  try {
    const { error } = await supabaseAdmin
      .from('usuario')
      .update({ activo: Boolean(activo) })
      .eq('id', id);

    if (error) throw error;
    res.json({ ok: true, mensaje: activo ? 'Usuario activado' : 'Usuario desactivado' });
  } catch (error) {
    console.error('Error al cambiar estado de usuario:', error);
    res.status(500).json({ error: 'Error al cambiar estado del usuario' });
  }
});

export default router;