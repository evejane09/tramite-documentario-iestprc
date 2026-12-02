import 'dotenv/config';
import { supabaseAdmin } from '../src/config/supabase.js';

const users = [
  { email: 'admin@iestprc.edu.pe', password: 'Test1234!', nombres: 'Admin', apellidos: 'Sistema',       dni: '40000001', rol_id: 1, area_id: 1 },
  { email: 'maria@iestprc.edu.pe', password: 'Test1234!', nombres: 'Maria', apellidos: 'Quispe Ticona', dni: '40123456', rol_id: 2, area_id: 1 },
  { email: 'luis@iestprc.edu.pe',  password: 'Test1234!', nombres: 'Luis',  apellidos: 'Mamani Choque', dni: '41234567', rol_id: 3, area_id: 3 },
  { email: 'kevin@iestprc.edu.pe', password: 'Test1234!', nombres: 'Kevin', apellidos: 'Ticona Apaza',  dni: '73456789', rol_id: 4, area_id: null }
];

for (const u of users) {
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: u.email, password: u.password, email_confirm: true,
    user_metadata: { nombres: u.nombres, apellidos: u.apellidos, dni: u.dni }
  });

  if (error) {
    console.log(`[SKIP] ${u.email}: ${error.message}`);
    continue;
  }

  if (u.rol_id !== 4 || u.area_id !== null) {
    const { error: updErr } = await supabaseAdmin
      .from('usuario')
      .update({ rol_id: u.rol_id, area_id: u.area_id })
      .eq('id', data.user.id);
    if (updErr) { console.log(`[ERR] ${u.email}: ${updErr.message}`); continue; }
  }

  console.log(`[OK] ${u.email} -> rol=${u.rol_id}, area=${u.area_id ?? '-'}`);
}