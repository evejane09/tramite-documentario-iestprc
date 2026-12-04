const usuarioAdmin = protegerRuta([1]);
let tramitesAdminCache = [];
let usuariosCache = [];
let areasCache = [];
let tupaCache = [];
let auditoriaCache = [];
let tramiteAdminActual = null;
let seccionActiva = 'bandeja';

document.addEventListener('DOMContentLoaded', async () => {
  if (!usuarioAdmin) return;

  const nombreCompleto = `${usuarioAdmin.nombres || ''} ${usuarioAdmin.apellidos || ''}`.trim() || usuarioAdmin.email;
  document.getElementById('adminNameSide').textContent = nombreCompleto;
  document.getElementById('adminNameTop').textContent = usuarioAdmin.nombres || nombreCompleto;

  // Menú móvil
  const sidebarAdmin = document.getElementById('sidebarAdmin');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const cerrarMenuMovil = () => {
    sidebarAdmin?.classList.remove('show');
    sidebarBackdrop?.classList.remove('show');
  };
  document.getElementById('btnAbrirSidebar')?.addEventListener('click', () => {
    sidebarAdmin?.classList.add('show');
    sidebarBackdrop?.classList.add('show');
  });
  document.getElementById('btnCerrarSidebar')?.addEventListener('click', cerrarMenuMovil);
  sidebarBackdrop?.addEventListener('click', cerrarMenuMovil);

  // Toast
  const toastEl = document.getElementById('adminToast');
  const adminToast = toastEl ? new bootstrap.Toast(toastEl, { delay: 3200 }) : null;
  function notificar(msg, tipo = 'success') {
    if (!toastEl || !adminToast) return alert(msg);
    toastEl.className = `toast align-items-center border-0 shadow-lg text-bg-${tipo === 'error' ? 'danger' : 'primary'}`;
    document.getElementById('adminToastMsg').innerHTML = `<i class="fa-solid ${tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} me-2"></i>${msg}`;
    adminToast.show();
  }

  // Modales
  const modalNuevoTramiteAdmin = new bootstrap.Modal(document.getElementById('modalNuevoTramiteAdmin'));
  const modalUsuario = new bootstrap.Modal(document.getElementById('modalUsuario'));
  const modalArea = new bootstrap.Modal(document.getElementById('modalArea'));
  const modalTupa = new bootstrap.Modal(document.getElementById('modalTupa'));
  const modalDetalleAdmin = new bootstrap.Modal(document.getElementById('modalDetalleAdmin'));
  const modalDerivarAdmin = new bootstrap.Modal(document.getElementById('modalDerivarAdmin'));
  const modalAtenderAdmin = new bootstrap.Modal(document.getElementById('modalAtenderAdmin'));

  // Navegación entre secciones
  const links = {
    bandeja: document.getElementById('menuBandeja'),
    usuarios: document.getElementById('menuUsuarios'),
    areas: document.getElementById('menuAreas'),
    tupa: document.getElementById('menuTupa'),
    auditoria: document.getElementById('menuAuditoria')
  };
  const secciones = {
    bandeja: document.getElementById('secBandeja'),
    usuarios: document.getElementById('secUsuarios'),
    areas: document.getElementById('secAreas'),
    tupa: document.getElementById('secTupa'),
    auditoria: document.getElementById('secAuditoria')
  };

  function cambiarSeccion(nombre) {
    seccionActiva = nombre;
    Object.values(links).forEach(l => l?.classList.remove('active'));
    Object.values(secciones).forEach(s => s?.classList.add('d-none'));
    links[nombre]?.classList.add('active');
    secciones[nombre]?.classList.remove('d-none');
    cerrarMenuMovil();

    const titulos = {
      bandeja: ['Bandeja Global de Expedientes', 'Supervisión general de trámites, oficinas y plazos de atención.'],
      usuarios: ['Gestión de Usuarios y Roles', 'Administración de cuentas institucionales y permisos por oficina.'],
      areas: ['Oficinas y Unidades Orgánicas', 'Configuración de áreas receptoras del instituto.'],
      tupa: ['Procedimientos TUPA Oficiales', 'Texto Único de Procedimientos Administrativos del IESTP Ramón Copaja.'],
      auditoria: ['Auditoría del Sistema', 'Bitácora de trazabilidad y seguridad de operaciones.']
    };
    document.getElementById('pageTitle').textContent = titulos[nombre][0];
    document.getElementById('pageSubtitle').textContent = titulos[nombre][1];

    if (nombre === 'auditoria' || nombre === 'usuarios') {
      aplicarFiltrosGlobales();
    }
  }

  links.bandeja?.addEventListener('click', (e) => { e.preventDefault(); cambiarSeccion('bandeja'); });
  links.usuarios?.addEventListener('click', (e) => { e.preventDefault(); cambiarSeccion('usuarios'); });
  links.areas?.addEventListener('click', (e) => { e.preventDefault(); cambiarSeccion('areas'); });
  links.tupa?.addEventListener('click', (e) => { e.preventDefault(); cambiarSeccion('tupa'); });
  links.auditoria?.addEventListener('click', (e) => { e.preventDefault(); cambiarSeccion('auditoria'); });

  // Nuevo Trámite Admin
  const abrirNuevoTramiteAdmin = () => {
    cerrarMenuMovil();
    document.getElementById('formNuevoTramiteAdmin').reset();
    modalNuevoTramiteAdmin.show();
  };
  document.getElementById('btnAbrirNuevoTramiteAdmin')?.addEventListener('click', abrirNuevoTramiteAdmin);
  document.getElementById('menuNuevoTramiteAdmin')?.addEventListener('click', (e) => { e.preventDefault(); abrirNuevoTramiteAdmin(); });

  document.getElementById('btnAutocompletarInternoAdmin')?.addEventListener('click', () => {
    document.getElementById('adminTramiteDni').value = usuarioAdmin.dni || '';
    document.getElementById('adminTramiteNombre').value = nombreCompleto;
    document.getElementById('adminTramiteEmail').value = usuarioAdmin.email || '';
    document.getElementById('adminTramiteTelefono').value = usuarioAdmin.telefono || '';
    document.getElementById('adminTramiteTipo').value = 'MEMORANDUM';
  });

  document.getElementById('formNuevoTramiteAdmin')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dni = document.getElementById('adminTramiteDni').value.trim();
    if (!/^[0-9]{8}$/.test(dni)) return notificar('El DNI debe tener 8 dígitos.', 'error');

    const archivo = document.getElementById('adminTramiteArchivo')?.files?.[0] || null;
    const payload = {
      dni_remitente: dni,
      nombre_remitente: document.getElementById('adminTramiteNombre').value.trim(),
      email_remitente: document.getElementById('adminTramiteEmail').value.trim() || null,
      telefono_remitente: document.getElementById('adminTramiteTelefono').value.trim() || null,
      tipo: document.getElementById('adminTramiteTipo').value,
      area_destino_id: Number(document.getElementById('adminTramiteDestino').value),
      prioridad: document.getElementById('adminTramitePrioridad').value,
      asunto: document.getElementById('adminTramiteAsunto').value.trim(),
      descripcion: document.getElementById('adminTramiteDescripcion').value.trim() || null
    };

    const btn = document.getElementById('btnGuardarNuevoTramiteAdmin');
    try {
      btn.disabled = true;
      const resTramite = await apiFetch('/tramites', { method: 'POST', body: JSON.stringify(payload) });

      if (archivo && resTramite?.id) {
        const token = localStorage.getItem('token');
        const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
        const formData = new FormData();
        formData.append('archivo', archivo);
        await fetch(`${baseUrl}/tramites/${resTramite.id}/documentos`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
      }

      modalNuevoTramiteAdmin.hide();
      cambiarSeccion('bandeja');
      notificar(`¡Expediente registrado! Código: ${resTramite.codigo}`);
      await cargarTodoAdmin();
    } catch (err) {
      notificar(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Buscador global y filtros
  document.getElementById('buscadorGlobal')?.addEventListener('input', aplicarFiltrosGlobales);
  document.getElementById('filtroEstadoTramite')?.addEventListener('change', aplicarFiltrosGlobales);
  document.getElementById('filtroAreaTramite')?.addEventListener('change', aplicarFiltrosGlobales);
  document.getElementById('filtroEstadoUsuario')?.addEventListener('change', aplicarFiltrosGlobales);
  document.getElementById('filtroRolUsuario')?.addEventListener('change', aplicarFiltrosGlobales);
  document.getElementById('filtroModuloAuditoria')?.addEventListener('change', aplicarFiltrosGlobales);

  function normalizarTexto(txt) {
    return (txt || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase()
      .trim();
  }

  function filtrarListaUsuarios(lista) {
    const q = (document.getElementById('buscadorGlobal')?.value || '').toLowerCase();
    const rol = document.getElementById('filtroRolUsuario')?.value || '';
    const est = document.getElementById('filtroEstadoUsuario')?.value || '';

    return lista.filter(u => {
      const matchTexto = `${u.nombres || ''} ${u.apellidos || ''}`.toLowerCase().includes(q) ||
                         (u.dni || '').includes(q) ||
                         (u.email || '').toLowerCase().includes(q);
      const matchRol = !rol || String(u.rol_id) === rol;
      const matchEstado = !est ||
                          (est === 'ACTIVO' && u.activo !== false) ||
                          (est === 'INACTIVO' && u.activo === false);
      return matchTexto && matchRol && matchEstado;
    });
  }

  window.aplicarFiltrosGlobales = function () {
    const q = (document.getElementById('buscadorGlobal')?.value || '').toLowerCase();

    if (seccionActiva === 'bandeja') {
      const est = document.getElementById('filtroEstadoTramite')?.value || '';
      const areaId = document.getElementById('filtroAreaTramite')?.value || '';
      renderizarTablaTramitesAdmin(tramitesAdminCache.filter(t =>
        ((t.codigo || '').toLowerCase().includes(q) || (t.nombre_remitente || '').toLowerCase().includes(q) || (t.dni_remitente || '').includes(q) || (t.asunto || '').toLowerCase().includes(q)) &&
        (!est || t.estado === est) &&
        (!areaId || String(t.area_destino_id) === areaId)
      ));
    } else if (seccionActiva === 'usuarios') {
      renderizarTablaUsuarios(filtrarListaUsuarios(usuariosCache));
    } else if (seccionActiva === 'areas') {
      renderizarTablaAreas(areasCache.filter(a =>
        (a.nombre || '').toLowerCase().includes(q) || (a.siglas || '').toLowerCase().includes(q)
      ));
    } else if (seccionActiva === 'tupa') {
      renderizarTablaTupa(tupaCache.filter(t =>
        (t.codigo || '').toLowerCase().includes(q) ||
        (t.denominacion || '').toLowerCase().includes(q) ||
        (t.categoria || '').toLowerCase().includes(q)
      ));
    } else if (seccionActiva === 'auditoria') {
      const mod = normalizarTexto(document.getElementById('filtroModuloAuditoria')?.value || '');
      renderizarTablaAuditoria(auditoriaCache.filter(l =>
        (!mod || normalizarTexto(l.modulo) === mod) &&
        ((l.entidad_id || '').toLowerCase().includes(q) || (l.detalle || '').toLowerCase().includes(q) || (l.usuario_nombre || '').toLowerCase().includes(q))
      ));
    }
  };

  // --- CRUD USUARIOS ---
  function autocompletarCorreoEstudiante() {
    const id = document.getElementById('usuarioId')?.value;
    const rolVal = document.getElementById('usuarioRol')?.value;
    const tipoSol = document.getElementById('usuarioTipoSolicitante')?.value;
    const dniVal = (document.getElementById('usuarioDni')?.value || '').trim();
    const emailInput = document.getElementById('usuarioEmail');

    if (!id && emailInput && rolVal === '4' && tipoSol === 'ESTUDIANTE') {
      if (/^[0-9]{8}$/.test(dniVal)) {
        emailInput.value = `${dniVal}@iestpramoncopaja.edu.pe`;
      }
      emailInput.placeholder = '75412478@iestpramoncopaja.edu.pe';
    } else if (!id && emailInput) {
      emailInput.placeholder = rolVal === '4' ? 'ciudadano@gmail.com' : 'usuario@iestpramoncopaja.edu.pe';
    }
  }

  function actualizarVisibilidadCamposRol(rolVal) {
    const grupoArea = document.getElementById('grupoAreaUsuario');
    const grupoTipoSol = document.getElementById('grupoTipoSolicitante');
    const esSolicitante = String(rolVal) === '4';

    if (esSolicitante) {
      grupoArea?.classList.add('d-none');
      document.getElementById('usuarioArea').value = '';
      grupoTipoSol?.classList.remove('d-none');
    } else {
      grupoArea?.classList.remove('d-none');
      grupoTipoSol?.classList.add('d-none');
    }
    autocompletarCorreoEstudiante();
  }

  document.getElementById('usuarioDni')?.addEventListener('input', autocompletarCorreoEstudiante);

  document.getElementById('usuarioRol')?.addEventListener('change', (e) => {
    actualizarVisibilidadCamposRol(e.target.value);
  });

  document.getElementById('usuarioTipoSolicitante')?.addEventListener('change', (e) => {
    const selCarrera = document.getElementById('usuarioCarrera');
    if (selCarrera && e.target.value !== 'ESTUDIANTE') {
      selCarrera.value = '';
    }
    autocompletarCorreoEstudiante();
  });

  document.getElementById('btnNuevoUsuario')?.addEventListener('click', () => {
    document.getElementById('formUsuario').reset();
    document.getElementById('usuarioId').value = '';
    document.getElementById('usuarioEmail').disabled = false;
    document.getElementById('modalUsuarioTitle').innerHTML = '<i class="fa-solid fa-user-plus me-2"></i> Nuevo Usuario';
    document.getElementById('infoClaveDni').classList.remove('d-none');
    document.getElementById('grupoResetDni').classList.add('d-none');
    actualizarVisibilidadCamposRol(document.getElementById('usuarioRol').value);
    modalUsuario.show();
  });

  window.editarUsuario = (userJson) => {
    const u = JSON.parse(decodeURIComponent(userJson));
    document.getElementById('usuarioId').value = u.id;
    document.getElementById('usuarioNombres').value = u.nombres || '';
    document.getElementById('usuarioApellidos').value = u.apellidos || '';
    document.getElementById('usuarioDni').value = u.dni || '';
    document.getElementById('usuarioTelefono').value = u.telefono || '';
    document.getElementById('usuarioEmail').value = u.email || '';
    document.getElementById('usuarioEmail').disabled = true;
    document.getElementById('usuarioRol').value = String(u.rol_id || 3);
    document.getElementById('usuarioArea').value = u.area_id ? String(u.area_id) : '';
    if (document.getElementById('usuarioTipoSolicitante')) {
      document.getElementById('usuarioTipoSolicitante').value = (u.tipo_solicitante || 'ESTUDIANTE').toUpperCase();
    }
    if (document.getElementById('usuarioCarrera')) {
      const car = (u.carrera || '').toLowerCase().includes('arquitectura de plataformas') ? 'APSTI' : (u.carrera || '');
      document.getElementById('usuarioCarrera').value = car;
    }
    actualizarVisibilidadCamposRol(u.rol_id || 3);
    document.getElementById('modalUsuarioTitle').innerHTML = '<i class="fa-solid fa-user-pen me-2"></i> Editar Usuario';
    document.getElementById('infoClaveDni').classList.add('d-none');
    document.getElementById('grupoResetDni').classList.remove('d-none');
    document.getElementById('checkResetDni').checked = false;
    modalUsuario.show();
  };

  document.getElementById('formUsuario')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('usuarioId').value;
    const dni = document.getElementById('usuarioDni').value.trim();
    if (!/^[0-9]{8}$/.test(dni)) return notificar('El DNI debe tener 8 dígitos.', 'error');

    const rolId = Number(document.getElementById('usuarioRol').value);
    const areaVal = document.getElementById('usuarioArea').value;
    const emailVal = document.getElementById('usuarioEmail').value.trim().toLowerCase();
    const tipoSolicitante = rolId === 4
      ? (document.getElementById('usuarioTipoSolicitante')?.value || 'ESTUDIANTE')
      : 'EXTERNO';
    const carrera = (rolId === 4 && tipoSolicitante === 'ESTUDIANTE')
      ? (document.getElementById('usuarioCarrera')?.value || null)
      : null;

    if (!id && rolId === 4 && tipoSolicitante === 'ESTUDIANTE') {
      const correoEsperado = `${dni}@iestpramoncopaja.edu.pe`;
      if (emailVal !== correoEsperado) {
        return notificar(`El correo del estudiante debe ser exactamente: ${correoEsperado}`, 'error');
      }
    }

    const payload = {
      nombres: document.getElementById('usuarioNombres').value.trim(),
      apellidos: document.getElementById('usuarioApellidos').value.trim(),
      dni,
      telefono: document.getElementById('usuarioTelefono').value.trim() || null,
      email: emailVal,
      rol_id: rolId,
      area_id: (rolId === 4 || !areaVal) ? null : Number(areaVal),
      tipo_solicitante: tipoSolicitante,
      carrera
    };
    if (!id) payload.password = dni;
    else if (document.getElementById('checkResetDni')?.checked) payload.resetear_a_dni = true;

    try {
      if (id) await apiFetch(`/usuarios/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await apiFetch('/usuarios', { method: 'POST', body: JSON.stringify(payload) });
      modalUsuario.hide();
      notificar(id ? 'Usuario actualizado.' : `Usuario creado (clave = DNI ${dni}).`);
      await cargarUsuarios();
    } catch (err) { notificar(err.message, 'error'); }
  });

  window.toggleEstadoUsuario = async (id, nuevoEstado) => {
    if (!confirm(`¿Desea ${nuevoEstado ? 'activar' : 'desactivar'} esta cuenta?`)) return;
    try {
      await apiFetch(`/usuarios/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ activo: nuevoEstado }) });
      notificar('Estado actualizado.');
      await cargarUsuarios();
    } catch (err) { notificar(err.message, 'error'); }
  };

  // --- CRUD ÁREAS ---
  document.getElementById('btnNuevaArea')?.addEventListener('click', () => {
    document.getElementById('formArea').reset();
    document.getElementById('areaId').value = '';
    document.getElementById('modalAreaTitle').innerHTML = '<i class="fa-solid fa-building me-2"></i> Nueva Oficina';
    modalArea.show();
  });

  window.editarArea = (areaJson) => {
    const a = JSON.parse(decodeURIComponent(areaJson));
    document.getElementById('areaId').value = a.id;
    document.getElementById('areaSiglas').value = a.siglas || '';
    document.getElementById('areaNombre').value = a.nombre || '';
    document.getElementById('areaDescripcion').value = a.descripcion || '';
    document.getElementById('modalAreaTitle').innerHTML = '<i class="fa-solid fa-pen-to-square me-2"></i> Editar Oficina';
    modalArea.show();
  };

  document.getElementById('formArea')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('areaId').value;
    const payload = {
      siglas: document.getElementById('areaSiglas').value.trim().toUpperCase(),
      nombre: document.getElementById('areaNombre').value.trim(),
      descripcion: document.getElementById('areaDescripcion').value.trim()
    };
    try {
      if (id) await apiFetch(`/areas/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await apiFetch('/areas', { method: 'POST', body: JSON.stringify(payload) });
      modalArea.hide();
      notificar('Oficina guardada.');
      await cargarTodoAdmin();
    } catch (err) { notificar(err.message, 'error'); }
  });

  // --- CRUD TUPA ---
  document.getElementById('btnNuevoTupa')?.addEventListener('click', () => {
    document.getElementById('formTupa').reset();
    document.getElementById('tupaId').value = '';
    document.getElementById('modalTupaTitle').innerHTML = '<i class="fa-solid fa-book-bookmark me-2"></i> Nuevo Procedimiento TUPA';
    modalTupa.show();
  });

  window.editarTupa = (tJson) => {
    const t = JSON.parse(decodeURIComponent(tJson));
    document.getElementById('tupaId').value = t.id;
    document.getElementById('tupaCodigo').value = t.codigo || '';
    document.getElementById('tupaCategoria').value = t.categoria || '';
    document.getElementById('tupaCosto').value = t.costo_soles ?? 0;
    document.getElementById('tupaDenominacion').value = t.denominacion || '';
    document.getElementById('tupaPlazo').value = t.plazo_dias || '';
    document.getElementById('tupaAutoridad').value = t.autoridad_resuelve || '';
    document.getElementById('tupaRequisitos').value = t.requisitos || '';
    document.getElementById('modalTupaTitle').innerHTML = `<i class="fa-solid fa-pen-to-square me-2"></i> Editar Procedimiento ${t.codigo}`;
    modalTupa.show();
  };

  document.getElementById('formTupa')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('tupaId').value;
    const payload = {
      codigo: document.getElementById('tupaCodigo').value.trim(),
      categoria: document.getElementById('tupaCategoria').value.trim(),
      costo_soles: Number(document.getElementById('tupaCosto').value || 0),
      denominacion: document.getElementById('tupaDenominacion').value.trim(),
      plazo_dias: document.getElementById('tupaPlazo').value.trim(),
      autoridad_resuelve: document.getElementById('tupaAutoridad').value.trim(),
      requisitos: document.getElementById('tupaRequisitos').value.trim()
    };
    try {
      if (id) await apiFetch(`/tupa/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await apiFetch('/tupa', { method: 'POST', body: JSON.stringify(payload) });
      modalTupa.hide();
      notificar('Procedimiento TUPA guardado.');
      await cargarTodoAdmin();
    } catch (err) { notificar(err.message, 'error'); }
  });

  window.toggleEstadoTupa = async (id, activo) => {
    try {
      await apiFetch(`/tupa/${id}`, { method: 'PUT', body: JSON.stringify({ activo }) });
      notificar(activo ? 'Procedimiento TUPA activado.' : 'Procedimiento TUPA desactivado.');
      await cargarTupa();
    } catch (err) { notificar(err.message, 'error'); }
  };

  // --- EXPORTAR AUDITORÍA A CSV ---
  document.getElementById('btnExportarAuditoria')?.addEventListener('click', () => {
    if (!auditoriaCache.length) return notificar('No hay registros para exportar.', 'error');
    const filas = [
      ['Fecha/Hora', 'Modulo', 'Accion', 'Referencia', 'Detalle', 'Usuario', 'Oficina'],
      ...auditoriaCache.map(l => [
        new Date(l.created_at).toLocaleString('es-PE'),
        l.modulo,
        l.accion,
        l.entidad_id || '',
        `"${(l.detalle || '').replace(/"/g, '""')}"`,
        l.usuario_nombre || '',
        l.area_nombre || ''
      ])
    ];
    const csv = '\uFEFF' + filas.map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Auditoria_SGD_IESTP_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // --- GESTIÓN DE EXPEDIENTES ---
  window.imprimirCargoAdmin = (tramiteJson) => {
    const t = typeof tramiteJson === 'string' ? JSON.parse(decodeURIComponent(tramiteJson)) : tramiteJson;
    if (!t) return;
    const fechaFormateada = new Date(t.fecha_registro || t.created_at).toLocaleString('es-PE', { dateStyle: 'long', timeStyle: 'medium' });
    const ventana = window.open('', '_blank', 'width=820,height=700');
    ventana.document.write(`
      <!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Cargo - ${t.codigo}</title>
      <style>body{font-family:Arial,sans-serif;color:#1e293b;margin:36px}.header{text-align:center;border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:22px}.badge-codigo{background:#eff6ff;border:1.5px solid #1d4ed8;color:#1d4ed8;padding:10px 18px;border-radius:8px;display:inline-block;font-size:18px;font-weight:bold;margin:12px 0}table{width:100%;border-collapse:collapse}td{padding:10px 12px;border:1px solid #cbd5e1;font-size:13px}td.label{width:32%;background:#f8fafc;font-weight:bold}@media print{.no-print{display:none}}</style>
      </head><body>
      <div class="header"><h2>IESTP "Ramón Copaja" - Tarata</h2><p>Mesa de Partes Virtual</p><div class="badge-codigo">EXPEDIENTE N° ${t.codigo}</div></div>
      <table><tr><td class="label">Fecha:</td><td>${fechaFormateada}</td></tr><tr><td class="label">Solicitante:</td><td>${t.nombre_remitente} (DNI: ${t.dni_remitente})</td></tr><tr><td class="label">Asunto:</td><td><strong>${t.asunto}</strong></td></tr><tr><td class="label">Oficina Actual:</td><td>${t.area_destino || 'Mesa de Partes'}</td></tr><tr><td class="label">Estado:</td><td><strong>${t.estado}</strong></td></tr></table>
      <div class="no-print" style="text-align:center;margin-top:20px"><button onclick="window.print()" style="background:#1d4ed8;color:#fff;border:none;padding:10px 22px;border-radius:6px;cursor:pointer;font-weight:bold">Imprimir / Guardar PDF</button></div>
      </body></html>`);
    ventana.document.close();
  };

  document.getElementById('btnAdminImprimirCargo')?.addEventListener('click', () => {
    if (tramiteAdminActual) window.imprimirCargoAdmin(tramiteAdminActual);
  });

  window.abrirDetalleAdmin = async (tramiteJson) => {
    const t = JSON.parse(decodeURIComponent(tramiteJson));
    tramiteAdminActual = t;

    document.getElementById('detCodigo').textContent = `Expediente: ${t.codigo}`;
    document.getElementById('detSolicitante').textContent = `${t.nombre_remitente} · DNI: ${t.dni_remitente}`;
    document.getElementById('detEstado').textContent = t.estado;
    document.getElementById('detAsunto').textContent = t.asunto;
    document.getElementById('detDescripcion').textContent = t.descripcion || 'Sin descripción adicional.';

    const btnCargo = document.getElementById('btnAdminDarCargo');
    const btnObservar = document.getElementById('btnAdminObservar');
    const btnDerivar = document.getElementById('btnAdminDerivar');
    const btnAtender = document.getElementById('btnAdminAtender');
    [btnCargo, btnObservar, btnDerivar, btnAtender].forEach(b => b?.classList.add('d-none'));

    if (t.estado === 'REGISTRADO') {
      btnCargo?.classList.remove('d-none');
      btnObservar?.classList.remove('d-none');
      btnDerivar?.classList.remove('d-none');
    } else if (!['ATENDIDO', 'ENTREGADO', 'ARCHIVADO', 'RECHAZADO'].includes(t.estado)) {
      btnObservar?.classList.remove('d-none');
      btnDerivar?.classList.remove('d-none');
      btnAtender?.classList.remove('d-none');
    }

    const selectDocs = document.getElementById('detSelectDocs');
    const pdfViewer = document.getElementById('detPdfViewer');
    const pdfPlaceholder = document.getElementById('detPdfPlaceholder');
    selectDocs.innerHTML = '<option value="">Cargando...</option>';
    pdfViewer.style.display = 'none';
    pdfPlaceholder.style.display = 'block';

    const timeline = document.getElementById('detTimeline');
    timeline.innerHTML = '<p class="text-muted small">Cargando historial...</p>';

    modalDetalleAdmin.show();

    try {
      const docs = await apiFetch(`/tramites/${t.id}/documentos`);
      const listaDocs = Array.isArray(docs) ? docs : [];
      selectDocs.innerHTML = '<option value="">Seleccione un documento...</option>' +
        listaDocs.map(d => `<option value="${d.url}">${d.nombre}</option>`).join('');
      if (listaDocs.length > 0 && listaDocs[0].url) {
        selectDocs.value = listaDocs[0].url;
        pdfViewer.src = listaDocs[0].url;
        pdfViewer.style.display = 'block';
        pdfPlaceholder.style.display = 'none';
      }
      selectDocs.onchange = (e) => {
        if (e.target.value) {
          pdfViewer.src = e.target.value;
          pdfViewer.style.display = 'block';
          pdfPlaceholder.style.display = 'none';
        } else {
          pdfViewer.style.display = 'none';
          pdfPlaceholder.style.display = 'block';
        }
      };
    } catch (e) { selectDocs.innerHTML = '<option value="">Sin documentos</option>'; }

    try {
      const historial = await apiFetch(`/tramites/${t.id}/historial`);
      const listaHist = Array.isArray(historial) ? historial : [];
      timeline.innerHTML = listaHist.length === 0
        ? '<p class="text-muted small">Sin movimientos.</p>'
        : listaHist.map(h => `
          <div class="mb-3 position-relative ps-3">
            <div class="d-flex justify-content-between">
              <strong class="small text-dark">${(h.accion || 'MOVIMIENTO').replace('_', ' ')} ${h.estado_nuevo ? `→ ${h.estado_nuevo}` : ''}</strong>
              <small class="text-muted" style="font-size: 0.72rem;">${new Date(h.created_at).toLocaleString('es-PE')}</small>
            </div>
            <div class="text-muted small">${h.comentario || ''}</div>
            <div class="text-primary fw-semibold" style="font-size: 0.72rem;">${h.area || 'Oficina'} · ${h.usuario || 'Sistema'}</div>
          </div>
        `).join('');
    } catch (e) { timeline.innerHTML = `<p class="text-danger small">${e.message}</p>`; }
  };

  document.getElementById('btnAdminDarCargo')?.addEventListener('click', async () => {
    if (!tramiteAdminActual || !confirm('¿Validar cargo de este expediente?')) return;
    try {
      await apiFetch(`/tramites/${tramiteAdminActual.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'EN_PROCESO', comentario: 'Expediente recepcionado y validado con cargo oficial.' })
      });
      modalDetalleAdmin.hide();
      notificar('Cargo validado.');
      await cargarTodoAdmin();
    } catch (e) { notificar(e.message, 'error'); }
  });

  document.getElementById('btnAdminObservar')?.addEventListener('click', async () => {
    if (!tramiteAdminActual) return;
    const obs = prompt('Ingrese el motivo de observación:');
    if (!obs || !obs.trim()) return;
    try {
      await apiFetch(`/tramites/${tramiteAdminActual.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'OBSERVADO', comentario: obs.trim() })
      });
      modalDetalleAdmin.hide();
      notificar('Observación registrada.');
      await cargarTodoAdmin();
    } catch (e) { notificar(e.message, 'error'); }
  });

  document.getElementById('btnAdminDerivar')?.addEventListener('click', () => {
    if (!tramiteAdminActual) return;
    document.getElementById('adminDerivarCodigo').textContent = `Expediente: ${tramiteAdminActual.codigo}`;
    modalDetalleAdmin.hide();
    modalDerivarAdmin.show();
  });

  document.getElementById('btnAdminConfirmarDerivar')?.addEventListener('click', async () => {
    if (!tramiteAdminActual) return;
    const areaDestinoId = document.getElementById('selectAdminAreaDerivar').value;
    if (!areaDestinoId) return notificar('Seleccione la oficina destino.', 'error');
    try {
      await apiFetch(`/tramites/${tramiteAdminActual.id}/derivar`, {
        method: 'POST',
        body: JSON.stringify({
          area_destino_id: Number(areaDestinoId),
          prioridad: document.getElementById('adminPrioridadDerivar').value,
          comentario: document.getElementById('adminProveidoDerivar').value.trim() || 'Derivado por Administración.'
        })
      });
      modalDerivarAdmin.hide();
      notificar('Expediente derivado.');
      await cargarTodoAdmin();
    } catch (e) { notificar(e.message, 'error'); }
  });

  document.getElementById('btnAdminAtender')?.addEventListener('click', () => {
    if (!tramiteAdminActual) return;
    document.getElementById('adminAtenderCodigo').textContent = `Expediente: ${tramiteAdminActual.codigo}`;
    modalDetalleAdmin.hide();
    modalAtenderAdmin.show();
  });

  document.getElementById('btnAdminConfirmarAtender')?.addEventListener('click', async () => {
    if (!tramiteAdminActual) return;
    const comentario = document.getElementById('adminObservacionAtender').value.trim();
    if (!comentario) return notificar('Ingrese el proveído final.', 'error');

    const archivo = document.getElementById('adminArchivoRespuesta').files?.[0] || null;
    try {
      if (archivo) {
        const token = localStorage.getItem('token');
        const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
        const formData = new FormData();
        formData.append('archivo', archivo);
        await fetch(`${baseUrl}/tramites/${tramiteAdminActual.id}/documentos`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
      }
      await apiFetch(`/tramites/${tramiteAdminActual.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'ATENDIDO', comentario })
      });
      modalAtenderAdmin.hide();
      notificar('Trámite finalizado.');
      await cargarTodoAdmin();
    } catch (e) { notificar(e.message, 'error'); }
  });

  await cargarTodoAdmin();
});

window.cargarTodoAdmin = async function () {
  await Promise.all([cargarAreas(), cargarUsuarios(), cargarTramitesAdmin(), cargarTupa(), cargarAuditoria()]);
};

async function cargarTramitesAdmin() {
  try {
    const data = await apiFetch('/tramites/bandeja');
    tramitesAdminCache = Array.isArray(data) ? data : [];
    document.getElementById('kpiTotal').textContent = tramitesAdminCache.length;
    document.getElementById('kpiNuevos').textContent = tramitesAdminCache.filter(t => t.estado === 'REGISTRADO').length;
    document.getElementById('kpiProceso').textContent = tramitesAdminCache.filter(t => ['DERIVADO', 'EN_PROCESO'].includes(t.estado)).length;
    document.getElementById('kpiObservados').textContent = tramitesAdminCache.filter(t => t.estado === 'OBSERVADO').length;
    document.getElementById('kpiAtendidos').textContent = tramitesAdminCache.filter(t => ['ATENDIDO', 'ENTREGADO'].includes(t.estado)).length;
    renderizarTablaTramitesAdmin(tramitesAdminCache);
  } catch (err) { console.error(err); }
}

function renderizarTablaTramitesAdmin(lista) {
  const tbody = document.getElementById('tbodyTramitesAdmin');
  if (!tbody) return;
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4 text-muted">No hay expedientes registrados.</td></tr>';
    return;
  }
  tbody.innerHTML = lista.map(t => {
    const tJson = encodeURIComponent(JSON.stringify(t));
    let badgeClass = 'bg-primary-subtle text-primary';
    if (t.estado === 'OBSERVADO') badgeClass = 'bg-warning-subtle text-warning-emphasis';
    else if (['ATENDIDO', 'ENTREGADO'].includes(t.estado)) badgeClass = 'bg-success-subtle text-success';
    return `
      <tr>
        <td><span class="fw-bold text-primary">${t.codigo}</span></td>
        <td><div class="fw-semibold text-dark">${t.nombre_remitente}</div><div class="text-muted small">DNI: ${t.dni_remitente}</div></td>
        <td>${t.asunto}</td>
        <td><span class="badge-pill-custom ${badgeClass}">${t.estado.replace('_', ' ')}</span></td>
        <td>${t.area_destino || 'Mesa de Partes'}</td>
        <td class="text-muted small">${new Date(t.fecha_registro || t.created_at).toLocaleDateString('es-PE')}</td>
        <td class="text-end">
          <button class="btn-action-icon me-1" onclick="imprimirCargoAdmin('${tJson}')" title="Cargo"><i class="fa-solid fa-print text-dark"></i></button>
          <button class="btn-action-icon" onclick="abrirDetalleAdmin('${tJson}')" title="Gestionar"><i class="fa-solid fa-eye text-primary"></i></button>
        </td>
      </tr>`;
  }).join('');
}

async function cargarUsuarios() {
  try {
    const data = await apiFetch('/usuarios');
    usuariosCache = Array.isArray(data) ? data : [];
    const est = document.getElementById('filtroEstadoUsuario')?.value || '';
    const rol = document.getElementById('filtroRolUsuario')?.value || '';
    const q = (document.getElementById('buscadorGlobal')?.value || '').toLowerCase();

    const filtrados = usuariosCache.filter(u => {
      const matchTexto = `${u.nombres || ''} ${u.apellidos || ''}`.toLowerCase().includes(q) ||
                         (u.dni || '').includes(q) ||
                         (u.email || '').toLowerCase().includes(q);
      const matchRol = !rol || String(u.rol_id) === rol;
      const matchEstado = !est ||
                          (est === 'ACTIVO' && u.activo !== false) ||
                          (est === 'INACTIVO' && u.activo === false);
      return matchTexto && matchRol && matchEstado;
    });

    renderizarTablaUsuarios(filtrados);
  } catch (err) { console.error(err); }
}

function renderizarTablaUsuarios(lista) {
  const tbody = document.getElementById('tbodyUsuarios');
  if (!tbody) return;

  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">No hay usuarios que coincidan con el filtro seleccionado.</td></tr>';
    return;
  }

  const badgeRolStyle = 'display:inline-flex; align-items:center; justify-content:center; min-width:148px; white-space:nowrap; text-align:center;';
  const badgeEstadoStyle = 'display:inline-flex; align-items:center; justify-content:center; min-width:86px; white-space:nowrap; text-align:center;';

  tbody.innerHTML = lista.map(u => {
    const rolNum = Number(u.rol_id);
    const iniciales = `${(u.nombres || 'U')[0]}${(u.apellidos || '')[0] || ''}`.toUpperCase();
    const esEst = (u.tipo_solicitante || '').toUpperCase() === 'ESTUDIANTE';

    const rolBadge = rolNum === 1 ? `<span class="badge-pill-custom badge-rol-admin" style="${badgeRolStyle}">Administrador</span>` :
                     rolNum === 2 ? `<span class="badge-pill-custom badge-rol-mp" style="${badgeRolStyle}">Mesa de Partes</span>` :
                     rolNum === 3 ? `<span class="badge-pill-custom badge-rol-resp" style="${badgeRolStyle}">Responsable Área</span>` :
                     esEst        ? `<span class="badge-pill-custom badge-rol-sol" style="${badgeRolStyle}">Estudiante</span>` :
                                    `<span class="badge-pill-custom bg-secondary-subtle text-secondary" style="${badgeRolStyle}">Externo</span>`;

    let carreraCorta = u.carrera || '';
    if (carreraCorta.toLowerCase().includes('arquitectura de plataformas')) {
      carreraCorta = 'APSTI';
    }

    const destinoTexto = rolNum === 4
      ? (carreraCorta ? `<span class="fw-medium text-dark">${carreraCorta}</span>` : '<span class="text-muted small">Solicitante</span>')
      : (u.area?.nombre ? `<span class="fw-medium text-dark">${u.area.nombre}</span>` : '<span class="text-muted small">Sin oficina</span>');

    const uJson = encodeURIComponent(JSON.stringify(u));
    return `
      <tr>
        <td>
          <div class="d-flex align-items-center gap-2">
            <div class="avatar-iniciales avatar-admin">${iniciales}</div>
            <div>
              <div class="fw-semibold text-dark">${u.nombres} ${u.apellidos}</div>
              <div class="text-muted small">${u.email}</div>
            </div>
          </div>
        </td>
        <td class="text-center text-nowrap">${u.dni || '-'}</td>
        <td class="text-center">${rolBadge}</td>
        <td class="text-center">${destinoTexto}</td>
        <td class="text-center">
          ${u.activo
            ? `<span class="badge-pill-custom bg-success-subtle text-success" style="${badgeEstadoStyle}">Activo</span>`
            : `<span class="badge-pill-custom bg-danger-subtle text-danger" style="${badgeEstadoStyle}">Inactivo</span>`}
        </td>
        <td class="text-end text-nowrap">
          <button class="btn-action-icon me-1" onclick="editarUsuario('${uJson}')" title="Editar"><i class="fa-solid fa-pen text-primary"></i></button>
          <button class="btn-action-icon" onclick="toggleEstadoUsuario('${u.id}', ${!u.activo})" title="${u.activo ? 'Desactivar' : 'Activar'}"><i class="fa-solid ${u.activo ? 'fa-ban text-danger' : 'fa-check text-success'}"></i></button>
        </td>
      </tr>`;
  }).join('');
}

async function cargarAreas() {
  try {
    const data = await apiFetch('/areas');
    areasCache = Array.isArray(data) ? data : [];
    const selFiltro = document.getElementById('filtroAreaTramite');
    if (selFiltro) selFiltro.innerHTML = '<option value="">Todas las oficinas</option>' + areasCache.map(a => `<option value="${a.id}">${a.nombre}</option>`).join('');
    const selUserArea = document.getElementById('usuarioArea');
    if (selUserArea) selUserArea.innerHTML = '<option value="">Seleccione oficina...</option>' + areasCache.map(a => `<option value="${a.id}">${a.nombre}</option>`).join('');
    const selDerivarAdmin = document.getElementById('selectAdminAreaDerivar');
    if (selDerivarAdmin) selDerivarAdmin.innerHTML = '<option value="">Seleccione oficina destino...</option>' + areasCache.map(a => `<option value="${a.id}">${a.nombre} (${a.siglas})</option>`).join('');
    const selNuevoAdmin = document.getElementById('adminTramiteDestino');
    if (selNuevoAdmin) selNuevoAdmin.innerHTML = areasCache.map(a => `<option value="${a.id}" ${a.siglas === 'MDP' ? 'selected' : ''}>${a.nombre} (${a.siglas})</option>`).join('');
    renderizarTablaAreas(areasCache);
  } catch (err) { console.error(err); }
}

function renderizarTablaAreas(lista) {
  const tbody = document.getElementById('tbodyAreas');
  if (!tbody) return;
  tbody.innerHTML = lista.map(a => {
    const aJson = encodeURIComponent(JSON.stringify(a));
    return `
      <tr>
        <td><span class="badge bg-primary-subtle text-primary fw-bold">${a.siglas}</span></td>
        <td class="fw-semibold text-dark">${a.nombre}</td>
        <td class="text-muted small">${a.descripcion || '-'}</td>
        <td><span class="badge-pill-custom bg-success-subtle text-success">Activa</span></td>
        <td class="text-end"><button class="btn-action-icon" onclick="editarArea('${aJson}')"><i class="fa-solid fa-pen text-primary"></i></button></td>
      </tr>`;
  }).join('');
}

async function cargarTupa() {
  try {
    const data = await apiFetch('/tupa');
    tupaCache = Array.isArray(data) ? data : [];
    renderizarTablaTupa(tupaCache);
  } catch (err) { console.error(err); }
}

function renderizarTablaTupa(lista) {
  const tbody = document.getElementById('tbodyTupaAdmin');
  if (!tbody) return;
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="text-center py-4 text-muted">No hay procedimientos TUPA registrados.</td></tr>';
    return;
  }
  tbody.innerHTML = lista.map(t => {
    const tJson = encodeURIComponent(JSON.stringify(t));
    const costo = Number(t.costo_soles) === 0 ? '<span class="badge bg-success-subtle text-success">GRATUITO</span>' : `S/ ${Number(t.costo_soles).toFixed(2)}`;
    return `
      <tr>
        <td><span class="fw-bold text-primary">${t.codigo}</span></td>
        <td><span class="badge bg-light text-dark border">${t.categoria}</span></td>
        <td><div class="fw-semibold text-dark">${t.denominacion}</div></td>
        <td class="small text-muted">${t.plazo_dias}</td>
        <td class="small">${t.autoridad_resuelve}</td>
        <td class="fw-semibold">${costo}</td>
        <td>${t.activo ? '<span class="badge-pill-custom bg-success-subtle text-success">Vigente</span>' : '<span class="badge-pill-custom bg-secondary-subtle text-secondary">Inactivo</span>'}</td>
        <td class="text-end">
          <button class="btn-action-icon me-1" onclick="editarTupa('${tJson}')" title="Editar"><i class="fa-solid fa-pen text-primary"></i></button>
          <button class="btn-action-icon" onclick="toggleEstadoTupa(${t.id}, ${!t.activo})" title="${t.activo ? 'Desactivar' : 'Activar'}">
            <i class="fa-solid ${t.activo ? 'fa-ban text-danger' : 'fa-check text-success'}"></i>
          </button>
        </td>
      </tr>`;
  }).join('');
}

async function cargarAuditoria() {
  try {
    const data = await apiFetch('/auditoria');
    auditoriaCache = Array.isArray(data) ? data : [];
    renderizarTablaAuditoria(auditoriaCache);
  } catch (err) { console.error(err); }
}

function renderizarTablaAuditoria(lista) {
  const tbody = document.getElementById('tbodyAuditoria');
  if (!tbody) return;
  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center py-4 text-muted">Sin eventos registrados en bitácora.</td></tr>';
    return;
  }
  tbody.innerHTML = lista.map(l => `
    <tr>
      <td class="small text-muted text-nowrap">${new Date(l.created_at).toLocaleString('es-PE')}</td>
      <td><span class="badge bg-primary-subtle text-primary">${l.modulo}</span></td>
      <td><span class="fw-semibold small text-dark">${(l.accion || '').replace('_', ' ')}</span></td>
      <td><span class="fw-bold text-primary small">${l.entidad_id || '-'}</span></td>
      <td class="small text-dark">${l.detalle}</td>
      <td class="small">
        <div class="fw-semibold text-dark">${l.usuario_nombre || 'Sistema'}</div>
        <div class="text-muted" style="font-size: 0.72rem;">${l.area_nombre || ''}</div>
      </td>
    </tr>
  `).join('');
}