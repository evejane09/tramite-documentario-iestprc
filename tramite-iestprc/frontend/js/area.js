const usuarioArea = protegerRuta([2, 3]);
let bandejaCache = [];
let areasCache = [];
let tramiteActual = null;

document.addEventListener('DOMContentLoaded', async () => {
  if (!usuarioArea) return;

  const rolId = Number(usuarioArea.rol_id);
  const nombreCompleto = `${usuarioArea.nombres || ''} ${usuarioArea.apellidos || ''}`.trim() || usuarioArea.email;
  const rolTexto = rolId === 2 ? 'Mesa de Partes' : (usuarioArea.area?.nombre || 'Responsable de Área');

  document.getElementById('userNameSide').textContent = nombreCompleto;
  document.getElementById('userNameTop').textContent = usuarioArea.nombres || nombreCompleto;
  document.getElementById('userRolSide').textContent = rolTexto;
  document.getElementById('userRolTop').textContent = rolTexto;

  if (rolId === 2) {
    document.getElementById('pageTitle').textContent = 'Mesa de Partes Virtual';
    document.getElementById('pageSubtitle').textContent = 'Recepción virtual/presencial, validación de cargos y derivación.';
  } else {
    document.getElementById('pageTitle').textContent = `Bandeja de ${usuarioArea.area?.nombre || 'Oficina'}`;
    document.getElementById('pageSubtitle').textContent = 'Atención, derivación y emisión de documentos internos o respuestas.';
  }

  // Menú móvil
  const sidebarArea = document.getElementById('sidebarArea');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const cerrarMenuMovil = () => {
    sidebarArea?.classList.remove('show');
    sidebarBackdrop?.classList.remove('show');
  };
  document.getElementById('btnAbrirSidebar')?.addEventListener('click', () => {
    sidebarArea?.classList.add('show');
    sidebarBackdrop?.classList.add('show');
  });
  document.getElementById('btnCerrarSidebar')?.addEventListener('click', cerrarMenuMovil);
  sidebarBackdrop?.addEventListener('click', cerrarMenuMovil);

  // Toast
  const toastEl = document.getElementById('areaToast');
  const areaToast = toastEl ? new bootstrap.Toast(toastEl, { delay: 3400 }) : null;
  function notificar(msg, tipo = 'success') {
    if (!toastEl || !areaToast) return alert(msg);
    toastEl.className = `toast align-items-center border-0 shadow-lg text-bg-${tipo === 'error' ? 'danger' : 'primary'}`;
    document.getElementById('areaToastMsg').innerHTML = `<i class="fa-solid ${tipo === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} me-2"></i>${msg}`;
    areaToast.show();
  }

  // Modales
  const modalNuevoTramiteArea = new bootstrap.Modal(document.getElementById('modalNuevoTramiteArea'));
  const modalDetalle = new bootstrap.Modal(document.getElementById('modalDetalle'));
  const modalDerivar = new bootstrap.Modal(document.getElementById('modalDerivar'));
  const modalAtender = new bootstrap.Modal(document.getElementById('modalAtender'));

  // Cargar áreas para derivación y nuevo trámite
  async function cargarAreas() {
    try {
      const data = await apiFetch('/areas');
      areasCache = Array.isArray(data) ? data : (data.areas || data.data || []);

      const sel = document.getElementById('selectAreaDerivar');
      if (sel) {
        sel.innerHTML = '<option value="">Seleccione oficina destino...</option>' +
          areasCache.map(a => `<option value="${a.id}">${a.nombre}</option>`).join('');
      }

      const selNuevo = document.getElementById('areaTramiteDestino');
      if (selNuevo) {
        selNuevo.innerHTML = areasCache.map(a =>
          `<option value="${a.id}" ${a.siglas === 'MDP' ? 'selected' : ''}>${a.nombre} (${a.siglas})</option>`
        ).join('');
      }
    } catch (err) {
      console.error('Error cargando áreas:', err);
    }
  }

  // Abrir modal Registrar Trámite (Ventanilla / Interno)
  const abrirNuevoTramite = () => {
    cerrarMenuMovil();
    document.getElementById('formNuevoTramiteArea').reset();
    // Si es Responsable de Área (rol 3), autocompletar sus propios datos por defecto para documento interno
    if (rolId === 3) {
      document.getElementById('areaTramiteDni').value = usuarioArea.dni || '';
      document.getElementById('areaTramiteNombre').value = nombreCompleto;
      document.getElementById('areaTramiteEmail').value = usuarioArea.email || '';
      document.getElementById('areaTramiteTelefono').value = usuarioArea.telefono || '';
      document.getElementById('areaTramiteTipo').value = 'MEMORANDUM';
    }
    modalNuevoTramiteArea.show();
  };

  document.getElementById('btnAbrirNuevoTramiteArea')?.addEventListener('click', abrirNuevoTramite);
  document.getElementById('menuNuevoTramiteArea')?.addEventListener('click', (e) => {
    e.preventDefault();
    abrirNuevoTramite();
  });

  // Botón autocompletar datos propios (Documento Interno)
  document.getElementById('btnAutocompletarInternoArea')?.addEventListener('click', () => {
    document.getElementById('areaTramiteDni').value = usuarioArea.dni || '';
    document.getElementById('areaTramiteNombre').value = nombreCompleto;
    document.getElementById('areaTramiteEmail').value = usuarioArea.email || '';
    document.getElementById('areaTramiteTelefono').value = usuarioArea.telefono || '';
    document.getElementById('areaTramiteTipo').value = 'MEMORANDUM';
  });

  // Guardar Nuevo Trámite (POST /api/tramites + POST /api/tramites/:id/documentos)
  document.getElementById('formNuevoTramiteArea')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dni = document.getElementById('areaTramiteDni').value.trim();
    if (!/^[0-9]{8}$/.test(dni)) {
      return notificar('El DNI debe tener exactamente 8 dígitos numéricos.', 'error');
    }

    const archivoInput = document.getElementById('areaTramiteArchivo');
    const archivo = archivoInput?.files?.[0] || null;
    if (archivo && archivo.size > 10 * 1024 * 1024) {
      return notificar('El archivo supera el máximo permitido de 10 MB.', 'error');
    }

    const payload = {
      dni_remitente: dni,
      nombre_remitente: document.getElementById('areaTramiteNombre').value.trim(),
      email_remitente: document.getElementById('areaTramiteEmail').value.trim() || null,
      telefono_remitente: document.getElementById('areaTramiteTelefono').value.trim() || null,
      tipo: document.getElementById('areaTramiteTipo').value,
      area_destino_id: Number(document.getElementById('areaTramiteDestino').value),
      prioridad: document.getElementById('areaTramitePrioridad').value,
      asunto: document.getElementById('areaTramiteAsunto').value.trim(),
      descripcion: document.getElementById('areaTramiteDescripcion').value.trim() || null
    };

    const btn = document.getElementById('btnGuardarNuevoTramiteArea');
    try {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Registrando...';

      const resTramite = await apiFetch('/tramites', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (archivo && resTramite?.id) {
        const token = localStorage.getItem('token');
        const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
        const formData = new FormData();
        formData.append('archivo', archivo);

        const resDoc = await fetch(`${baseUrl}/tramites/${resTramite.id}/documentos`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
        const dataDoc = await resDoc.json().catch(() => ({}));
        if (!resDoc.ok) throw new Error(dataDoc.error || 'Error al subir archivo adjunto');
      }

      modalNuevoTramiteArea.hide();
      notificar(`¡Expediente registrado! Código generado: ${resTramite.codigo}`);
      await cargarTramites();
    } catch (err) {
      notificar(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane me-1"></i> Registrar y Generar Código';
    }
  });

  // Filtros en tiempo real
  document.getElementById('buscadorBandeja')?.addEventListener('input', aplicarFiltros);
  document.getElementById('filtroEstadoArea')?.addEventListener('change', aplicarFiltros);

  function aplicarFiltros() {
    const q = (document.getElementById('buscadorBandeja')?.value || '').toLowerCase();
    const est = document.getElementById('filtroEstadoArea')?.value || '';

    const filtrados = bandejaCache.filter(t => {
      const matchTexto =
        (t.codigo || '').toLowerCase().includes(q) ||
        (t.nombre_remitente || '').toLowerCase().includes(q) ||
        (t.dni_remitente || '').includes(q) ||
        (t.asunto || '').toLowerCase().includes(q);
      const matchEstado = !est || t.estado === est;
      return matchTexto && matchEstado;
    });

    renderizarTablaBandeja(filtrados);
  }

  // 1. Validar y Dar Cargo -> PATCH /api/tramites/:id/estado (EN_PROCESO)
  window.validarCargo = async (id) => {
    if (!confirm('¿Validar este expediente y generar el cargo oficial? Pasará a estado EN PROCESO.')) return;
    try {
      await apiFetch(`/tramites/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: 'EN_PROCESO',
          comentario: 'Expediente recepcionado y validado con cargo oficial.'
        })
      });
      modalDetalle.hide();
      notificar('Cargo oficial generado. Expediente en proceso.');
      await cargarTramites();
    } catch (err) {
      notificar('Error al validar cargo: ' + err.message, 'error');
    }
  };

  document.getElementById('btnDarCargo').addEventListener('click', () => {
    if (tramiteActual) window.validarCargo(tramiteActual.id);
  });

  // 2. Observar -> PATCH /api/tramites/:id/estado (OBSERVADO)
  document.getElementById('btnObservar').addEventListener('click', async () => {
    if (!tramiteActual) return;
    const observacion = prompt('Ingrese el motivo de observación para que el solicitante lo subsane:');
    if (!observacion || !observacion.trim()) return;

    try {
      await apiFetch(`/tramites/${tramiteActual.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: 'OBSERVADO',
          comentario: observacion.trim()
        })
      });
      modalDetalle.hide();
      notificar('Observación registrada y notificada al solicitante.');
      await cargarTramites();
    } catch (err) {
      notificar('Error al observar: ' + err.message, 'error');
    }
  });

  // 3. Derivar -> POST /api/tramites/:id/derivar
  window.abrirModalDerivar = (tramiteJson) => {
    const t = typeof tramiteJson === 'string' ? JSON.parse(decodeURIComponent(tramiteJson)) : tramiteJson;
    tramiteActual = t;

    document.getElementById('derivarCodigo').textContent = `Expediente: ${t.codigo}`;
    document.getElementById('derivarEstadoActual').textContent = t.estado;
    document.getElementById('derivarAreaOrigen').textContent = t.area_destino || 'Mesa de Partes';
    document.getElementById('destinoNombre').textContent = 'Seleccione un área';
    document.getElementById('selectAreaDerivar').value = '';
    document.getElementById('proveidoDerivar').value = '';

    modalDetalle.hide();
    modalDerivar.show();
  };

  document.getElementById('btnAbrirDerivar').addEventListener('click', () => {
    if (tramiteActual) window.abrirModalDerivar(tramiteActual);
  });

  document.getElementById('selectAreaDerivar').addEventListener('change', (e) => {
    const areaObj = areasCache.find(a => String(a.id) === e.target.value);
    document.getElementById('destinoNombre').textContent = areaObj ? areaObj.nombre : 'Seleccione un área';
  });

  document.getElementById('btnConfirmarDerivar').addEventListener('click', async () => {
    if (!tramiteActual) return;
    const areaDestinoId = document.getElementById('selectAreaDerivar').value;
    if (!areaDestinoId) return notificar('Seleccione la oficina destino.', 'error');

    try {
      await apiFetch(`/tramites/${tramiteActual.id}/derivar`, {
        method: 'POST',
        body: JSON.stringify({
          area_destino_id: Number(areaDestinoId),
          prioridad: document.getElementById('prioridadDerivar').value,
          comentario: document.getElementById('proveidoDerivar').value.trim() || 'Derivado para su atención.'
        })
      });
      modalDerivar.hide();
      notificar('Expediente derivado correctamente.');
      await cargarTramites();
    } catch (err) {
      notificar('Error al derivar: ' + err.message, 'error');
    }
  });

  // 4. Finalizar / Emitir Respuesta
  document.getElementById('btnAbrirAtender').addEventListener('click', () => {
    if (!tramiteActual) return;
    document.getElementById('atenderCodigo').textContent = `Expediente: ${tramiteActual.codigo}`;
    document.getElementById('archivoRespuesta').value = '';
    document.getElementById('observacionAtender').value = '';
    modalDetalle.hide();
    modalAtender.show();
  });

  document.getElementById('btnConfirmarAtender').addEventListener('click', async () => {
    if (!tramiteActual) return;
    const comentario = document.getElementById('observacionAtender').value.trim();
    if (!comentario) return notificar('Ingrese el proveído o mensaje de atención.', 'error');

    const archivoInput = document.getElementById('archivoRespuesta');
    const archivo = archivoInput.files?.[0] || null;

    const btn = document.getElementById('btnConfirmarAtender');
    try {
      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-1"></i> Emitiendo...';

      if (archivo) {
        const token = localStorage.getItem('token');
        const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
        const formData = new FormData();
        formData.append('archivo', archivo);

        const resDoc = await fetch(`${baseUrl}/tramites/${tramiteActual.id}/documentos`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          body: formData
        });
        const dataDoc = await resDoc.json().catch(() => ({}));
        if (!resDoc.ok) throw new Error(dataDoc.error || 'Error al subir documento de respuesta');
      }

      await apiFetch(`/tramites/${tramiteActual.id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({
          estado: 'ATENDIDO',
          comentario
        })
      });

      modalAtender.hide();
      notificar('Trámite atendido y respuesta emitida al ciudadano.');
      await cargarTramites();
    } catch (err) {
      notificar('Error al emitir respuesta: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Emitir y Finalizar Trámite';
    }
  });

  // 5. Modal Detalle + Historial + Documentos PDF
  window.abrirDetalle = async (tramiteJson) => {
    const t = JSON.parse(decodeURIComponent(tramiteJson));
    tramiteActual = t;

    document.getElementById('detalleCodigoTitle').textContent = `Expediente: ${t.codigo}`;
    document.getElementById('detalleSolicitante').innerHTML = `<i class="fa-solid fa-user me-1"></i> Solicitante: <strong>${t.nombre_remitente}</strong> (DNI: ${t.dni_remitente})`;
    document.getElementById('detalleEstado').textContent = t.estado;
    document.getElementById('detalleAsunto').textContent = t.asunto;
    document.getElementById('detalleDescripcion').textContent = t.descripcion || 'Sin descripción adicional.';
    document.getElementById('detalleAreaActual').textContent = t.area_destino || 'Mesa de Partes';
    document.getElementById('detallePrioridad').textContent = t.prioridad || 'MEDIA';

    const btnCargo = document.getElementById('btnDarCargo');
    const btnObservar = document.getElementById('btnObservar');
    const btnDerivar = document.getElementById('btnAbrirDerivar');
    const btnAtender = document.getElementById('btnAbrirAtender');

    [btnCargo, btnObservar, btnDerivar, btnAtender].forEach(b => b.classList.add('d-none'));

    if (t.estado === 'REGISTRADO') {
      btnCargo.classList.remove('d-none');
      btnObservar.classList.remove('d-none');
      btnDerivar.classList.remove('d-none');
    } else if (!['ATENDIDO', 'ENTREGADO', 'ARCHIVADO', 'RECHAZADO'].includes(t.estado)) {
      btnObservar.classList.remove('d-none');
      btnDerivar.classList.remove('d-none');
      btnAtender.classList.remove('d-none');
    }

    const selectDocs = document.getElementById('selectDocumentos');
    const pdfViewer = document.getElementById('pdfViewer');
    const pdfPlaceholder = document.getElementById('pdfPlaceholder');
    selectDocs.innerHTML = '<option value="">Cargando documentos...</option>';
    pdfViewer.style.display = 'none';
    pdfPlaceholder.style.display = 'block';

    const timeline = document.getElementById('listaTimeline');
    timeline.innerHTML = '<p class="text-muted small"><i class="fa-solid fa-spinner fa-spin me-1"></i> Cargando historial...</p>';

    modalDetalle.show();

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
    } catch (e) {
      selectDocs.innerHTML = '<option value="">Sin documentos disponibles</option>';
    }

    try {
      const historial = await apiFetch(`/tramites/${t.id}/historial`);
      const listaHist = Array.isArray(historial) ? historial : [];
      if (listaHist.length === 0) {
        timeline.innerHTML = '<p class="text-muted small">Sin movimientos registrados.</p>';
        return;
      }
      timeline.innerHTML = listaHist.map(h => `
        <div class="mb-3 position-relative ps-3">
          <div class="d-flex justify-content-between align-items-center">
            <strong class="text-dark small">${(h.accion || 'MOVIMIENTO').replace('_', ' ')} ${h.estado_nuevo ? `→ ${h.estado_nuevo}` : ''}</strong>
            <small class="text-muted" style="font-size: 0.72rem;">${new Date(h.created_at).toLocaleString('es-PE')}</small>
          </div>
          <div class="text-muted small">${h.comentario || 'Sin detalle.'}</div>
          <div class="text-primary fw-semibold" style="font-size: 0.72rem;">
            <i class="fa-regular fa-building me-1"></i> ${h.area || 'Oficina'} · ${h.usuario || 'Sistema'}
          </div>
        </div>
      `).join('');
    } catch (e) {
      timeline.innerHTML = `<p class="text-danger small">Error al cargar historial: ${e.message}</p>`;
    }
  };

  await cargarAreas();
  await cargarTramites();
});

window.cargarTramites = async function () {
  const tbody = document.getElementById('tbodyBandeja');
  if (tbody) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center py-5 text-muted"><i class="fa-solid fa-spinner fa-spin me-2 text-primary"></i> Cargando bandeja...</td></tr>';
  }

  try {
    const data = await apiFetch('/tramites/bandeja');
    bandejaCache = Array.isArray(data) ? data : [];

    document.getElementById('kpiTotal').textContent = bandejaCache.length;
    document.getElementById('kpiNuevos').textContent = bandejaCache.filter(t => t.estado === 'REGISTRADO').length;
    document.getElementById('kpiProceso').textContent = bandejaCache.filter(t => ['DERIVADO', 'EN_PROCESO'].includes(t.estado)).length;
    document.getElementById('kpiVencer').textContent = bandejaCache.filter(t => {
      if (['ATENDIDO', 'ENTREGADO', 'ARCHIVADO'].includes(t.estado)) return false;
      const diffHoras = Math.abs(new Date() - new Date(t.fecha_registro || t.created_at)) / 36e5;
      return diffHoras >= 48;
    }).length;
    document.getElementById('kpiAtendidos').textContent = bandejaCache.filter(t => ['ATENDIDO', 'ENTREGADO'].includes(t.estado)).length;

    renderizarTablaBandeja(bandejaCache);
  } catch (error) {
    console.error('Error al cargar bandeja:', error);
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">${error.message}</td></tr>`;
    }
  }
};

function renderizarTablaBandeja(lista) {
  const tbody = document.getElementById('tbodyBandeja');
  if (!tbody) return;

  if (lista.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="text-center py-5 text-muted">
          <i class="fa-regular fa-folder-open fs-2 d-block mb-2 opacity-50"></i>
          No hay expedientes pendientes en esta bandeja.
        </td>
      </tr>`;
    return;
  }

  tbody.innerHTML = lista.map(t => {
    let badgeHtml = '<span class="badge-pill-custom bg-secondary text-white">Registrado</span>';
    if (t.estado === 'REGISTRADO') badgeHtml = '<span class="badge-pill-custom bg-primary-subtle text-primary border border-primary-subtle">Registrado</span>';
    if (t.estado === 'EN_PROCESO' || t.estado === 'DERIVADO') badgeHtml = `<span class="badge-pill-custom bg-info-subtle text-info-emphasis border border-info-subtle">${t.estado.replace('_', ' ')}</span>`;
    if (t.estado === 'OBSERVADO') badgeHtml = '<span class="badge-pill-custom bg-warning-subtle text-warning-emphasis border border-warning-subtle">Observado</span>';
    if (t.estado === 'ATENDIDO' || t.estado === 'ENTREGADO') badgeHtml = '<span class="badge-pill-custom bg-success-subtle text-success border border-success-subtle">Atendido</span>';

    const fechaReg = new Date(t.fecha_registro || t.created_at);
    const diffHoras = Math.abs(new Date() - fechaReg) / 36e5;
    let slaHtml = `<span class="badge-pill-custom bg-success-subtle text-success">${Math.max(1, Math.round(72 - diffHoras))}h</span>`;
    if (['ATENDIDO', 'ENTREGADO', 'ARCHIVADO'].includes(t.estado)) {
      slaHtml = '<span class="badge-pill-custom bg-light text-muted border">Completado</span>';
    } else if (diffHoras > 72) {
      slaHtml = '<span class="badge-pill-custom bg-danger-subtle text-danger">Vencido</span>';
    } else if (diffHoras >= 48) {
      slaHtml = `<span class="badge-pill-custom bg-warning-subtle text-warning-emphasis">${Math.round(72 - diffHoras)}h</span>`;
    }

    const tJson = encodeURIComponent(JSON.stringify(t));

    return `
      <tr>
        <td><span class="fw-bold text-primary">${t.codigo}</span></td>
        <td>
          <div class="fw-semibold text-dark">${t.nombre_remitente}</div>
          <div class="text-muted small">DNI: ${t.dni_remitente}</div>
        </td>
        <td>${t.asunto}</td>
        <td>${badgeHtml}</td>
        <td><span class="fw-medium text-secondary">${t.area_destino || 'Mesa de Partes'}</span></td>
        <td>${slaHtml}</td>
        <td class="text-end">
          <button class="btn-action-icon me-1" onclick="abrirDetalle('${tJson}')" title="Gestionar y Ver Documentos">
            <i class="fa-solid fa-eye text-primary"></i>
          </button>
          ${t.estado === 'REGISTRADO' ? `
            <button class="btn btn-sm btn-success rounded-3 px-2 me-1" onclick="validarCargo('${t.id}')" title="Validar y Dar Cargo">
              <i class="fa-solid fa-stamp"></i>
            </button>
          ` : ''}
          ${!['ATENDIDO', 'ENTREGADO', 'ARCHIVADO', 'RECHAZADO'].includes(t.estado) ? `
            <button class="btn-action-icon" onclick="abrirModalDerivar('${tJson}')" title="Derivar a otra oficina">
              <i class="fa-solid fa-share text-success"></i>
            </button>
          ` : ''}
        </td>
      </tr>
    `;
  }).join('');
}