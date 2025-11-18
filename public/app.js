document.addEventListener('DOMContentLoaded', () => {
  // ===== VISTAS =====
  const viewLogin = document.getElementById('view-login');
  const viewApp = document.getElementById('view-app');

  viewLogin.style.display = 'flex';
  viewApp.style.display = 'none';

  // ===== LOGIN =====
  const loginForm = document.getElementById('form-login');
  const loginError = document.getElementById('login-error');

  const ADMIN_EMAIL = 'admin@onebot.com';
  const ADMIN_PASS = '123456';

  // ===== UTILIDAD API =====
  async function api(url, options = {}) {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options
    });

    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(text || 'Error en la petición');
    }

    return resp.json();
  }

  // ===== LOGIN SUBMIT =====
  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const email = document.getElementById('login-email').value.trim();
    const pass = document.getElementById('login-password').value.trim();

    if (email === ADMIN_EMAIL && pass === ADMIN_PASS) {
      loginError.textContent = '';
      viewLogin.style.display = 'none';
      viewApp.style.display = 'block';

      cargarDashboard();
      cargarPedidos();
      cargarTransportadoras(); // dejamos todo listo
    } else {
      loginError.textContent = 'Credenciales incorrectas';
    }
  });

  // ===== MENÚ LATERAL =====
  const menuItems = document.querySelectorAll('.menu-item');
  const sections = document.querySelectorAll('.section');

  menuItems.forEach((btn) => {
    btn.addEventListener('click', () => {
      menuItems.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      const sectionId = 'section-' + btn.dataset.section;
      sections.forEach((sec) => {
        if (sec.id === sectionId) {
          sec.classList.add('visible');
        } else {
          sec.classList.remove('visible');
        }
      });

      if (btn.dataset.section === 'dashboard') {
        cargarDashboard();
      }
      if (btn.dataset.section === 'pedidos') {
        cargarPedidos();
      }
      if (btn.dataset.section === 'avance') {
        cargarAvanceGuias();
      }
      if (btn.dataset.section === 'novedades') {
        cargarNovedades();
      }
      if (btn.dataset.section === 'transportadoras') {
        cargarTransportadoras();
      }
      if (btn.dataset.section === 'chat') {
        // nos aseguramos de tener las guías cargadas para mostrar info
        (async () => {
          await refrescarGuiasCache();
          renderObChat();
        })();
      }
    });
  });

  // ===== DASHBOARD =====
  async function cargarDashboard() {
    try {
      const data = await api('/api/metrics');

      document.getElementById('metric-total-pedidos').textContent =
        data.totalPedidos;
      document.getElementById('metric-pedidos-nuevo').textContent =
        data.pedidosPorEstado.nuevo;
      document.getElementById('metric-pedidos-confirmado').textContent =
        data.pedidosPorEstado.confirmado;
      document.getElementById('metric-pedidos-enviado').textContent =
        data.pedidosPorEstado.enviado;

      document.getElementById('metric-total-guias').textContent =
        data.totalGuias;
      document.getElementById('metric-guias-novedad').textContent =
        data.guiasPorEstado.novedad;
    } catch (err) {
      console.error('Error cargando métricas:', err);
    }
  }

  // =========================================================
  // ===============   PEDIDOS (MÓDULO 1)   ==================
  // =========================================================

  // ===== PEDIDOS: DOM =====
  const filtroEstadoPedido = document.getElementById('filtro-estado-pedido');
  const filtroNombre = document.getElementById('filtro-nombre');
  const filtroTelefono = document.getElementById('filtro-telefono');
  const filtroNumeroGuia = document.getElementById('filtro-numero-guia');
  const filtroConGuia = document.getElementById('filtro-con-guia');

  const btnAplicarFiltros = document.getElementById('btn-aplicar-filtros');
  const btnLimpiarFiltros = document.getElementById('btn-limpiar-filtros');
  const btnGenerarGuias = document.getElementById('btn-generar-guias');

  const tablaPedidosBody = document.querySelector('#tabla-pedidos tbody');

  const btnNuevoPedido = document.getElementById('btn-nuevo-pedido');
  const pedidoFormWrapper = document.getElementById('pedido-form-wrapper');
  const pedidoFormTitle = document.getElementById('pedido-form-title');
  const formPedido = document.getElementById('form-pedido');
  const pedidoIdInput = document.getElementById('pedido-id');
  const pedidoNombreInput = document.getElementById('pedido-nombre');
  const pedidoTelefonoInput = document.getElementById('pedido-telefono');
  const pedidoProductoInput = document.getElementById('pedido-producto');
  const pedidoTotalInput = document.getElementById('pedido-total');
  const pedidoEstadoSelect = document.getElementById('pedido-estado');
  const pedidoProvinciaSelect = document.getElementById('pedido-provincia');
  const pedidoCiudadSelect = document.getElementById('pedido-ciudad');
  const pedidoMensaje = document.getElementById('pedido-form-mensaje');
  const btnCancelarPedido = document.getElementById('btn-cancelar-pedido');

  // Modal generar guías
  const guiasModal = document.getElementById('guias-modal');
  const listaTransportadoras = document.getElementById('lista-transportadoras');
  const btnConfirmarGuias = document.getElementById('btn-confirmar-guias');
  const btnCancelarGuias = document.getElementById('btn-cancelar-guias');
  const guiasMensaje = document.getElementById('guias-mensaje');

  let pedidosCache = [];
  let transportadorasCache = [];
  let guiasCache = []; // para Avance / Novedades
  const mapaNovedades = {}; // { [guiaId]: {guiaId, fechaNovedad, estado, mensajes[]} }

  // ===== PROVINCIAS / CIUDADES =====
  const PROVINCIAS_EC = {
    "Azuay": ["Cuenca", "Gualaceo", "Paute"],
    "Bolívar": ["Guaranda", "San Miguel", "Chillanes"],
    "Cañar": ["Azogues", "La Troncal", "Cañar"],
    "Carchi": ["Tulcán", "Montúfar", "Espejo"],
    "Chimborazo": ["Riobamba", "Guano", "Alausí"],
    "Cotopaxi": ["Latacunga", "Salcedo", "La Maná"],
    "El Oro": ["Machala", "Pasaje", "Santa Rosa"],
    "Esmeraldas": ["Esmeraldas", "Atacames", "Quinindé"],
    "Galápagos": ["Puerto Ayora", "Puerto Baquerizo", "Isabela"],
    "Guayas": ["Guayaquil", "Durán", "Samborondón"],
    "Imbabura": ["Ibarra", "Otavalo", "Cotacachi"],
    "Loja": ["Loja", "Catamayo", "Macará"],
    "Los Ríos": ["Babahoyo", "Quevedo", "Ventanas"],
    "Manabí": ["Portoviejo", "Manta", "Chone"],
    "Morona Santiago": ["Macas", "Sucúa", "Gualaquiza"],
    "Napo": ["Tena", "Archidona", "El Chaco"],
    "Orellana": ["Francisco de Orellana", "La Joya de los Sachas", "Loreto"],
    "Pastaza": ["Puyo", "Mera", "Santa Clara"],
    "Pichincha": ["Quito", "Cayambe", "Rumiñahui"],
    "Santa Elena": ["Santa Elena", "La Libertad", "Salinas"],
    "Santo Domingo de los Tsáchilas": ["Santo Domingo", "Luz de América", "Alluriquín"],
    "Sucumbíos": ["Nueva Loja", "Shushufindi", "Cuyabeno"],
    "Tungurahua": ["Ambato", "Baños", "Pelileo"],
    "Zamora Chinchipe": ["Zamora", "Yantzaza", "Zumba"]
  };

  function cargarProvincias() {
    pedidoProvinciaSelect.innerHTML = '';

    const optDefault = document.createElement('option');
    optDefault.value = '';
    optDefault.textContent = 'Seleccione provincia';
    optDefault.disabled = true;
    optDefault.selected = true;
    pedidoProvinciaSelect.appendChild(optDefault);

    Object.keys(PROVINCIAS_EC).forEach((prov) => {
      const opt = document.createElement('option');
      opt.value = prov;
      opt.textContent = prov;
      pedidoProvinciaSelect.appendChild(opt);
    });
  }

  function cargarCiudades(provincia) {
    pedidoCiudadSelect.innerHTML = '';

    const optDefault = document.createElement('option');
    optDefault.value = '';
    optDefault.textContent = 'Seleccione ciudad';
    optDefault.disabled = true;
    optDefault.selected = true;
    pedidoCiudadSelect.appendChild(optDefault);

    const ciudades = PROVINCIAS_EC[provincia] || [];
    ciudades.forEach((ciu) => {
      const opt = document.createElement('option');
      opt.value = ciu;
      opt.textContent = ciu;
      pedidoCiudadSelect.appendChild(opt);
    });
  }

  pedidoProvinciaSelect.addEventListener('change', () => {
    const prov = pedidoProvinciaSelect.value;
    if (prov) {
      cargarCiudades(prov);
    } else {
      pedidoCiudadSelect.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Seleccione ciudad';
      opt.disabled = true;
      opt.selected = true;
      pedidoCiudadSelect.appendChild(opt);
    }
  });

  cargarProvincias();

  // ===== BOTONES PEDIDOS =====
  btnNuevoPedido.addEventListener('click', () => {
    abrirFormularioNuevo();
  });

  btnCancelarPedido.addEventListener('click', () => {
    cerrarFormulario();
  });

  btnAplicarFiltros.addEventListener('click', () => {
    cargarPedidos();
  });

  btnLimpiarFiltros.addEventListener('click', () => {
    filtroEstadoPedido.value = '';
    filtroNombre.value = '';
    filtroTelefono.value = '';
    filtroNumeroGuia.value = '';
    filtroConGuia.value = '';
    cargarPedidos();
  });

  // ===== FORM PEDIDO =====
  formPedido.addEventListener('submit', async (e) => {
    e.preventDefault();
    pedidoMensaje.textContent = '';

    const payload = {
      nombreCliente: pedidoNombreInput.value.trim(),
      telefonoCliente: pedidoTelefonoInput.value.trim(),
      provincia: pedidoProvinciaSelect.value,
      ciudad: pedidoCiudadSelect.value,
      producto: pedidoProductoInput.value.trim(),
      total: parseFloat(pedidoTotalInput.value),
      estadoPedido: pedidoEstadoSelect.value
    };

    try {
      if (!pedidoIdInput.value) {
        await api('/api/pedidos', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        pedidoMensaje.textContent = 'Pedido creado correctamente.';
      } else {
        await api(`/api/pedidos/${pedidoIdInput.value}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        pedidoMensaje.textContent = 'Pedido actualizado correctamente.';
      }

      await cargarPedidos();
      await cargarDashboard();

      setTimeout(() => {
        cerrarFormulario();
      }, 600);
    } catch (err) {
      console.error(err);
      pedidoMensaje.textContent = 'Error al guardar el pedido.';
    }
  });

  function abrirFormularioNuevo() {
    pedidoFormTitle.textContent = 'Nuevo pedido';
    pedidoIdInput.value = '';
    pedidoNombreInput.value = '';
    pedidoTelefonoInput.value = '';
    pedidoProductoInput.value = '';
    pedidoTotalInput.value = '';
    pedidoEstadoSelect.value = 'nuevo';
    pedidoMensaje.textContent = '';

    pedidoProvinciaSelect.value = '';
    pedidoCiudadSelect.innerHTML = '';
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'Seleccione ciudad';
    opt.disabled = true;
    opt.selected = true;
    pedidoCiudadSelect.appendChild(opt);

    pedidoFormWrapper.classList.remove('hidden');
  }

  function abrirFormularioEditar(pedido) {
    pedidoFormTitle.textContent = `Editar pedido #${pedido.id}`;
    pedidoIdInput.value = pedido.id;
    pedidoNombreInput.value = pedido.nombreCliente;
    pedidoTelefonoInput.value = pedido.telefonoCliente;
    pedidoProductoInput.value = pedido.producto;
    pedidoTotalInput.value = pedido.total;
    pedidoEstadoSelect.value = pedido.estadoPedido || 'nuevo';
    pedidoMensaje.textContent = '';

    if (pedido.provincia) {
      pedidoProvinciaSelect.value = pedido.provincia;
      cargarCiudades(pedido.provincia);
      if (pedido.ciudad) {
        pedidoCiudadSelect.value = pedido.ciudad;
      }
    } else {
      pedidoProvinciaSelect.value = '';
      pedidoCiudadSelect.innerHTML = '';
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Seleccione ciudad';
      opt.disabled = true;
      opt.selected = true;
      pedidoCiudadSelect.appendChild(opt);
    }

    pedidoFormWrapper.classList.remove('hidden');
  }

  function cerrarFormulario() {
    pedidoFormWrapper.classList.add('hidden');
  }

  // ===== CARGAR PEDIDOS =====
  async function cargarPedidos() {
    try {
      const params = new URLSearchParams();

      if (filtroEstadoPedido.value) {
        params.append('estadoPedido', filtroEstadoPedido.value);
      }
      if (filtroNombre.value.trim()) {
        params.append('nombreCliente', filtroNombre.value.trim());
      }
      if (filtroTelefono.value.trim()) {
        params.append('telefonoCliente', filtroTelefono.value.trim());
      }
      if (filtroNumeroGuia.value.trim()) {
        params.append('numeroGuia', filtroNumeroGuia.value.trim());
      }
      if (filtroConGuia.value) {
        params.append('conGuia', filtroConGuia.value);
      }

      const query = params.toString() ? `?${params.toString()}` : '';
      const data = await api('/api/pedidos' + query);
      pedidosCache = data;
      renderPedidosTabla();
    } catch (err) {
      console.error('Error cargando pedidos:', err);
    }
  }

  function renderEstadoPedido(estado) {
    if (estado === 'nuevo') {
      return `<span class="badge badge-nuevo">Nuevo</span>`;
    }
    if (estado === 'confirmado') {
      return `<span class="badge badge-confirmado">Confirmado</span>`;
    }
    if (estado === 'enviado') {
      return `<span class="badge badge-enviado">Enviado</span>`;
    }
    return estado || '';
  }

  function renderPedidosTabla() {
    tablaPedidosBody.innerHTML = '';

    if (!pedidosCache.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 9;
      td.textContent = 'No hay pedidos registrados.';
      tr.appendChild(td);
      tablaPedidosBody.appendChild(tr);
      return;
    }

    pedidosCache.forEach((p) => {
      const tr = document.createElement('tr');

      tr.innerHTML = `
        <td>${p.id}</td>
        <td>${p.nombreCliente}</td>
        <td>${p.telefonoCliente}</td>
        <td>${p.producto}</td>
        <td>$${Number(p.total).toFixed(2)}</td>
        <td>${renderEstadoPedido(p.estadoPedido)}</td>
        <td>${p.numeroGuia ? p.numeroGuia : '-'}</td>
        <td>${p.estadoGuia ? p.estadoGuia : '-'}</td>
        <td>
          <button class="action-btn action-edit" data-action="editar" data-id="${p.id}">Editar</button>
          <span class="estado-dropdown">
            <button class="action-btn action-estado" data-action="toggle-estado" data-id="${p.id}">
              Estados ▾
            </button>
            <select class="estado-select hidden" data-id="${p.id}">
              <option value="nuevo" ${p.estadoPedido === 'nuevo' ? 'selected' : ''}>Nuevo</option>
              <option value="confirmado" ${p.estadoPedido === 'confirmado' ? 'selected' : ''}>Confirmado</option>
              <option value="enviado" ${p.estadoPedido === 'enviado' ? 'selected' : ''}>Enviado</option>
            </select>
          </span>
        </td>
      `;

      tablaPedidosBody.appendChild(tr);
    });
  }

  // ===== CAMBIAR SOLO ESTADO DEL PEDIDO =====
  async function actualizarEstadoPedido(pedido, nuevoEstado) {
    try {
      await api(`/api/pedidos/${pedido.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          nombreCliente: pedido.nombreCliente,
          telefonoCliente: pedido.telefonoCliente,
          provincia: pedido.provincia || null,
          ciudad: pedido.ciudad || null,
          producto: pedido.producto,
          total: pedido.total,
          estadoPedido: nuevoEstado,
          numeroGuia: pedido.numeroGuia || null,
          estadoGuia: pedido.estadoGuia || null,
          transportadoraId: pedido.transportadoraId || null
        })
      });

      await cargarPedidos();
      await cargarDashboard();
    } catch (err) {
      console.error(err);
      alert('Error al actualizar el estado del pedido.');
    }
  }

  // ===== EVENTOS EN LA TABLA DE PEDIDOS =====
  tablaPedidosBody.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const id = btn.getAttribute('data-id');
    const action = btn.getAttribute('data-action');
    const pedido = pedidosCache.find((p) => String(p.id) === String(id));
    if (!pedido) return;

    if (action === 'editar') {
      abrirFormularioEditar(pedido);
    }

    if (action === 'toggle-estado') {
      const row = btn.closest('tr');
      const select = row.querySelector('.estado-select');
      if (!select) return;
      select.classList.toggle('hidden');
      if (!select.classList.contains('hidden')) {
        select.focus();
      }
    }
  });

  tablaPedidosBody.addEventListener('change', (e) => {
    const select = e.target.closest('.estado-select');
    if (!select) return;

    const id = select.dataset.id;
    const nuevoEstado = select.value;
    const pedido = pedidosCache.find((p) => String(p.id) === String(id));
    if (!pedido) return;

    select.classList.add('hidden');
    actualizarEstadoPedido(pedido, nuevoEstado);
  });

  // =========================================================
  // ======== TRANSPORTADORAS / GENERAR GUÍAS (PEDIDOS) ======
  // =========================================================

  // DOM Transportadoras (módulo)
  const btnNuevaTransportadora = document.getElementById('btn-nueva-transportadora');
  const transportadoraFormWrapper = document.getElementById('transportadora-form-wrapper');
  const transportadoraFormTitle = document.getElementById('transportadora-form-title');
  const formTransportadora = document.getElementById('form-transportadora');
  const transpNombreInput = document.getElementById('transp-nombre');
  const transpSecuencialInput = document.getElementById('transp-secuencial');
  const transpEfectividadInput = document.getElementById('transp-efectividad');
  const transpLogoUrlInput = document.getElementById('transp-logo-url');
  const btnCancelarTransportadora = document.getElementById('btn-cancelar-transportadora');
  const transportadoraFormMensaje = document.getElementById('transportadora-form-mensaje');
  const tablaTransportadorasBody = document.getElementById('tabla-transportadoras-body');

  async function cargarTransportadoras() {
    try {
      const data = await api('/api/transportadoras');
      transportadorasCache = data;
      renderTransportadorasModal();          // para el modal de generar guías
      poblarSelectTransportadorasAvance();   // para filtros de Avance
      poblarSelectTransportadorasNovedades();// para filtros de Novedades
      renderTransportadorasTabla();          // para el módulo Transportadoras
    } catch (err) {
      console.error('Error cargando transportadoras:', err);
    }
  }

  function renderTransportadorasModal() {
    if (!listaTransportadoras) return;
    listaTransportadoras.innerHTML = '';

    transportadorasCache.forEach((t) => {
      const label = document.createElement('label');
      label.className = 'carrier-card';

      label.innerHTML = `
        <span>
          <input type="radio" name="transportadora" value="${t.id}">
          <span class="carrier-main">${t.nombre}</span>
        </span>
        <span class="carrier-note">${
          t.efectividad != null ? `${t.efectividad}% efectividad último mes` : ''
        }</span>
      `;

      listaTransportadoras.appendChild(label);
    });
  }

  function abrirModalGuias() {
    guiasMensaje.textContent = '';
    guiasModal.classList.remove('hidden');
  }

  function cerrarModalGuias() {
    guiasModal.classList.add('hidden');
  }

  btnGenerarGuias.addEventListener('click', async () => {
    const candidatos = pedidosCache.filter(
      (p) => p.estadoPedido === 'confirmado' && !p.numeroGuia
    );

    if (!candidatos.length) {
      alert('No hay pedidos confirmados sin guía en la vista actual.');
      return;
    }

    if (!transportadorasCache.length) {
      await cargarTransportadoras();
    }

    if (!transportadorasCache.length) {
      alert('No hay transportadoras configuradas.');
      return;
    }

    abrirModalGuias();
  });

  btnCancelarGuias.addEventListener('click', () => {
    cerrarModalGuias();
  });

  btnConfirmarGuias.addEventListener('click', async () => {
    guiasMensaje.textContent = '';

    const radio = document.querySelector('input[name="transportadora"]:checked');
    if (!radio) {
      guiasMensaje.textContent = 'Selecciona una transportadora.';
      return;
    }

    const transportadoraId = radio.value;
    const idsPedidos = pedidosCache
      .filter((p) => p.estadoPedido === 'confirmado' && !p.numeroGuia)
      .map((p) => p.id);

    if (!idsPedidos.length) {
      guiasMensaje.textContent = 'Ya no hay pedidos válidos para generar guía.';
      return;
    }

    try {
      await api('/api/generar-guias', {
        method: 'POST',
        body: JSON.stringify({
          transportadoraId,
          idsPedidos
        })
      });

      guiasMensaje.textContent = 'Guías generadas correctamente.';
      await cargarPedidos();
      await cargarDashboard();
      await refrescarGuiasCache();

      setTimeout(() => {
        cerrarModalGuias();
      }, 700);
    } catch (err) {
      console.error(err);
      guiasMensaje.textContent = 'Error al generar las guías.';
    }
  });

  // ===== MÓDULO TRANSPORTADORAS =====

  function renderTransportadorasTabla() {
    if (!tablaTransportadorasBody) return;
    tablaTransportadorasBody.innerHTML = '';

    if (!transportadorasCache.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 5;
      td.textContent = 'No hay transportadoras registradas.';
      tr.appendChild(td);
      tablaTransportadorasBody.appendChild(tr);
      return;
    }

    transportadorasCache.forEach((t) => {
      const tr = document.createElement('tr');

      const logoHtml = t.logoUrl
        ? `<img src="${t.logoUrl}" alt="${t.nombre}" style="width:40px;height:40px;object-fit:contain;border-radius:4px;">`
        : '-';

      tr.innerHTML = `
        <td>${logoHtml}</td>
        <td>${t.nombre}</td>
        <td>${t.secuencial != null ? t.secuencial : '-'}</td>
        <td>${t.efectividad != null ? t.efectividad + '%' : '-'}</td>
        <td>${t.prefijoGuia || '-'}</td>
      `;

      tablaTransportadorasBody.appendChild(tr);
    });
  }

  function abrirModalTransportadora() {
    if (transportadoraFormTitle) {
      transportadoraFormTitle.textContent = 'Nueva transportadora';
    }
    if (transpNombreInput) transpNombreInput.value = '';
    if (transpSecuencialInput) transpSecuencialInput.value = '1';
    if (transpEfectividadInput) transpEfectividadInput.value = '';
    if (transpLogoUrlInput) transpLogoUrlInput.value = '';
    if (transportadoraFormMensaje) transportadoraFormMensaje.textContent = '';

    if (transportadoraFormWrapper) {
      transportadoraFormWrapper.classList.remove('hidden');
    }
  }

  function cerrarModalTransportadora() {
    if (transportadoraFormWrapper) {
      transportadoraFormWrapper.classList.add('hidden');
    }
  }

  if (btnNuevaTransportadora) {
    btnNuevaTransportadora.addEventListener('click', abrirModalTransportadora);
  }

  if (btnCancelarTransportadora) {
    btnCancelarTransportadora.addEventListener('click', cerrarModalTransportadora);
  }

  if (formTransportadora) {
    formTransportadora.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (transportadoraFormMensaje) {
        transportadoraFormMensaje.textContent = '';
      }

      const payload = {
        nombre: transpNombreInput ? transpNombreInput.value.trim() : '',
        secuencial: transpSecuencialInput
          ? Number(transpSecuencialInput.value) || 1
          : 1,
        efectividad: transpEfectividadInput
          ? Number(transpEfectividadInput.value) || 0
          : 0,
        logoUrl: transpLogoUrlInput ? transpLogoUrlInput.value.trim() : ''
      };

      if (!payload.nombre) {
        if (transportadoraFormMensaje) {
          transportadoraFormMensaje.textContent = 'Ingresa el nombre de la transportadora.';
        }
        return;
      }

      try {
        await api('/api/transportadoras', {
          method: 'POST',
          body: JSON.stringify(payload)
        });

        if (transportadoraFormMensaje) {
          transportadoraFormMensaje.textContent = 'Transportadora guardada correctamente.';
        }

        await cargarTransportadoras();

        setTimeout(() => {
          cerrarModalTransportadora();
        }, 600);
      } catch (err) {
        console.error(err);
        if (transportadoraFormMensaje) {
          transportadoraFormMensaje.textContent = 'Error al guardar la transportadora.';
        }
      }
    });
  }

  // =========================================================
  // ============   AVANCE DE GUÍAS (MÓDULO 2)   =============
  // =========================================================

  // DOM Avance
  const avanceFiltroTransportadora = document.getElementById('avance-filtro-transportadora');
  const avanceFiltroEstado = document.getElementById('avance-filtro-estado');
  const avanceFechaDesde = document.getElementById('avance-fecha-desde');
  const avanceFechaHasta = document.getElementById('avance-fecha-hasta');
  const avanceBtnAplicar = document.getElementById('avance-btn-aplicar');
  const avanceBtnLimpiar = document.getElementById('avance-btn-limpiar');
  const tablaAvanceBody = document.querySelector('#tabla-avance-guias tbody');

  // Modal novedad
  const modalNovedad = document.getElementById('modal-novedad');
  const formNovedad = document.getElementById('form-novedad');
  const novedadGuiaIdInput = document.getElementById('novedad-guia-id');
  const novedadMotivoSelect = document.getElementById('novedad-motivo');
  const novedadDetalleTextarea = document.getElementById('novedad-detalle');
  const btnCancelarNovedad = document.getElementById('btn-cancelar-novedad');
  const novedadMensaje = document.getElementById('novedad-mensaje');

  let guiaSeleccionadaNovedad = null;

  // Llenar select de transportadoras para Avance
  function poblarSelectTransportadorasAvance() {
    if (!avanceFiltroTransportadora) return;
    avanceFiltroTransportadora.innerHTML = '';

    const optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = 'Todas las transportadoras';
    avanceFiltroTransportadora.appendChild(optAll);

    transportadorasCache.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.nombre;
      avanceFiltroTransportadora.appendChild(opt);
    });
  }

  // Helper global para guías
  async function refrescarGuiasCache() {
    try {
      if (!transportadorasCache.length) {
        await cargarTransportadoras();
      }
      const data = await api('/api/guias');
      guiasCache = data.map((g) => {
        const t = transportadorasCache.find((tr) => String(tr.id) === String(g.transportadoraId));
        const nombreTransportadora = t ? t.nombre : (g.transportadoraId || '-');

        // si la guía está en novedad y no existe en mapaNovedades, la creamos base
        if (g.estadoGuia === 'novedad') {
          if (!mapaNovedades[g.id]) {
            mapaNovedades[g.id] = {
              guiaId: g.id,
              fechaNovedad: new Date(),
              estado: 'pendiente',
              mensajes: []
            };
          }
        }

        return {
          ...g,
          nombreTransportadora
        };
      });
    } catch (err) {
      console.error('Error refrescando guías:', err);
    }
  }

  async function cargarAvanceGuias() {
    await refrescarGuiasCache();
    renderAvanceTabla();
  }

  function renderEstadoGuiaBadge(estado) {
    if (!estado) return '';
    const txt = estado.charAt(0).toUpperCase() + estado.slice(1);
    if (estado === 'generada') {
      return `<span class="badge badge-nuevo">${txt}</span>`;
    }
    if (estado === 'empacado') {
      return `<span class="badge badge-confirmado">${txt}</span>`;
    }
    if (estado === 'enviada' || estado === 'en ciudad destino') {
      return `<span class="badge badge-enviado">${txt}</span>`;
    }
    if (estado === 'novedad') {
      return `<span class="badge" style="background:#7f1d1d;color:#fecaca;">Novedad</span>`;
    }
    return estado;
  }

  function aplicarFiltrosAvance(lista) {
    let resultado = [...lista];

    const trId = avanceFiltroTransportadora ? avanceFiltroTransportadora.value : '';
    const est = avanceFiltroEstado ? avanceFiltroEstado.value : '';

    if (trId) {
      resultado = resultado.filter((g) => String(g.transportadoraId) === String(trId));
    }

    if (est) {
      resultado = resultado.filter((g) => g.estadoGuia === est);
    }

    // Fechas: de momento sólo mostramos los campos,
    // cuando el backend tenga fecha se filtra aquí.
    return resultado;
  }

  function renderAvanceTabla() {
    if (!tablaAvanceBody) return;

    tablaAvanceBody.innerHTML = '';

    const filtradas = aplicarFiltrosAvance(guiasCache);

    if (!filtradas.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'No hay guías para mostrar.';
      tr.appendChild(td);
      tablaAvanceBody.appendChild(tr);
      return;
    }

    filtradas.forEach((g) => {
      const tr = document.createElement('tr');

      const textoNovedad = g.textoNovedad ? g.textoNovedad : '-';

      // Por ahora, no tenemos fecha real en backend, dejamos '-'
      const fechaTexto = '-';

      tr.innerHTML = `
        <td>${g.codigo}</td>
        <td>${g.nombreCliente || '-'}</td>
        <td>${g.telefonoCliente || '-'}</td>
        <td>${g.nombreTransportadora || '-'}</td>
        <td>${renderEstadoGuiaBadge(g.estadoGuia)}</td>
        <td>${textoNovedad}</td>
        <td>${fechaTexto}</td>
        <td>
          <select class="avance-estado-select" data-id="${g.id}">
            <option value="generada" ${g.estadoGuia === 'generada' ? 'selected' : ''}>Generada</option>
            <option value="empacado" ${g.estadoGuia === 'empacado' ? 'selected' : ''}>Empacado</option>
            <option value="enviada" ${g.estadoGuia === 'enviada' ? 'selected' : ''}>Enviada</option>
            <option value="en ciudad destino" ${g.estadoGuia === 'en ciudad destino' ? 'selected' : ''}>En ciudad destino</option>
            <option value="novedad" ${g.estadoGuia === 'novedad' ? 'selected' : ''}>Novedad</option>
          </select>
        </td>
      `;

      tablaAvanceBody.appendChild(tr);
    });
  }

  function abrirModalNovedad(guia) {
    guiaSeleccionadaNovedad = guia;
    if (novedadGuiaIdInput) {
      novedadGuiaIdInput.value = guia.id;
    }
    if (novedadMotivoSelect) {
      novedadMotivoSelect.value = '';
    }
    if (novedadDetalleTextarea) {
      novedadDetalleTextarea.value = '';
    }
    if (novedadMensaje) {
      novedadMensaje.textContent = '';
    }
    if (modalNovedad) {
      modalNovedad.classList.remove('hidden');
    }

    // Creamos entrada base en mapaNovedades si no existe
    if (!mapaNovedades[guia.id]) {
      mapaNovedades[guia.id] = {
        guiaId: guia.id,
        fechaNovedad: new Date(),
        estado: 'pendiente',
        mensajes: []
      };
    }
  }

  function cerrarModalNovedad() {
    if (modalNovedad) {
      modalNovedad.classList.add('hidden');
    }
    guiaSeleccionadaNovedad = null;
  }

  async function actualizarEstadoGuia(guia, nuevoEstado, novedadTexto) {
    const body = { estadoGuia: nuevoEstado };

    if (nuevoEstado === 'novedad') {
      body.textoNovedad = novedadTexto || '';
    }

    try {
      await api(`/api/guias/${guia.id}`, {
        method: 'PUT',
        body: JSON.stringify(body)
      });

      // actualizamos mapa de novedades
      if (nuevoEstado === 'novedad') {
        if (!mapaNovedades[guia.id]) {
          mapaNovedades[guia.id] = {
            guiaId: guia.id,
            fechaNovedad: new Date(),
            estado: 'pendiente',
            mensajes: []
          };
        } else if (!mapaNovedades[guia.id].fechaNovedad) {
          mapaNovedades[guia.id].fechaNovedad = new Date();
        }
      }

      await refrescarGuiasCache();
      renderAvanceTabla();
      await cargarDashboard();
      renderNovedadesTabla(); // refrescamos también la vista de novedades
      renderObChat();         // y el resumen de chats
    } catch (err) {
      console.error(err);
      alert('Error al actualizar el estado de la guía.');
    }
  }

  // Eventos filtros Avance
  if (avanceBtnAplicar) {
    avanceBtnAplicar.addEventListener('click', () => {
      renderAvanceTabla();
    });
  }

  if (avanceBtnLimpiar) {
    avanceBtnLimpiar.addEventListener('click', () => {
      if (avanceFiltroTransportadora) avanceFiltroTransportadora.value = '';
      if (avanceFiltroEstado) avanceFiltroEstado.value = '';
      if (avanceFechaDesde) avanceFechaDesde.value = '';
      if (avanceFechaHasta) avanceFechaHasta.value = '';
      renderAvanceTabla();
    });
  }

  // Cambios de estado en la tabla Avance
  if (tablaAvanceBody) {
    tablaAvanceBody.addEventListener('change', (e) => {
      const select = e.target.closest('.avance-estado-select');
      if (!select) return;

      const id = select.dataset.id;
      const nuevoEstado = select.value;
      const guia = guiasCache.find((g) => String(g.id) === String(id));
      if (!guia) return;

      if (nuevoEstado === 'novedad') {
        // Abrimos modal para capturar motivo y detalle
        abrirModalNovedad(guia);
      } else {
        // Cambio directo sin novedad
        actualizarEstadoGuia(guia, nuevoEstado);
      }
    });
  }

  // Enviar novedad
  if (formNovedad) {
    formNovedad.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!guiaSeleccionadaNovedad) return;

      const motivo = novedadMotivoSelect ? novedadMotivoSelect.value : '';
      const detalle = novedadDetalleTextarea ? novedadDetalleTextarea.value.trim() : '';

      if (!motivo) {
        if (novedadMensaje) {
          novedadMensaje.textContent = 'Selecciona un motivo de novedad.';
        }
        return;
      }

      let textoFinal = motivo;
      if (detalle) {
        textoFinal += ' - ' + detalle;
      }

      try {
        await actualizarEstadoGuia(guiaSeleccionadaNovedad, 'novedad', textoFinal);
        if (novedadMensaje) {
          novedadMensaje.textContent = 'Novedad registrada correctamente.';
        }
        setTimeout(() => {
          cerrarModalNovedad();
        }, 600);
      } catch (err) {
        console.error(err);
        if (novedadMensaje) {
          novedadMensaje.textContent = 'Error al registrar la novedad.';
        }
      }
    });
  }

  if (btnCancelarNovedad) {
    btnCancelarNovedad.addEventListener('click', () => {
      cerrarModalNovedad();
      renderAvanceTabla();
    });
  }

  // =========================================================
  // ============   GESTIÓN DE NOVEDADES (MÓDULO 3) ==========
  // =========================================================

  // DOM Gestión de novedades
  const filtroNovTransportadora = document.getElementById('filtro-nov-transportadora');
  const filtroNovDesde = document.getElementById('filtro-nov-desde');
  const filtroNovHasta = document.getElementById('filtro-nov-hasta');
  const btnNovAplicar = document.getElementById('btn-nov-aplicar');
  const btnNovLimpiar = document.getElementById('btn-nov-limpiar');
  const tablaNovedadesBody = document.querySelector('#tabla-novedades tbody');

  // Modal de chat con el cliente
  const novedadChatModal = document.getElementById('novedad-chat-modal');
  const novedadChatInfo = document.getElementById('novedad-chat-info');
  const novedadChatMensajes = document.getElementById('novedad-chat-mensajes');
  const novedadChatInput = document.getElementById('novedad-chat-input');
  const novedadChatEnviar = document.getElementById('novedad-chat-enviar');
  const novedadChatCerrar = document.getElementById('novedad-chat-cerrar');
  const novedadChatEstado = document.getElementById('novedad-chat-estado');

  let novedadesCache = [];
  let guiaChatSeleccionada = null;

  function poblarSelectTransportadorasNovedades() {
    if (!filtroNovTransportadora) return;
    filtroNovTransportadora.innerHTML = '';

    const optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = 'Todas las transportadoras';
    filtroNovTransportadora.appendChild(optAll);

    transportadorasCache.forEach((t) => {
      const opt = document.createElement('option');
      opt.value = t.id;
      opt.textContent = t.nombre;
      filtroNovTransportadora.appendChild(opt);
    });
  }

  async function cargarNovedades() {
    try {
      await refrescarGuiasCache();
      // guías que están en estado novedad
      novedadesCache = guiasCache.filter((g) => g.estadoGuia === 'novedad');
      renderNovedadesTabla();
    } catch (err) {
      console.error('Error cargando novedades:', err);
    }
  }

  function aplicarFiltrosNovedades(lista) {
    let resultado = [...lista];

    const trId = filtroNovTransportadora ? filtroNovTransportadora.value : '';

    if (trId) {
      resultado = resultado.filter((g) => String(g.transportadoraId) === String(trId));
    }

    // Filtros de fecha: de momento visual, cuando backend tenga fecha de novedad
    // se puede filtrar usando mapaNovedades[guiaId].fechaNovedad

    return resultado;
  }

  function estadoNovedadTexto(estado) {
    if (estado === 'solucionada') return 'Solucionada';
    if (estado === 'rechazada') return 'Rechazada';
    // "pendiente" lo interpretamos como "Sin respuesta"
    return 'Sin respuesta';
  }

  function renderNovedadesTabla() {
    if (!tablaNovedadesBody) return;

    tablaNovedadesBody.innerHTML = '';

    const filtradas = aplicarFiltrosNovedades(novedadesCache);

    if (!filtradas.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'No hay guías en novedad.';
      tr.appendChild(td);
      tablaNovedadesBody.appendChild(tr);
      return;
    }

    filtradas.forEach((g) => {
      const nov = mapaNovedades[g.id] || {
        estado: 'pendiente',
        fechaNovedad: null
      };

      const fechaTexto = nov.fechaNovedad
        ? nov.fechaNovedad.toLocaleString()
        : '-';

      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${g.codigo}</td>
        <td>${g.nombreCliente || '-'}</td>
        <td>${g.telefonoCliente || '-'}</td>
        <td>${g.nombreTransportadora || '-'}</td>
        <td>${estadoNovedadTexto(nov.estado)}</td>
        <td>${g.textoNovedad || '-'}</td>
        <td>${fechaTexto}</td>
        <td>
          <button class="action-btn action-chat" data-id="${g.id}">
            Contactar cliente
          </button>
        </td>
      `;
      tablaNovedadesBody.appendChild(tr);
    });
  }

  if (btnNovAplicar) {
    btnNovAplicar.addEventListener('click', () => {
      renderNovedadesTabla();
    });
  }

  if (btnNovLimpiar) {
    btnNovLimpiar.addEventListener('click', () => {
      if (filtroNovTransportadora) filtroNovTransportadora.value = '';
      if (filtroNovDesde) filtroNovDesde.value = '';
      if (filtroNovHasta) filtroNovHasta.value = '';
      renderNovedadesTabla();
    });
  }

  if (tablaNovedadesBody) {
    tablaNovedadesBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.action-chat');
      if (!btn) return;

      const id = btn.dataset.id;
      const guia = guiasCache.find((g) => String(g.id) === String(id));
      if (!guia) return;

      abrirChatNovedad(guia);
    });
  }

  function abrirChatNovedad(guia) {
    guiaChatSeleccionada = guia;

    let nov = mapaNovedades[guia.id];
    if (!nov) {
      nov = mapaNovedades[guia.id] = {
        guiaId: guia.id,
        fechaNovedad: new Date(),
        estado: 'pendiente',
        mensajes: []
      };
    }

    if (novedadChatInfo) {
      novedadChatInfo.textContent =
        `Guía ${guia.codigo} - Cliente ${guia.nombreCliente || ''} (${guia.telefonoCliente || ''}) - ` +
        `Transportadora ${guia.nombreTransportadora || '-'}`;
    }

    // Mensaje inicial del bot si no hay aún
    if (!nov.mensajes.length) {
      const textoBot = `Hola ${guia.nombreCliente || ''}, la transportadora ${guia.nombreTransportadora || ''} ` +
        `indica que no fue posible entregarte tu guía por: ${guia.textoNovedad || 'motivo no especificado'}. ` +
        `Indícanos cuándo podemos volver a entregarte. ¡Gracias!`;
      nov.mensajes.push({
        de: 'bot',
        texto: textoBot,
        fecha: new Date()
      });
    }

    renderMensajesChat(nov);
    actualizarLabelEstadoNovedad(nov);

    if (novedadChatInput) {
      novedadChatInput.value = '';
    }
    if (novedadChatModal) {
      novedadChatModal.classList.remove('hidden');
    }
  }

  function cerrarChatNovedad() {
    if (novedadChatModal) {
      novedadChatModal.classList.add('hidden');
    }
    guiaChatSeleccionada = null;
  }

  function renderMensajesChat(nov) {
    if (!novedadChatMensajes) return;

    novedadChatMensajes.innerHTML = '';

    nov.mensajes.forEach((m) => {
      const div = document.createElement('div');
      const quien = m.de === 'bot' ? 'OneBot' : 'Cliente';
      div.className = `chat-bubble chat-bubble-${m.de}`;
      div.innerHTML = `<strong>${quien}:</strong> ${m.texto}`;
      novedadChatMensajes.appendChild(div);
    });

    // scroll al final
    novedadChatMensajes.scrollTop = novedadChatMensajes.scrollHeight;
  }

  function actualizarLabelEstadoNovedad(nov) {
    if (!novedadChatEstado) return;
    const texto = estadoNovedadTexto(nov.estado);
    novedadChatEstado.textContent = `Estado de la novedad: ${texto}`;
  }

  function procesarRespuestaBot(nov, textoCliente) {
    const msg = textoCliente.toLowerCase();
    let nuevoEstado = 'solucionada';
    let respuesta = '';

    if (
      msg.includes('ya no') ||
      msg.includes('no lo quiero') ||
      msg.includes('no quiero')
    ) {
      nuevoEstado = 'rechazada';
      respuesta = 'Entendido, registramos tu pedido como rechazado. Gracias por avisarnos. 🙏';
    } else if (
      msg.includes('mañana') ||
      msg.includes('pasado') ||
      msg.includes('hoy') ||
      msg.includes('tarde') ||
      msg.includes('noche')
    ) {
      nuevoEstado = 'solucionada';
      respuesta = 'Perfecto, reprogramamos tu entrega según lo que nos indicaste. ✅';
    } else {
      nuevoEstado = 'solucionada';
      respuesta = 'Gracias por tu respuesta, dejaremos registrada la novedad y coordinaremos la entrega. 🙂';
    }

    nov.estado = nuevoEstado;

    if (respuesta) {
      nov.mensajes.push({
        de: 'bot',
        texto: respuesta,
        fecha: new Date()
      });
    }
  }

  function enviarMensajeChat() {
    if (!guiaChatSeleccionada || !novedadChatInput) return;

    const texto = novedadChatInput.value.trim();
    if (!texto) return;

    const nov = mapaNovedades[guiaChatSeleccionada.id];
    if (!nov) return;

    // Mensaje del cliente
    nov.mensajes.push({
      de: 'cliente',
      texto,
      fecha: new Date()
    });
    novedadChatInput.value = '';

    // Respuesta tipo bot + actualizamos estado
    procesarRespuestaBot(nov, texto);

    renderMensajesChat(nov);
    actualizarLabelEstadoNovedad(nov);
    renderNovedadesTabla();
    renderObChat();
  }

  if (novedadChatEnviar) {
    novedadChatEnviar.addEventListener('click', enviarMensajeChat);
  }

  if (novedadChatInput) {
    novedadChatInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        enviarMensajeChat();
      }
    });
  }

  if (novedadChatCerrar) {
    novedadChatCerrar.addEventListener('click', () => {
      cerrarChatNovedad();
      renderNovedadesTabla();
    });
  }

  // =========================================================
  // ==================   OB-CHAT (MÓDULO)  ==================
  // =========================================================

  const sectionChat = document.getElementById('section-chat');

  function renderObChat() {
    if (!sectionChat) return;

    let container = sectionChat.querySelector('.obchat-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'obchat-container';
      sectionChat.appendChild(container);
    }

    container.innerHTML = '';

    const entries = Object.values(mapaNovedades);
    if (!entries.length) {
      container.innerHTML = '<p class="info-text">Aún no hay conversaciones registradas.</p>';
      return;
    }

    entries.forEach((nov) => {
      const guia = guiasCache.find((g) => String(g.id) === String(nov.guiaId));
      if (!guia) return;

      const card = document.createElement('div');
      card.className = 'obchat-card';

      const estadoTxt = estadoNovedadTexto(nov.estado);

      let htmlMensajes = '';
      nov.mensajes.forEach((m) => {
        const who = m.de === 'bot'
          ? 'OneBot'
          : (guia.nombreCliente || 'Cliente');
        htmlMensajes += `
          <div class="obchat-msg obchat-msg-${m.de}">
            <strong>${who}:</strong> ${m.texto}
          </div>
        `;
      });

      card.innerHTML = `
        <h3>Guía ${guia.codigo}</h3>
        <p class="info-text">
          Cliente: ${guia.nombreCliente || '-'} |
          Transportadora: ${guia.nombreTransportadora || '-'} |
          Estado novedad: <strong>${estadoTxt}</strong>
        </p>
        <div class="obchat-mensajes">
          ${htmlMensajes}
        </div>
      `;

      container.appendChild(card);
    });
  }
});
