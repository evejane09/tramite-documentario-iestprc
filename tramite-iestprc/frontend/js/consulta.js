document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('consultaForm');
  const resultadoDiv = document.getElementById('resultado');
  const btnBuscar = document.getElementById('btnBuscar');

  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const codigo = document.getElementById('codigo').value.trim().toUpperCase();
    const dni = document.getElementById('dni').value.trim();

    if (!/^[0-9]{8}$/.test(dni)) {
      resultadoDiv.innerHTML = `
        <div class="alert alert-danger rounded-3 small fw-semibold mb-0">
          <i class="fa-solid fa-circle-exclamation me-1"></i> El DNI debe tener exactamente 8 dígitos numéricos.
        </div>`;
      return;
    }

    try {
      btnBuscar.disabled = true;
      btnBuscar.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Consultando...';
      resultadoDiv.innerHTML = '';

      const baseUrl = typeof API_URL !== 'undefined' ? API_URL : 'http://localhost:3000/api';
      const resp = await fetch(`${baseUrl}/public/tramite/${encodeURIComponent(codigo)}?dni=${encodeURIComponent(dni)}`);
      const data = await resp.json();

      if (!resp.ok) {
        throw new Error(data.error || 'No se encontró ningún expediente con ese código y DNI.');
      }

      const t = data.tramite || data;
      const historial = Array.isArray(data.historial) ? data.historial : (Array.isArray(t.historial) ? t.historial : []);
      const estadoTexto = (t.estado || t.estado_actual || 'REGISTRADO').toUpperCase();
      const areaTexto = t.area_actual || t.area_destino || 'Mesa de Partes';

      let badgeClass = 'bg-primary-subtle text-primary border border-primary-subtle';
      if (estadoTexto === 'OBSERVADO') badgeClass = 'bg-warning-subtle text-warning-emphasis border border-warning-subtle';
      else if (['ATENDIDO', 'ENTREGADO'].includes(estadoTexto)) badgeClass = 'bg-success-subtle text-success border border-success-subtle';
      else if (['RECHAZADO', 'ARCHIVADO'].includes(estadoTexto)) badgeClass = 'bg-secondary-subtle text-secondary';

      const tJson = encodeURIComponent(JSON.stringify({
        codigo: t.codigo || codigo,
        dni,
        asunto: t.asunto,
        estado: estadoTexto,
        area: areaTexto,
        fecha_registro: t.fecha_registro || t.created_at
      }));

      resultadoDiv.innerHTML = `
        <div class="bg-white border rounded-4 p-4 shadow-sm">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 border-bottom pb-3 mb-3">
            <div>
              <span class="text-muted small d-block">Expediente encontrado</span>
              <h4 class="fw-bold text-primary mb-0">${t.codigo || codigo}</h4>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge-pill-custom ${badgeClass} px-3 py-2">${estadoTexto.replace('_', ' ')}</span>
              <button type="button" class="btn btn-sm btn-outline-dark rounded-3 fw-semibold" onclick="imprimirCargoPublico('${tJson}')">
                <i class="fa-solid fa-print me-1"></i> Cargo
              </button>
            </div>
          </div>

          <div class="row g-3 mb-3">
            <div class="col-12">
              <small class="text-uppercase text-muted fw-bold d-block" style="font-size: 0.7rem;">Asunto</small>
              <div class="fw-bold text-dark">${t.asunto || '-'}</div>
            </div>
            <div class="col-md-6">
              <small class="text-uppercase text-muted fw-bold d-block" style="font-size: 0.7rem;">Oficina Actual</small>
              <div class="fw-semibold text-primary"><i class="fa-regular fa-building me-1"></i> ${areaTexto}</div>
            </div>
            <div class="col-md-6">
              <small class="text-uppercase text-muted fw-bold d-block" style="font-size: 0.7rem;">Fecha de Registro</small>
              <div class="text-dark small fw-medium">${new Date(t.fecha_registro || t.created_at).toLocaleString('es-PE')}</div>
            </div>
          </div>

          ${t.observacion ? `
            <div class="alert alert-warning py-2 px-3 small mb-3">
              <i class="fa-solid fa-circle-info me-1"></i> <strong>Detalle / Observación:</strong> ${t.observacion}
            </div>
          ` : ''}

          <div class="border-top pt-3 mt-2">
            <h6 class="fw-bold text-dark mb-3"><i class="fa-solid fa-timeline text-primary me-2"></i> Línea de Tiempo</h6>
            <div class="timeline-container">
              ${historial.length === 0
                ? '<p class="text-muted small mb-0">Sin movimientos adicionales.</p>'
                : historial.map(h => `
                  <div class="mb-3 position-relative ps-3">
                    <div class="d-flex justify-content-between align-items-center">
                      <strong class="small text-dark">${(h.accion || 'MOVIMIENTO').replace('_', ' ')} ${h.estado_nuevo ? `→ ${h.estado_nuevo}` : ''}</strong>
                      <small class="text-muted" style="font-size: 0.72rem;">${new Date(h.fecha || h.created_at).toLocaleString('es-PE')}</small>
                    </div>
                    <div class="text-muted small">${h.comentario || ''}</div>
                    <div class="text-primary fw-semibold" style="font-size: 0.72rem;">Oficina: ${h.area || 'Mesa de Partes'}</div>
                  </div>
                `).join('')}
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      resultadoDiv.innerHTML = `
        <div class="alert alert-danger rounded-3 small fw-semibold mb-0">
          <i class="fa-solid fa-triangle-exclamation me-1"></i> ${err.message}
        </div>`;
    } finally {
      btnBuscar.disabled = false;
      btnBuscar.innerHTML = '<i class="fa-solid fa-magnifying-glass me-2"></i> Buscar Trámite';
    }
  });
});

window.imprimirCargoPublico = (tJson) => {
  const t = JSON.parse(decodeURIComponent(tJson));
  const fechaFormateada = new Date(t.fecha_registro).toLocaleString('es-PE', {
    dateStyle: 'long',
    timeStyle: 'medium'
  });

  const ventana = window.open('', '_blank', 'width=820,height=680');
  ventana.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Constancia de Seguimiento - ${t.codigo}</title>
      <style>
        body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; margin: 36px; }
        .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 22px; }
        .header h2 { margin: 0; font-size: 18px; color: #0f172a; text-transform: uppercase; }
        .header p { margin: 4px 0 0; font-size: 13px; color: #475569; }
        .badge-codigo { background: #eff6ff; border: 1.5px solid #1d4ed8; color: #1d4ed8; padding: 10px 18px; border-radius: 8px; display: inline-block; font-size: 18px; font-weight: bold; margin: 12px 0; }
        table { width: 100%; border-collapse: collapse; margin-top: 14px; }
        td { padding: 10px 12px; border: 1px solid #cbd5e1; font-size: 13px; }
        td.label { width: 32%; background: #f8fafc; font-weight: bold; color: #334155; }
        @media print { .no-print { display: none; } }
      </style>
    </head>
    <body>
      <div class="header">
        <h2>Instituto de Educación Superior Tecnológico Público "Ramón Copaja"</h2>
        <p>Mesa de Partes Virtual · Tarata - Tacna</p>
        <div class="badge-codigo">EXPEDIENTE N° ${t.codigo}</div>
        <div style="font-size: 12px; font-weight: bold;">CONSTANCIA DE ESTADO DE TRÁMITE</div>
      </div>
      <table>
        <tr><td class="label">Fecha y Hora de Registro:</td><td>${fechaFormateada}</td></tr>
        <tr><td class="label">DNI del Solicitante:</td><td>${t.dni}</td></tr>
        <tr><td class="label">Asunto:</td><td><strong>${t.asunto}</strong></td></tr>
        <tr><td class="label">Oficina Actual:</td><td>${t.area}</td></tr>
        <tr><td class="label">Estado Actual:</td><td><strong>${t.estado}</strong></td></tr>
      </table>
      <div class="no-print" style="text-align: center; margin-top: 24px;">
        <button onclick="window.print()" style="background:#1d4ed8; color:#fff; border:none; padding:10px 22px; border-radius:6px; font-size:14px; cursor:pointer; font-weight:bold;">
          Imprimir / Guardar PDF
        </button>
      </div>
    </body>
    </html>
  `);
  ventana.document.close();
};