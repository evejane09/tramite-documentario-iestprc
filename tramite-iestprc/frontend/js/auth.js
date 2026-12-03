// Función global de protección de rutas usada por panel-admin.html, panel-area.html y panel-solicitante.html
function protegerRuta(rolesPermitidos = []) {
  const token = localStorage.getItem('token');
  const userStr = localStorage.getItem('user');

  if (!token || !userStr) {
    window.location.href = 'login.html';
    return null;
  }

  try {
    const user = JSON.parse(userStr);
    const rolId = Number(user.rol_id);

    if (rolesPermitidos.length > 0 && !rolesPermitidos.includes(rolId)) {
      redirigirSegunRol(rolId);
      return null;
    }

    return user;
  } catch (e) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    window.location.href = 'login.html';
    return null;
  }
}

function redirigirSegunRol(rolId) {
  const rol = Number(rolId);
  if (rol === 1) {
    window.location.href = 'panel-admin.html';
  } else if (rol === 2 || rol === 3) {
    window.location.href = 'panel-area.html';
  } else {
    window.location.href = 'panel-solicitante.html';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const DOMINIO_IESTP = '@iestpramoncopaja.edu.pe';

  // 1. Cambio visual de pestañas: Estudiante | Externo | Interno
  const tabButtons = document.querySelectorAll('.role-tab-btn');
  const tipoInput = document.getElementById('tipoUsuarioSeleccionado');
  const badgeTipo = document.getElementById('badgeTipoAcceso');
  const subtitulo = document.getElementById('subtituloAcceso');
  const labelEmail = document.getElementById('labelEmail');
  const inputEmail = document.getElementById('email');
  const bloqueRegistroExterno = document.getElementById('bloqueRegistroExterno');
  const bloqueNotaEstudiante = document.getElementById('bloqueNotaEstudiante');

  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      tabButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const tipo = btn.dataset.tipo;
      if (tipoInput) tipoInput.value = tipo;

      const errorDiv = document.getElementById('errorMsg');
      if (errorDiv) errorDiv.textContent = '';

      if (tipo === 'estudiante') {
        badgeTipo.innerHTML = '<i class="fa-solid fa-user-graduate"></i> Acceso Estudiantes · Mesa de Partes';
        subtitulo.textContent = 'Ingresa con tu correo institucional (@iestpramoncopaja.edu.pe)';
        labelEmail.textContent = 'Correo Institucional';
        inputEmail.placeholder = 'estudiante@iestpramoncopaja.edu.pe';
        bloqueRegistroExterno?.classList.remove('d-none');
        bloqueNotaEstudiante?.classList.remove('d-none');
      } else if (tipo === 'externo') {
        badgeTipo.innerHTML = '<i class="fa-solid fa-user-tie"></i> Usuario Externo / Ciudadano';
        subtitulo.textContent = 'Ingresa con tu correo personal registrado o crea una cuenta nueva';
        labelEmail.textContent = 'Correo Electrónico Personal';
        inputEmail.placeholder = 'ciudadano@gmail.com';
        bloqueRegistroExterno?.classList.remove('d-none');
        bloqueNotaEstudiante?.classList.add('d-none');
      } else if (tipo === 'interno') {
        badgeTipo.innerHTML = '<i class="fa-solid fa-building-shield"></i> Personal Administrativo y Oficinas';
        subtitulo.textContent = 'Acceso exclusivo para Mesa de Partes, Jefes de Área y Admin';
        labelEmail.textContent = 'Correo Institucional';
        inputEmail.placeholder = 'usuario@iestpramoncopaja.edu.pe';
        bloqueRegistroExterno?.classList.add('d-none');
        bloqueNotaEstudiante?.classList.add('d-none');
      }
    });
  });

  // 2. Mostrar / Ocultar contraseña
  const toggleBtn = document.getElementById('togglePasswordBtn');
  const passInput = document.getElementById('password');
  const toggleIcon = document.getElementById('togglePasswordIcon');

  toggleBtn?.addEventListener('click', () => {
    passInput.removeAttribute('readonly');
    const isPassword = passInput.getAttribute('type') === 'password';
    passInput.setAttribute('type', isPassword ? 'text' : 'password');
    toggleIcon.className = isPassword ? 'fa-regular fa-eye-slash' : 'fa-regular fa-eye';
  });

  // 3. Inicio de sesión (POST /api/auth/login)
  const loginForm = document.getElementById('loginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const email = document.getElementById('email').value.trim().toLowerCase();
      const password = document.getElementById('password').value;
      const tipoSeleccionado = document.getElementById('tipoUsuarioSeleccionado')?.value || 'estudiante';
      const errorDiv = document.getElementById('errorMsg');
      const btn = document.getElementById('btnLogin');

      try {
        // Validación rápida de dominio antes de consultar al servidor
        if ((tipoSeleccionado === 'estudiante' || tipoSeleccionado === 'interno') && !email.endsWith(DOMINIO_IESTP)) {
          throw new Error(`Debes ingresar con un correo institucional (${DOMINIO_IESTP}).`);
        }
        if (tipoSeleccionado === 'externo' && email.endsWith(DOMINIO_IESTP)) {
          throw new Error('Los correos institucionales no pueden ingresar como Usuario Externo.');
        }

        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Ingresando...';
        btn.disabled = true;
        errorDiv.textContent = '';

        const res = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            tipo_acceso: tipoSeleccionado
          })
        });

        const rolId = Number(res.user?.rol_id);

        localStorage.setItem('token', res.access_token);
        localStorage.setItem('user', JSON.stringify(res.user));

        redirigirSegunRol(rolId);
      } catch (error) {
        errorDiv.textContent = error.message;
      } finally {
        btn.innerHTML = 'Ingresar al Sistema <i class="fa-solid fa-arrow-right ms-1"></i>';
        btn.disabled = false;
      }
    });
  }

  // 4. Registro de nueva cuenta (Estudiante vs Externo -> POST /api/auth/register + auto-login)
  const registerForm = document.getElementById('registerForm');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();

      const nombres = document.getElementById('regNombres').value.trim();
      const apellidos = document.getElementById('regApellidos').value.trim();
      const dni = document.getElementById('regDni').value.trim();
      const telefono = document.getElementById('regTelefono').value.trim();
      const email = document.getElementById('regEmail').value.trim().toLowerCase();
      const password = document.getElementById('regPassword').value;
      const tipoSeleccionado = (document.getElementById('tipoUsuarioSeleccionado')?.value || 'externo').toUpperCase();
      const tipoSolicitante = tipoSeleccionado === 'ESTUDIANTE' ? 'ESTUDIANTE' : 'EXTERNO';
      const regError = document.getElementById('regErrorMsg');
      const btnReg = document.getElementById('btnRegister');

      if (!/^[0-9]{8}$/.test(dni)) {
        regError.textContent = 'El DNI debe tener exactamente 8 dígitos numéricos.';
        regError.classList.remove('d-none');
        return;
      }

      if (tipoSolicitante === 'ESTUDIANTE') {
        if (!email.endsWith(DOMINIO_IESTP)) {
          regError.textContent = `Para registrarte como Estudiante usa tu correo institucional (${DOMINIO_IESTP}).`;
          regError.classList.remove('d-none');
          return;
        }
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          regError.textContent = 'La contraseña de Estudiante requiere mínimo 8 caracteres con letras y números.';
          regError.classList.remove('d-none');
          return;
        }
      } else if (email.endsWith(DOMINIO_IESTP)) {
        regError.textContent = 'Los correos institucionales solo se usan en la pestaña "Estudiante".';
        regError.classList.remove('d-none');
        return;
      }

      try {
        btnReg.disabled = true;
        btnReg.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Creando cuenta...';
        regError.classList.add('d-none');

        await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            nombres,
            apellidos,
            dni,
            telefono: telefono || null,
            email,
            password,
            tipo_solicitante: tipoSolicitante
          })
        });

        const loginRes = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({
            email,
            password,
            tipo_acceso: tipoSolicitante.toLowerCase()
          })
        });

        localStorage.setItem('token', loginRes.access_token);
        localStorage.setItem('user', JSON.stringify(loginRes.user));

        window.location.href = 'panel-solicitante.html';
      } catch (error) {
        regError.textContent = error.message;
        regError.classList.remove('d-none');
      } finally {
        btnReg.disabled = false;
        btnReg.innerHTML = '<i class="fa-solid fa-check me-1"></i> Registrarme e Ingresar';
      }
    });
  }

  // 5. Logout global
  const btnLogout = document.getElementById('btnLogout');
  if (btnLogout) {
    btnLogout.addEventListener('click', (e) => {
      e.preventDefault();
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = 'login.html';
    });
  }
});