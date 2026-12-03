const usuarioSol = protegerRuta([4, 1]);
let misTramitesCache = [];
let tramiteSeleccionadoActual = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!usuarioSol) return;

  const nombreCompleto = `${usuarioSol.nombres || ''} ${usuarioSol.apellidos || ''}`.trim() || usuarioSol.email;
  document.getElementById('solNameSide').textContent = nombreCompleto;
  document.getElementById('solNameTop').textContent = usuarioSol.nombres || nombreCompleto;
  document.getElementById('solDniSide').textContent = `DNI: ${usuarioSol.dni || '--------'}`;

  // Autocompletar datos del solicitante en el formulario
  if (usuarioSol.dni) document.getElementById('tramiteDni').value = usuarioSol.dni;
  document.getElementById('tramiteNombre').value = nombreCompleto;
  if (usuarioSol.email) document.getElementById('tramiteEmail').value = usuarioSol.email;
  if (usuarioSol.telefono) document.getElementById('tramiteTelefono').value = usuarioSol.telefono;

  // Detectar si es Estudiante IESTPRC leyendo usuarioSol.tipo_solicitante y usuarioSol.carrera
  const correoDetectado = (usuarioSol.email || '').trim().toLowerCase();
  const esEstudiante =
    (usuarioSol.tipo_solicitante || '').toUpperCase() === 'ESTUDIANTE' ||
    correoDetectado.endsWith('@iestpramoncopaja.edu.pe');

  const carreraAsignada = usuarioSol.carrera || 'APSTI';

  if (esEstudiante) {
    const roleTopEl = document.getElementById('solRoleTop');
    if (roleTopEl) roleTopEl.textContent = `Estudiante · ${carreraAsignada}`;

    const filaAcad = document.getElementById('filaDatosAcademicos');
    if (filaAcad) filaAcad.classList.remove('d-none');

    const inputProg = document.getElementById('tramitePrograma');
    if (inputProg) inputProg.value = carreraAsignada;

    const selectSem = document.getElementById('tramiteSemestre');
    if (selectSem) selectSem.required = true;
  }

  // Menú móvil
  const sidebarSol = document.getElementById('sidebarSol');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const cerrarMenuMovil = () => {
    sidebarSol?.classList.remove('show');
    sidebarBackdrop?.classList.remove('show');
  };
  document.getElementById('btnAbrirSidebar')?.addEventListener('click', () => {
    sidebarSol?.classList.add('show');
    sidebarBackdrop?.classList.add('show');
  });
  document.getElementById('btnCerrarSidebar')?.addEventListener('click', cerrarMenuMovil);
  sidebarBackdrop?.addEventListener('click', cerrarMenuMovil);

  // Toast
  const toastEl = document.getElementById('solToast');
  const solToast = toastEl ? new bootstrap.Toast(toastEl, { delay: 3800 }) : null;
  function notificar(msg, tipo = 'success') {
    if (!toastEl || !solToast) return alert(msg);
    toastEl.className = `toast align-items-center border-0 shadow-lg text-bg-${tipo === 'error' ? 'danger' : 'primary'}`;
    document.getElementById('solToastMsg').innerHTML = `<i class="fa-solid ${tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} me-2"></i>${msg}`;
    solToast.show();
  }

  const modalSeguimiento = new bootstrap.Modal(document.getElementById('modalSeguimientoSol'));

  // Navegación
  const menuMis = document.getElementById('menuMisTramites');
  const menuNuevo = document.getElementById('menuNuevoTramite');
  const secMis = document.getElementById('secMisTramites');
  const secNuevo = document.getElementById('secNuevoTramite');

  function mostrarVista(vista) {
    cerrarMenuMovil();
    if (vista === 'nuevo') {
      menuMis?.classList.remove('active');
      menuNuevo?.classList.add('active');
      secMis?.classList.add('d-none');
      secNuevo?.classList.remove('d-none');
      document.getElementById('pageTitleSol').textContent = 'Nuevo Trámite Virtual';
      document.getElementById('pageSubtitleSol').textContent = 'Registra tu solicitud en Mesa de Partes Virtual y adjunta tu sustento digital.';
    } else {
      menuNuevo?.classList.remove('active');
      menuMis?.classList.add('active');
      secNuevo?.classList.add('d-none');
      secMis?.classList.remove('d-none');
      document.getElementById('pageTitleSol').textContent = 'Mis Expedientes Presentados';
      document.getElementById('pageSubtitleSol').textContent = 'Consulta el estado, descarga tu cargo oficial y revisa las respuestas de tus trámites.';
    }
  }

  menuMis?.addEventListener('click', (e) => { e.preventDefault(); mostrarVista('mis'); });
  menuNuevo?.addEventListener('click', (e) => { e.preventDefault(); mostrarVista('nuevo'); });
  document.getElementById('btnIrNuevoTramite')?.addEventListener('click', () => mostrarVista('nuevo'));
  document.getElementById('btnCancelarNuevo')?.addEventListener('click', () => mostrarVista('mis'));

  // Filtros
  document.getElementById('buscadorSol')?.addEventListener('input', filtrarMisTramites);
  document.getElementById('filtroEstadoSol')?.addEventListener('change', filtrarMisTramites);

  function filtrarMisTramites() {
    const q = (document.getElementById('buscadorSol')?.value || '').toLowerCase();
    const est = document.getElementById('filtroEstadoSol')?.value || '';
    const filtrados = misTramitesCache.filter(t => {
      const matchTexto = (t.codigo || '').toLowerCase().includes(q) || (t.asunto || '').toLowerCase().includes(q);
      const matchEstado = !est || t.estado === est;
      return matchTexto && matchEstado;
    });
    renderizarTablaMisTramites(filtrados);
  }

  // Subir archivo adjunto al trámite
  async function subirArchivoATramite(tramiteId, file) {
    const token = localStorage.getItem('token');
    const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
    const formData = new FormData();
    formData.append('archivo', file);

    const resp = await fetch(`${baseUrl}/tramites/${tramiteId}/documentos`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: formData
    });

    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error || 'No se pudo subir el archivo adjunto.');
    }
    return data;
  }

  // Registrar nuevo trámite (ingresa por Mesa de Partes id=1)
  document.getElementById('formNuevoTramite')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btnEnviarTramite');
    const archivoInput = document.getElementById('tramiteArchivo');
    const archivo = archivoInput?.files?.[0] || null;

    if (archivo && archivo.size > 10 * 1024 * 1024) {
      return notificar('El archivo supera el tamaño máximo permitido de 10 MB.', 'error');
    }

    let programaEstudios = null;
    let semestreAcademico = null;
    let descripcionTexto = document.getElementById('tramiteDescripcion').value.trim();

    if (esEstudiante) {
      programaEstudios = document.getElementById('tramitePrograma')?.value || carreraAsignada;
      semestreAcademico = document.getElementById('tramiteSemestre')?.value || '';
      if (!semestreAcademico) {
        return notificar('Por favor, seleccione su semestre académico (I al VI).', 'error');
      }
      descripcionTexto = `[Programa: ${programaEstudios} | Semestre: ${semestreAcademico}] ${descripcionTexto}`.trim();
    }

    const payload = {
      dni_remitente: document.getElementById('tramiteDni').value.trim(),
      nombre_remitente: document.getElementById('tramiteNombre').value.trim(),
      email_remitente: document.getElementById('tramiteEmail').value.trim() || null,
      telefono_remitente: document.getElementById('tramiteTelefono').value.trim() || null,
      tipo: document.getElementById('tramiteTipo').value,
      area_destino_id: Number(document.getElementById('tramiteAreaDestino').value || 1),
      asunto: document.getElementById('tramiteAsunto').value.trim(),
      descripcion: descripcionTexto || null,
      prioridad: 'MEDIA',
      programa_estudios: programaEstudios,
      semestre: semestreAcademico
    };

    try {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Registrando...';

      const resTramite = await apiFetch('/tramites', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (archivo && resTramite?.id) {
        btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up fa-beat me-2"></i> Subiendo archivo...';
        await subirArchivoATramite(resTramite.id, archivo);
      }

      notificar(`¡Trámite registrado con éxito! Código: ${resTramite.codigo || ''}`);
      document.getElementById('tramiteAsunto').value = '';
      document.getElementById('tramiteDescripcion').value = '';
      if (document.getElementById('tramiteSemestre')) document.getElementById('tramiteSemestre').value = '';
      if (archivoInput) archivoInput.value = '';

      mostrarVista('mis');
      await cargarMisTramites();
    } catch (err) {
      notificar(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane me-2"></i> Enviar Trámite';
    }
  });

  // Imprimir Cargo de Recepción Oficial
  window.imprimirCargoOficial = (tramiteJson) => {
    const t = typeof tramiteJson === 'string' ? JSON.parse(decodeURIComponent(tramiteJson)) : tramiteJson;
    if (!t) return;

    const fechaFormateada = new Date(t.fecha_registro).toLocaleString('es-PE', {
      dateStyle: 'long',
      timeStyle: 'medium'
    });

    const filaAcademicaCargo = (t.programa_estudios || t.semestre)
      ? `<tr><td class="label">Programa / Semestre:</td><td>${t.programa_estudios || '-'} ${t.semestre ? `· ${t.semestre} Semestre` : ''}</td></tr>`
      : '';

    const ventana = window.open('', '_blank', 'width=820,height=700');
    ventana.document.write(`
      <!DOCTYPE html>
      <html lang="es">
      <head>
        <meta charset="UTF-8">
        <title>Cargo Oficial - ${t.codigo}</title>
        <style>
          body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 36px; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 22px; }
          .header h2 { margin: 0; font-size: 18px; color: #0f172a; text-transform: uppercase; }
          .header p { margin: 4px 0 0; font-size: 13px; color: #475569; }
          .badge-codigo { background: #eff6ff; border: 1.5px solid #1d4ed8; color: #1d4ed8; padding: 10px 18px; border-radius: 8px; display: inline-block; font-size: 18px; font-weight: bold; margin: 12px 0; }
          table { width: 100%; border-collapse: collapse; margin-top: 14px; }
          td { padding: 10px 12px; border: 1px solid #cbd5e1; font-size: 13px; vertical-align: top; }
          td.label { width: 32%; background: #f8fafc; font-weight: bold; color: #334155; }
          .footer-sello { margin-top: 32px; padding: 14px; border: 1px dashed #64748b; border-radius: 8px; font-size: 12px; color: #475569; background: #f8fafc; }
          @media print { .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>Instituto de Educación Superior Tecnológico Público "Ramón Copaja"</h2>
          <p>Mesa de Partes Virtual · Tarata - Tacna</p>
          <div class="badge-codigo">EXPEDIENTE N° ${t.codigo}</div>
          <div style="font-size: 12px; font-weight: bold; color: #0f172a;">CARGO DE RECEPCIÓN DIGITAL</div>
        </div>

        <table>
          <tr><td class="label">Fecha y Hora de Ingreso:</td><td>${fechaFormateada}</td></tr>
          <tr><td class="label">Solicitante / Remitente:</td><td>${t.nombre_remitente}</td></tr>
          <tr><td class="label">Documento de Identidad (DNI):</td><td>${t.dni_remitente}</td></tr>
          ${filaAcademicaCargo}
          <tr><td class="label">Tipo de Documento:</td><td>${t.tipo || 'SOLICITUD'}</td></tr>
          <tr><td class="label">Asunto:</td><td><strong>${t.asunto}</strong></td></tr>
          <tr><td class="label">Descripción:</td><td>${t.descripcion || 'Sin detalle adicional'}</td></tr>
          <tr><td class="label">Oficina Actual:</td><td>${t.area_destino || 'Mesa de Partes'} (${t.area_destino_siglas || 'MDP'})</td></tr>
          <tr><td class="label">Estado Actual:</td><td><strong>${t.estado}</strong></td></tr>
          <tr><td class="label">Archivos Adjuntos:</td><td>${t.total_documentos || 0} archivo(s) digital(es)</td></tr>
        </table>

        <div class="footer-sello">
          <strong>Constancia de Trámite Digital:</strong> Este documento acredita la presentación electrónica del expediente en la Mesa de Partes Virtual del IESTP "Ramón Copaja". Puede verificar su estado en cualquier momento ingresando el código <strong>${t.codigo}</strong> y su DNI en el portal institucional.
        </div>

        <div class="no-print" style="text-align: center; margin-top: 24px;">
          <button onclick="window.print()" style="background:#1d4ed8; color:#fff; border:none; padding:10px 22px; border-radius:6px; font-size:14px; cursor:pointer; font-weight:bold;">
            Imprimir / Guardar como PDF
          </button>
        </div>
      </body>
      </html>
    `);
    ventana.document.close();
  };

  document.getElementById('btnImprimirCargoModal')?.addEventListener('click', () => {
    if (tramiteSeleccionadoActual) window.imprimirCargoOficial(tramiteSeleccionadoActual);
  });

  // Abrir modal de seguimiento + documentos + historial
  window.verSeguimientoSol = async (tramiteJson) => {
    const t = JSON.parse(decodeURIComponent(tramiteJson));
    tramiteSeleccionadoActual = t;

    document.getElementById('segCodigo').textContent = `Expediente: ${t.codigo}`;
    document.getElementById('segFecha').textContent = `Registrado el ${new Date(t.fecha_registro).toLocaleString('es-PE')}`;
    document.getElementById('segEstado').textContent = t.estado.replace('_', ' ');
    document.getElementById('segArea').textContent = `${t.area_destino || 'Mesa de Partes'} (${t.area_destino_siglas || 'MDP'})`;
    document.getElementById('segTipoPrioridad').textContent = `${t.tipo || 'SOLICITUD'} · Prioridad ${t.prioridad || 'MEDIA'}`;
    document.getElementById('segAsunto').textContent = t.asunto;
    document.getElementById('segDescripcion').textContent = t.descripcion || 'Sin descripción adicional.';

    const alertaObs = document.getElementById('segAlertaObs');
    if (t.observacion) {
      document.getElementById('segObservacionTexto').textContent = t.observacion;
      alertaObs.classList.remove('d-none');
    } else {
      alertaObs.classList.add('d-none');
    }

    const boxSubsanar = document.getElementById('boxSubsanarDoc');
    if (['ARCHIVADO', 'ENTREGADO', 'RECHAZADO'].includes(t.estado)) {
      boxSubsanar.classList.add('d-none');
    } else {
      boxSubsanar.classList.remove('d-none');
    }

    const listaDocsEl = document.getElementById('listaDocsSol');
    listaDocsEl.innerHTML = '<div class="list-group-item text-muted small py-3"><i class="fa-solid fa-spinner fa-spin me-1"></i> Cargando archivos...</div>';

    const timeline = document.getElementById('segTimeline');
    timeline.innerHTML = '<p class="text-muted small"><i class="fa-solid fa-spinner fa-spin me-1"></i> Cargando movimientos...</p>';

    modalSeguimiento.show();

    // 1. Cargar documentos del expediente
    try {
      const docs = await apiFetch(`/tramites/${t.id}/documentos`);
      const listaDocs = Array.isArray(docs) ? docs : [];
      if (listaDocs.length === 0) {
        listaDocsEl.innerHTML = '<div class="list-group-item text-muted small py-3">No hay archivos adjuntos en este expediente.</div>';
      } else {
        listaDocsEl.innerHTML = listaDocs.map((d, idx) => `
          <div class="list-group-item d-flex justify-content-between align-items-center py-2 px-3">
            <div class="text-truncate me-2">
              <i class="fa-solid fa-file-pdf text-danger me-2"></i>
              <span class="fw-semibold small text-dark">${d.nombre}</span>
              <span class="badge bg-light text-muted border ms-1">${idx === 0 ? 'Inicial' : 'Adjunto / Respuesta'}</span>
              <div class="text-muted" style="font-size: 0.7rem;">Subido el ${new Date(d.created_at).toLocaleString('es-PE')}</div>
            </div>
            ${d.url ? `
              <a href="${d.url}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-primary rounded-3 flex-shrink-0">
                <i class="fa-solid fa-arrow-up-right-from-square me-1"></i> Abrir / Descargar
              </a>
            ` : '<span class="text-muted small">Sin enlace</span>'}
          </div>
        `).join('');
      }
    } catch (err) {
      listaDocsEl.innerHTML = `<div class="list-group-item text-danger small py-2">${err.message}</div>`;
    }

    // 2. Cargar historial
    try {
      const historial = await apiFetch(`/tramites/${t.id}/historial`);
      const lista = Array.isArray(historial) ? historial : [];
      timeline.innerHTML = lista.length === 0
        ? '<p class="text-muted small">Aún no hay movimientos adicionales.</p>'
        : lista.map(h => `
          <div class="mb-3 position-relative ps-3">
            <div class="d-flex justify-content-between align-items-center">
              <strong class="small text-dark">${(h.accion || 'MOVIMIENTO').replace('_', ' ')} ${h.estado_nuevo ? `→ ${h.estado_nuevo}` : ''}</strong>
              <small class="text-muted" style="font-size: 0.72rem;">${new Date(h.created_at).toLocaleString('es-PE')}</small>
            </div>
            <div class="text-muted small">${h.comentario || ''}</div>
            <div class="text-primary fw-semibold" style="font-size: 0.72rem;">Oficina: ${h.area || 'Mesa de Partes'} · Por: ${h.usuario || 'Sistema'}</div>
          </div>
        `).join('');
    } catch (err) {
      timeline.innerHTML = `<p class="text-danger small">${err.message}</p>`;
    }
  };

  // Subir documento adicional / subsanación
  document.getElementById('formSubirDocExtra')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!tramiteSeleccionadoActual) return;

    const inputFile = document.getElementById('archivoExtra');
    const file = inputFile?.files?.[0];
    if (!file) return;

    const btn = document.getElementById('btnSubirDocExtra');
    try {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Subiendo...';
      const res = await subirArchivoATramite(tramiteSeleccionadoActual.id, file);

      if (res.subsanado) {
        notificar('¡Subsanación enviada! Tu trámite volvió a estado EN PROCESO.');
      } else {
        notificar('Documento adjuntado correctamente al expediente.');
      }

      inputFile.value = '';
      modalSeguimiento.hide();
      await cargarMisTramites();
    } catch (err) {
      notificar(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-upload me-1"></i> Subir Archivo';
    }
  });

  await cargarMisTramites();
});

window.cargarMisTramites = async function () {
  try {
    const data = await apiFetch('/tramites/mios');
    misTramitesCache = Array.isArray(data) ? data : [];

    document.getElementById('kpiSolTotal').textContent = misTramitesCache.length;
    document.getElementById('kpiSolProceso').textContent = misTramitesCache.filter(t => ['REGISTRADO', 'DERIVADO', 'EN_PROCESO'].includes(t.estado)).length;
    document.getElementById('kpiSolObservados').textContent = misTramitesCache.filter(t => t.estado === 'OBSERVADO').length;
    document.getElementById('kpiSolAtendidos').textContent = misTramitesCache.filter(t => ['ATENDIDO', 'ENTREGADO'].includes(t.estado)).length;

    renderizarTablaMisTramites(misTramitesCache);
  } catch (err) {
    console.error('Error cargando mis trámites:', err);
  }
};

function renderizarTablaMisTramites(lista) {
  const tbody = document.getElementById('tbodyMisTramites');
  if (!tbody) return;

  if (lista.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-5 text-muted">
          <i class="fa-regular fa-folder-open fs-2 mb-2 d-block text-secondary"></i>
          Aún no tienes trámites registrados. Haz clic en <strong>"Presentar Trámite"</strong> para iniciar uno.
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = lista.map(t => {
    const tJson = encodeURIComponent(JSON.stringify(t));
    let badgeClass = 'bg-primary-subtle text-primary';
    if (t.estado === 'OBSERVADO') badgeClass = 'bg-warning-subtle text-warning-emphasis';
    else if (['ATENDIDO', 'ENTREGADO'].includes(t.estado)) badgeClass = 'bg-success-subtle text-success';
    else if (['RECHAZADO', 'ARCHIVADO'].includes(t.estado)) badgeClass = 'bg-secondary-subtle text-secondary';

    return `
      <tr>
        <td><span class="fw-bold text-primary">${t.codigo}</span></td>
        <td><span class="badge bg-light text-dark border">${t.tipo || 'SOLICITUD'}</span></td>
        <td>
          <div class="fw-semibold text-dark">${t.asunto}</div>
          <small class="text-muted"><i class="fa-solid fa-paperclip me-1"></i>${t.total_documentos || 0} archivo(s)</small>
        </td>
        <td>${t.area_destino || 'Mesa de Partes'}</td>
        <td><span class="badge-pill-custom ${badgeClass}">${t.estado.replace('_', ' ')}</span></td>
        <td class="text-muted small">${new Date(t.fecha_registro).toLocaleDateString('es-PE')}</td>
        <td class="text-end">
          <button class="btn-action-icon me-1" onclick="imprimirCargoOficial('${tJson}')" title="Imprimir Cargo Oficial">
            <i class="fa-solid fa-print text-dark"></i>
          </button>
          <button class="btn btn-sm btn-outline-primary rounded-3 px-3 fw-medium" onclick="verSeguimientoSol('${tJson}')">
            <i class="fa-solid fa-route me-1"></i> Seguimiento
          </button>
        </td>
      </tr>
    `;
  }).join('');
}