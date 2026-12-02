document.addEventListener('DOMContentLoaded', () => {
  // ==========================================
  // 1. CATÁLOGO TUPA 2018 (IESTP RAMÓN COPAJA)
  // ==========================================
  const catalogoTUPA = [
    { codigo: '11.1', nombre: 'Constancia de Ingreso', plazo: 2, costo: 10.00, area: 'SEC' },
    { codigo: '11.3', nombre: 'Constancia de Estudios (a partir 1999)', plazo: 2, costo: 20.00, area: 'SEC' },
    { codigo: '11.4', nombre: 'Constancia de Matrícula', plazo: 1, costo: 20.00, area: 'SEC' },
    { codigo: '11.6', nombre: 'Constancia de Egresado (a partir 1999)', plazo: 2, costo: 20.00, area: 'SEC' },
    { codigo: '11.7', nombre: 'Constancia de No Adeudar', plazo: 2, costo: 20.00, area: 'TES' },
    { codigo: '11.10', nombre: 'Carta de Presentación', plazo: 2, costo: 10.00, area: 'UAC' },
    { codigo: '12.1', nombre: 'Certificado de Estudios (1ra vez)', plazo: 5, costo: 16.60, area: 'SEC' },
    { codigo: '12.3', nombre: 'Certificado de Estudios (2da vez a más)', plazo: 5, costo: 110.00, area: 'SEC' },
    { codigo: '13.1', nombre: 'Carpeta de Prácticas Pre Profesionales', plazo: 1, costo: 10.00, area: 'TES' },
    { codigo: '1.1', nombre: 'Carné Institucional', plazo: 3, costo: 15.00, area: 'ADM' },
    { codigo: '1.2', nombre: 'Duplicado Carné Institucional', plazo: 3, costo: 15.00, area: 'ADM' },
    { codigo: '5.6', nombre: 'Reserva de Matrícula', plazo: 2, costo: 15.00, area: 'SEC' }
  ];

  const token = localStorage.getItem('token');
  if (!token) return window.location.href = 'login.html';

  const user = JSON.parse(localStorage.getItem('user'));
  
  document.getElementById('userNameSide').textContent = `${user.nombres} ${user.apellidos}`;
  document.getElementById('userRolSide').textContent = user.rol.nombre;
  document.getElementById('userNameTop').textContent = `${user.nombres}`;
  document.getElementById('userRolTop').textContent = user.rol.nombre;

  const modalDetalle = new bootstrap.Modal(document.getElementById('modalDetalle'));
  const modalDerivar = new bootstrap.Modal(document.getElementById('modalDerivar'));
  const modalNuevo = new bootstrap.Modal(document.getElementById('modalNuevoTramite'));
  const modalNuevoUsuario = new bootstrap.Modal(document.getElementById('modalNuevoUsuario'));
  
  let modoBandeja = false;
  let idTramiteActual = null; 
  let areasGlobales = []; // Para buscar IDs por siglas

  const sectionMios = document.getElementById('sectionMios');
  const sectionBandeja = document.getElementById('sectionBandeja');
  const sectionUsuarios = document.getElementById('sectionUsuarios');
  const menuMios = document.getElementById('menuMios');
  const menuBandeja = document.getElementById('menuBandeja');
  const menuUsuarios = document.getElementById('menuUsuarios');
  const menuReportes = document.getElementById('menuReportes');
  const menuConfig = document.getElementById('menuConfig');

  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  
  if (user.rol_id === 1) {
    pageTitle.textContent = "Panel de Administración";
    pageSubtitle.textContent = "Vista global de todas las oficinas y expedientes del sistema.";
    document.getElementById('kpiContainer').classList.remove('d-none');
    menuBandeja.classList.remove('d-none');
    menuUsuarios.classList.remove('d-none');
    if(menuReportes) menuReportes.classList.remove('d-none');
    if(menuConfig) menuConfig.classList.remove('d-none');
    document.getElementById('btnNuevoTramite').classList.add('d-none');
    cargarKPIs();
    menuUsuarios.click(); 
  } else if (user.rol_id === 2) {
    pageTitle.textContent = "Mesa de Partes";
    pageSubtitle.textContent = "Recepción y validación de documentos.";
    document.getElementById('kpiContainer').classList.remove('d-none');
    menuBandeja.classList.remove('d-none');
    cargarKPIs();
    menuBandeja.click(); 
  } else if (user.rol_id === 3) {
    pageTitle.textContent = `Panel de ${user.area ? user.area.nombre : 'Mi Área'}`;
    pageSubtitle.textContent = "Gestión de expedientes derivados a su oficina.";
    document.getElementById('kpiContainer').classList.add('d-none');
    menuBandeja.classList.remove('d-none');
    menuBandeja.click(); 
  } else {
    pageTitle.textContent = "Mis Trámites";
    pageSubtitle.textContent = "Consulte el estado de sus solicitudes.";
    document.getElementById('kpiContainer').classList.add('d-none');
    menuMios.click(); 
  }

  function ocultarSecciones() {
    sectionMios.classList.add('d-none');
    sectionBandeja.classList.add('d-none');
    sectionUsuarios.classList.add('d-none');
    menuMios.classList.remove('active');
    menuBandeja.classList.remove('active');
    menuUsuarios.classList.remove('active');
    if(menuReportes) menuReportes.classList.remove('active');
    if(menuConfig) menuConfig.classList.remove('active');
  }

  menuMios.addEventListener('click', (e) => { if(e) e.preventDefault(); ocultarSecciones(); modoBandeja = false; menuMios.classList.add('active'); sectionMios.classList.remove('d-none'); cargarTramites(); });
  menuBandeja.addEventListener('click', (e) => { if(e) e.preventDefault(); ocultarSecciones(); modoBandeja = true; menuBandeja.classList.add('active'); sectionBandeja.classList.remove('d-none'); cargarTramites(); });
  menuUsuarios.addEventListener('click', (e) => { if(e) e.preventDefault(); ocultarSecciones(); menuUsuarios.classList.add('active'); sectionUsuarios.classList.remove('d-none'); cargarUsuarios(); });
  if(menuReportes) menuReportes.addEventListener('click', (e) => { e.preventDefault(); alert('Módulo de Reportes en construcción.'); });
  if(menuConfig) menuConfig.addEventListener('click', (e) => { e.preventDefault(); alert('Módulo de Configuración (TUPA) en construcción.'); });

  document.getElementById('btnLogout').addEventListener('click', (e) => { e.preventDefault(); localStorage.clear(); window.location.href = 'login.html'; });

  async function cargarKPIs() {
    try {
      const stats = await apiFetch('/reportes/estadisticas');
      document.getElementById('kpiTotal').textContent = stats.total || 0;
      document.getElementById('kpiNuevos').textContent = stats.por_estado?.REGISTRADO || 0;
      document.getElementById('kpiProceso').textContent = (stats.por_estado?.EN_PROCESO || 0) + (stats.por_estado?.DERIVADO || 0);
      document.getElementById('kpiObservados').textContent = stats.por_estado?.OBSERVADO || 0;
      document.getElementById('kpiAtendidos').textContent = stats.por_estado?.ATENDIDO || 0;
      document.getElementById('kpiVencer').textContent = stats.por_estado?.DERIVADO || 0; 
    } catch (e) { console.error('Error KPIs', e); }
  }

  async function cargarUsuarios() {
    const tbody = document.getElementById('tbodyUsuarios');
    tbody.innerHTML = '<tr><td colspan="7" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Cargando...</td></tr>';
    try {
      const data = await apiFetch('/usuarios');
      tbody.innerHTML = '';
      let activos = 0, inactivos = 0;

      data.forEach(u => {
        if(u.activo) activos++; else inactivos++;
        let rolClass = 'badge-rol-sol';
        if (u.rol_id === 1) rolClass = 'badge-rol-admin';
        if (u.rol_id === 2) rolClass = 'badge-rol-mp';
        if (u.rol_id === 3) rolClass = 'badge-rol-resp';
        const ultimoAcceso = u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString() : 'Nunca';

        tbody.innerHTML += `
          <tr>
            <td><strong>${u.nombres} ${u.apellidos}</strong></td>
            <td>${u.email}</td>
            <td><span class="badge ${rolClass}">${u.rol.nombre}</span></td>
            <td>${u.area ? u.area.nombre : 'N/A'}</td>
            <td><span class="badge ${u.activo ? 'bg-primary' : 'bg-secondary'}">${u.activo ? 'Activo' : 'Inactivo'}</span></td>
            <td class="text-muted small">${ultimoAcceso}</td>
            <td>
              <button class="btn btn-sm btn-link text-warning p-0 me-2"><i class="fa-solid fa-pen"></i></button>
              <button class="btn btn-sm btn-link text-danger p-0"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>
        `;
      });
      document.getElementById('statsUsuariosActivos').textContent = activos;
      document.getElementById('statsUsuariosInactivos').textContent = inactivos;
      document.getElementById('statsUsuariosTotal').textContent = data.length;
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger">${error.message}</td></tr>`;
    }
  }

  async function cargarTramites() {
    const tbody = modoBandeja ? document.getElementById('tbodyBandeja') : document.getElementById('tbodyTramites');
    tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4"><i class="fa-solid fa-spinner fa-spin"></i> Cargando...</td></tr>`;
    try {
      const endpoint = modoBandeja ? '/tramites/bandeja' : '/tramites/mios';
      const data = await apiFetch(endpoint);
      tbody.innerHTML = '';
      if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted py-4">No hay trámites.</td></tr>';
        return;
      }
      
      data.forEach(t => {
        const tr = document.createElement('tr');
        let badgeColor = 'bg-secondary';
        if (t.estado === 'REGISTRADO') badgeColor = 'bg-primary';
        if (t.estado === 'EN_PROCESO' || t.estado === 'DERIVADO') badgeColor = 'bg-info text-dark';
        if (t.estado === 'OBSERVADO') badgeColor = 'bg-warning text-dark';
        if (t.estado === 'ATENDIDO' || t.estado === 'ENTREGADO') badgeColor = 'bg-success';

        const tJson = encodeURIComponent(JSON.stringify(t)); 
        let botones = `<button class="btn btn-sm btn-light border me-1" onclick="abrirDetalle('${tJson}')" title="Ver Detalle"><i class="fa-solid fa-eye text-primary"></i></button>`;

        if ((user.rol_id === 1 || user.rol_id === 2) && t.estado === 'REGISTRADO') {
          botones += `<button class="btn btn-sm btn-success me-1" onclick="validarTramite('${t.id}')" title="Validar y Dar Cargo"><i class="fa-solid fa-stamp"></i> Cargo</button>`;
        } else if ((user.rol_id === 1 || user.rol_id === 2) && t.estado !== 'ARCHIVADO') {
          botones += `<button class="btn btn-sm btn-light border" onclick="abrirDerivarRapido('${tJson}')" title="Derivar"><i class="fa-solid fa-share text-success"></i></button>`;
        }

        if (modoBandeja) {
          const fechaReg = new Date(t.fecha_registro);
          const diffHoras = Math.abs(new Date() - fechaReg) / 36e5;
          const slaText = diffHoras > 72 ? '<span class="badge bg-danger">Vencido</span>' : `<span class="badge bg-success">${Math.round(24 - (diffHoras % 24))}h</span>`;

          tr.innerHTML = `
            <td class="fw-bold text-primary">${t.codigo}</td>
            <td><div class="fw-bold">${t.nombre_remitente}</div><div class="text-muted small">DNI: ${t.dni_remitente}</div></td>
            <td>${t.asunto}</td>
            <td><span class="badge ${badgeColor}">${t.estado}</span></td>
            <td>${t.area_destino}</td>
            <td>${slaText}</td>
            <td>${botones}</td>
          `;
        } else {
          tr.innerHTML = `
            <td class="fw-bold text-primary">${t.codigo}</td>
            <td>${t.asunto}</td>
            <td><span class="badge ${badgeColor} px-3 py-2 rounded-pill">${t.estado}</span></td>
            <td>${t.area_destino}</td>
            <td>${new Date(t.fecha_registro).toLocaleDateString()}</td>
            <td>${botones}</td>
          `;
        }
        tbody.appendChild(tr);
      });
    } catch (error) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger">${error.message}</td></tr>`;
    }
  }

  window.abrirDetalle = async (tramiteJson) => {
    const t = JSON.parse(decodeURIComponent(tramiteJson));
    idTramiteActual = t.id; 

    document.getElementById('btnDarCargo').classList.add('d-none');
    document.getElementById('btnObservar').classList.add('d-none');
    document.getElementById('btnAbrirDerivar').classList.add('d-none');

    if (user.rol_id !== 4) {
      if (t.estado === 'REGISTRADO') {
        document.getElementById('btnDarCargo').classList.remove('d-none');
      } else if (t.estado !== 'ARCHIVADO') {
        document.getElementById('btnObservar').classList.remove('d-none');
        document.getElementById('btnAbrirDerivar').classList.remove('d-none');
      }
    }

    document.getElementById('detalleCodigoTitle').textContent = `Expediente: ${t.codigo}`;
    document.getElementById('detalleSolicitante').innerHTML = `<i class="fa-solid fa-user"></i> Solicitante: <strong>${t.nombre_remitente}</strong> (DNI: ${t.dni_remitente})`;
    document.getElementById('detalleEstado').textContent = t.estado;
    document.getElementById('detalleAsunto').textContent = t.asunto;
    document.getElementById('detalleDescripcion').innerHTML = t.descripcion ? t.descripcion.replace(/\n/g, '<br>') : 'Sin descripción detallada.';
    document.getElementById('detallePrioridad').textContent = t.prioridad || 'MEDIA';
    document.getElementById('detalleAreaActual').textContent = t.area_destino;

    const timeline = document.getElementById('listaTimeline');
    const selectDocs = document.getElementById('selectDocumentos');
    const iframePdf = document.getElementById('pdfViewer');
    const placeholderPdf = document.getElementById('pdfPlaceholder');
    
    timeline.innerHTML = '<p class="text-center text-muted"><i class="fa-solid fa-spinner fa-spin"></i> Cargando historial...</p>';
    selectDocs.innerHTML = '<option value="">Cargando documentos...</option>';
    iframePdf.style.display = 'none';
    iframePdf.src = '';
    placeholderPdf.style.display = 'block';

    modalDetalle.show();

    try {
      const historial = await apiFetch(`/tramites/${t.id}/historial`);
      timeline.innerHTML = '';
      
      historial.reverse().forEach(h => {
        let iconClass = 'bg-primary'; 
        let iconFa = 'fa-file-lines';
        if (h.accion === 'DERIVACION') { iconClass = 'bg-info'; iconFa = 'fa-share'; }
        if (h.accion === 'CAMBIO_ESTADO' || h.accion === 'RESPUESTA') { iconClass = 'bg-success'; iconFa = 'fa-check'; }
        if (h.accion === 'OBSERVACION') { iconClass = 'bg-warning text-dark'; iconFa = 'fa-triangle-exclamation'; }

        timeline.innerHTML += `
          <div class="d-flex mb-4 position-relative">
            <div class="me-3 position-relative z-2">
              <div class="rounded-circle ${iconClass} text-white d-flex align-items-center justify-content-center shadow-sm" style="width: 35px; height: 35px;">
                <i class="fa-solid ${iconFa}"></i>
              </div>
            </div>
            <div class="pb-3 border-bottom w-100">
              <div class="d-flex justify-content-between align-items-center mb-1">
                <strong class="text-capitalize">${h.accion.toLowerCase()}</strong>
                <small class="text-muted">${new Date(h.created_at).toLocaleString()}</small>
              </div>
              <div class="text-muted small mb-1">${h.comentario || 'Sin proveído/observación.'}</div>
              <div class="text-secondary small fw-bold">
                <i class="fa-regular fa-building me-1"></i> ${h.area || 'N/A'} 
                <span class="text-muted fw-normal ms-2">| <i class="fa-regular fa-user me-1"></i> ${h.usuario || 'Sistema'}</span>
              </div>
            </div>
          </div>
        `;
      });

      const documentos = await apiFetch(`/tramites/${t.id}/documentos`).catch(() => []); 
      selectDocs.innerHTML = '';
      if (!documentos || documentos.length === 0) {
        selectDocs.innerHTML = '<option value="">No hay documentos adjuntos</option>';
      } else {
        selectDocs.innerHTML = '<option value="">Seleccione un documento...</option>';
        documentos.forEach(doc => {
          selectDocs.innerHTML += `<option value="${doc.url || '#'}">${doc.nombre}</option>`;
        });
        if (documentos.length > 0 && documentos[0].url) {
            selectDocs.value = documentos[0].url;
            cargarPdf(documentos[0].url);
        }
      }
    } catch (e) {
      timeline.innerHTML = `<p class="text-danger">Error al cargar historial: ${e.message}</p>`;
    }
  };

  document.getElementById('selectDocumentos').addEventListener('change', (e) => {
    if (e.target.value) cargarPdf(e.target.value);
    else {
      document.getElementById('pdfViewer').style.display = 'none';
      document.getElementById('pdfPlaceholder').style.display = 'block';
    }
  });

  function cargarPdf(url) {
    const iframe = document.getElementById('pdfViewer');
    const placeholder = document.getElementById('pdfPlaceholder');
    iframe.src = url;
    iframe.style.display = 'block';
    placeholder.style.display = 'none';
  }

  window.validarTramite = async (id) => {
    if (!confirm("¿Está seguro de validar este trámite y generar el cargo oficial? El estado cambiará a EN PROCESO.")) return;
    try {
      await apiFetch(`/tramites/${id}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'EN_PROCESO', comentario: 'Mesa de Partes: Trámite validado y con cargo generado.' })
      });
      alert('Cargo generado exitosamente. Se ha notificado al ciudadano.');
      if(idTramiteActual === id) modalDetalle.hide();
      cargarTramites(); cargarKPIs(); 
    } catch (error) { alert('Error al validar: ' + error.message); }
  };

  document.getElementById('btnDarCargo').addEventListener('click', () => window.validarTramite(idTramiteActual));

  document.getElementById('btnObservar').addEventListener('click', async () => {
    if (!idTramiteActual) return;
    const motivo = prompt("Ingrese el motivo de la observación:");
    if (!motivo || motivo.trim() === "") return;
    try {
      await apiFetch(`/tramites/${idTramiteActual}/estado`, {
        method: 'PATCH',
        body: JSON.stringify({ estado: 'OBSERVADO', comentario: motivo })
      });
      alert('Trámite marcado como OBSERVADO.');
      modalDetalle.hide();
      if (modoBandeja) cargarTramites();
      cargarKPIs();
    } catch (error) { alert('Error: ' + error.message); }
  });

  document.getElementById('btnAbrirDerivar').addEventListener('click', async () => {
    if (!idTramiteActual) return;
    modalDetalle.hide(); 
    modalDerivar.show(); 
    const select = document.getElementById('selectAreaDerivar');
    if (select.options.length <= 1) {
      try {
        const areas = await apiFetch('/areas');
        select.innerHTML = '<option value="">Seleccione área destino...</option>';
        areas.forEach(a => {
          select.innerHTML += `<option value="${a.id}">${a.siglas} - ${a.nombre}</option>`;
        });
      } catch (e) { console.error(e); }
    }
  });

  window.abrirDerivarRapido = (tramiteJson) => {
    const t = JSON.parse(decodeURIComponent(tramiteJson));
    idTramiteActual = t.id;
    document.getElementById('btnAbrirDerivar').click(); 
  };

  document.getElementById('selectAreaDerivar').addEventListener('change', (e) => {
    const text = e.target.options[e.target.selectedIndex].text;
    if(text) document.getElementById('destinoNombre').textContent = text.split(' - ')[1] || text;
  });

  document.getElementById('btnConfirmarDerivar').addEventListener('click', async () => {
    const areaDestino = document.getElementById('selectAreaDerivar').value;
    if (!areaDestino) return alert("Debe seleccionar un área destino.");
    try {
      await apiFetch(`/tramites/${idTramiteActual}/derivar`, {
        method: 'POST',
        body: JSON.stringify({ 
          area_destino_id: parseInt(areaDestino), 
          comentario: 'Derivado desde el panel',
          prioridad: document.getElementById('prioridadDerivar').value
        })
      });
      alert('Expediente derivado correctamente.');
      modalDerivar.hide();
      if (modoBandeja) cargarTramites();
      cargarKPIs();
    } catch (error) { alert('Error al derivar: ' + error.message); }
  });

  // ==========================================
  // LÓGICA DEL FUT Y EL TUPA
  // ==========================================
  
  // Función para calcular días hábiles (excluyendo sábados y domingos)
  function calcularFechaHabil(dias) {
    let fecha = new Date();
    let diasAgregados = 0;
    while (diasAgregados < dias) {
      fecha.setDate(fecha.getDate() + 1);
      if (fecha.getDay() !== 0 && fecha.getDay() !== 6) {
        diasAgregados++;
      }
    }
    return fecha.toISOString().split('T')[0];
  }

  document.getElementById('btnNuevoTramite').addEventListener('click', async () => {
    document.getElementById('formNuevoTramite').reset();
    modalNuevo.show();

    // Cargar áreas globales para el mapeo
    if(areasGlobales.length === 0) {
       areasGlobales = await apiFetch('/areas');
    }

    // Llenar el select del TUPA
    const selectTupa = document.getElementById('tipoTramite');
    selectTupa.innerHTML = '<option value="">Seleccione un procedimiento...</option>';
    catalogoTUPA.forEach((t, index) => {
      selectTupa.innerHTML += `<option value="${index}">${t.codigo} - ${t.nombre} (S/ ${t.costo.toFixed(2)})</option>`;
    });

    // Autocompletar si el usuario logueado tiene datos
    if(user.nombres) {
      document.getElementById('futNombres').value = user.nombres;
      document.getElementById('futApPat').value = user.apellidos.split(' ')[0] || '';
      document.getElementById('futApMat').value = user.apellidos.split(' ')[1] || '';
      document.getElementById('futDni').value = user.dni || '';
      document.getElementById('futEmail').value = user.email || '';
    }
    
    document.getElementById('futFechaLimite').value = '';
    document.getElementById('selectAreaDestino').innerHTML = '<option value="">Se asignará...</option>';
  });

  // Evento al cambiar el procedimiento TUPA
  document.getElementById('tipoTramite').addEventListener('change', (e) => {
    const index = e.target.value;
    if (index === "") {
      document.getElementById('infoTupa').innerHTML = '';
      document.getElementById('futFechaLimite').value = '';
      document.getElementById('selectAreaDestino').innerHTML = '<option value="">Se asignará...</option>';
      return;
    }

    const tupa = catalogoTUPA[index];
    
    // 1. Mostrar Info
    document.getElementById('infoTupa').innerHTML = `Costo: S/ ${tupa.costo.toFixed(2)} | Plazo: ${tupa.plazo} días hábiles`;
    
    // 2. Calcular Fecha Límite
    document.getElementById('futFechaLimite').value = calcularFechaHabil(tupa.plazo);

    // 3. Asignar Área automáticamente
    const areaAsignada = areasGlobales.find(a => a.siglas === tupa.area);
    if(areaAsignada) {
      document.getElementById('selectAreaDestino').innerHTML = `<option value="${areaAsignada.id}" selected>${areaAsignada.nombre}</option>`;
    }
  });

  document.getElementById('btnGuardarTramite').addEventListener('click', async () => {
    const btn = document.getElementById('btnGuardarTramite');
    
    const apPat = document.getElementById('futApPat').value;
    const apMat = document.getElementById('futApMat').value;
    const nombres = document.getElementById('futNombres').value;
    const dni = document.getElementById('futDni').value;
    const email = document.getElementById('futEmail').value;
    const telefono = document.getElementById('futTelefono').value;
    const domicilio = document.getElementById('futDomicilio').value;
    
    const condicion = document.getElementById('futCondicion').value;
    const carrera = document.getElementById('futCarrera').value;
    const semestre = document.getElementById('futSemestre').value;
    
    const areaId = document.getElementById('selectAreaDestino').value;
    const indexTupa = document.getElementById('tipoTramite').value;
    const asunto = document.getElementById('futAsunto').value;
    const fundamentacion = document.getElementById('futFundamentacion').value;
    const fechaLimite = document.getElementById('futFechaLimite').value;

    if (!areaId || !asunto || !dni || !apPat || !nombres || !fundamentacion || indexTupa === "") {
      return alert("Por favor, complete los campos obligatorios del FUT (incluyendo el TUPA).");
    }
    if (dni.length !== 8) {
      return alert("El DNI debe tener 8 dígitos.");
    }

    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Enviando...';

    const tupaData = catalogoTUPA[indexTupa];
    const descripcionCompleta = `[TUPA: ${tupaData.codigo} - ${tupaData.nombre} | Costo: S/ ${tupaData.costo}]\n\n[FUNDAMENTACIÓN]\n${fundamentacion}\n\n[DATOS ACADÉMICOS]\nCondición: ${condicion}\nCarrera: ${carrera || 'N/A'}\nSemestre: ${semestre || 'N/A'}\nDomicilio: ${domicilio || 'N/A'}`;

    try {
      await apiFetch('/tramites', {
        method: 'POST',
        body: JSON.stringify({
          asunto: asunto,
          descripcion: descripcionCompleta,
          tipo: tupaData.nombre, // Usamos el nombre del TUPA como tipo
          prioridad: 'MEDIA',
          dni_remitente: dni,
          nombre_remitente: `${apPat} ${apMat}, ${nombres}`,
          email_remitente: email,
          telefono_remitente: telefono,
          area_destino_id: parseInt(areaId),
          fecha_limite: fechaLimite // <-- Enviamos la fecha calculada al backend
        })
      });

      alert('¡Trámite registrado exitosamente!');
      modalNuevo.hide();
      
      if (modoBandeja) cargarTramites();
      else menuMios.click(); 
      
      cargarKPIs();

    } catch (error) {
      alert('Error al registrar: ' + error.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-paper-plane me-1"></i> Enviar Trámite';
    }
  });

    // NUEVO USUARIO
  document.getElementById('btnNuevoUsuario').addEventListener('click', async () => {
    document.getElementById('formNuevoUsuario').reset();
    modalNuevoUsuario.show();
    const selectArea = document.getElementById('nuevoArea');
    selectArea.innerHTML = '<option value="">Cargando...</option>';
    document.getElementById('divAreaUsuario').classList.remove('d-none');
    
    try {
      const areas = await apiFetch('/areas');
      selectArea.innerHTML = '<option value="">Seleccione un área...</option>';
      areas.forEach(a => {
        selectArea.innerHTML += `<option value="${a.id}">${a.nombre}</option>`;
      });
    } catch (error) {
      selectArea.innerHTML = '<option value="">Error al cargar</option>';
    }
  });

  // Función auxiliar para quitar acentos y espacios
  function limpiarTexto(texto) {
    return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, '');
  }

  // AUTOGENERAR EL CORREO
  function generarCorreo() {
    const rol = document.getElementById('nuevoRol').value;
    const nombres = document.getElementById('nuevoNombres').value;
    const apellidos = document.getElementById('nuevoApellidos').value;
    const dni = document.getElementById('nuevoDni').value;
    const emailInput = document.getElementById('nuevoEmail');

    const dominio = '@iestpramoncopaja.edu.pe';

    if (rol === '4') {
      // Si es alumno, usar el DNI
      if (dni.length === 8) {
        emailInput.value = dni + dominio;
      } else {
        emailInput.value = '';
      }
    } else {
      // Si es personal, usar nombre y primer apellido
      if (nombres && apellidos) {
        const nombreLimpio = limpiarTexto(nombres.split(' ')[0]); // Solo el primer nombre
        const apellidoLimpio = limpiarTexto(apellidos.split(' ')[0]); // Solo el primer apellido
        emailInput.value = nombreLimpio + apellidoLimpio + dominio;
      } else {
        emailInput.value = '';
      }
    }
  }

  // Escuchar cambios en los inputs para autogenerar el correo
  document.getElementById('nuevoNombres').addEventListener('input', generarCorreo);
  document.getElementById('nuevoApellidos').addEventListener('input', generarCorreo);
  document.getElementById('nuevoDni').addEventListener('input', generarCorreo);

  // Cambiar el campo de correo a solo lectura (para que no lo modifiquen por error)
  document.getElementById('nuevoEmail').setAttribute('readonly', true);
  document.getElementById('nuevoEmail').classList.add('bg-light');

  // Mostrar/Ocultar área según el rol
  document.getElementById('nuevoRol').addEventListener('change', (e) => {
    const divArea = document.getElementById('divAreaUsuario');
    if (e.target.value === '4') {
      divArea.classList.add('d-none');
    } else {
      divArea.classList.remove('d-none');
    }
    generarCorreo(); // Volver a generar el correo al cambiar de rol
  });

  document.getElementById('btnGuardarUsuario').addEventListener('click', async () => {
    const btn = document.getElementById('btnGuardarUsuario');
    const datos = {
      nombres: document.getElementById('nuevoNombres').value,
      apellidos: document.getElementById('nuevoApellidos').value,
      email: document.getElementById('nuevoEmail').value, // Ahora se toma del input autogenerado
      password: document.getElementById('nuevoPassword').value,
      dni: document.getElementById('nuevoDni').value,
      rol_id: parseInt(document.getElementById('nuevoRol').value),
      area_id: document.getElementById('nuevoArea').value ? parseInt(document.getElementById('nuevoArea').value) : null
    };

    if (!datos.nombres || !datos.email || !datos.password || !datos.dni) return alert("Complete todos los campos.");
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Creando...';

    try {
      await apiFetch('/usuarios', { method: 'POST', body: JSON.stringify(datos) });
      alert(`¡Usuario creado exitosamente!\n\nEl correo de acceso es: ${datos.email}\nContraseña: ${datos.password}`);
      modalNuevoUsuario.hide();
      cargarUsuarios(); 
    } catch (error) {
      alert('Error al crear usuario: ' + error.message);
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i class="fa-solid fa-floppy-disk me-1"></i> Guardar Usuario';
    }
  });

});