const express = require("express");
const cors = require("cors");
const path = require("path");

const app = express();
const PORT = 3000;

// ====== MIDDLEWARES ======
app.use(cors());
app.use(express.json());

// Servir frontend
app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "public", "index.html"));
});

// =====================
// "Base de datos" en memoria
// =====================

// Usuario de prueba
const usuarios = [
  {
    id: 1,
    email: "admin@onebot.com",
    password: "123456",
    nombre: "Admin OneBot"
  }
];

// Pedidos
let pedidos = [];
let nextPedidoId = 1;

// Guías
let guias = [];
let nextGuiaId = 1;

// Transportadoras creadas por el usuario (módulo Transportadoras)
let transportadoras = [];
let nextTransportadoraId = 1;

// Transportadoras base (por ahora para generar guías + mostrar en modal)
const transportadorasBase = [
  {
    id: "gintracom",
    nombre: "Gintracom",
    efectividad: 50,
    prefijoGuia: "GOB"
  },
  {
    id: "servientrega",
    nombre: "Servientrega",
    efectividad: 80,
    prefijoGuia: "SOB"
  },
  {
    id: "transejemplo",
    nombre: "TransEjemplo",
    efectividad: 70,
    prefijoGuia: "TEB"
  }
];

// Contador de secuencias por transportadora (para el número de guía)
const secuenciasGuias = {
  gintracom: 1,
  servientrega: 1,
  transejemplo: 1
};

// Helper: buscar transportadora por id (base + creadas)
function findTransportadoraById(id) {
  return (
    transportadorasBase.find((t) => t.id === id) ||
    transportadoras.find((t) => t.id === id)
  );
}

// =====================
// LOGIN
// =====================
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;

  const usuario = usuarios.find(
    (u) => u.email === email && u.password === password
  );

  if (!usuario) {
    return res.status(401).json({ mensaje: "Credenciales incorrectas" });
  }

  res.json({
    id: usuario.id,
    nombre: usuario.nombre,
    email: usuario.email
  });
});

// =====================
// RUTAS DE PEDIDOS
// =====================

// Crear pedido
app.post("/api/pedidos", (req, res) => {
  const {
    nombreCliente,
    telefonoCliente,
    producto,
    total,
    provincia,
    ciudad,
    estadoPedido
  } = req.body;

  if (!nombreCliente || !telefonoCliente || !producto || !total) {
    return res
      .status(400)
      .json({ mensaje: "Faltan datos del pedido" });
  }

  const nuevoPedido = {
    id: nextPedidoId++,
    nombreCliente,
    telefonoCliente,
    provincia: provincia || null,
    ciudad: ciudad || null,
    producto,
    total,
    estadoPedido: estadoPedido || "nuevo", // nuevo, confirmado, enviado
    guiaId: null,
    creadoEn: new Date()
  };

  pedidos.push(nuevoPedido);
  res.status(201).json(nuevoPedido);
});

// Listar pedidos (con filtros opcionales)
app.get("/api/pedidos", (req, res) => {
  const {
    estadoPedido,
    estadoGuia,
    nombreCliente,
    telefonoCliente,
    numeroGuia,
    conGuia
  } = req.query;

  // Unimos pedido + guía
  let resultado = pedidos.map((p) => {
    const guia = p.guiaId ? guias.find((g) => g.id === p.guiaId) : null;
    return {
      ...p,
      estadoGuia: guia ? guia.estadoGuia : null,
      codigoGuia: guia ? guia.codigo : null,
      // alias para que el frontend use numeroGuia
      numeroGuia: guia ? guia.codigo : null
    };
  });

  if (estadoPedido) {
    resultado = resultado.filter((p) => p.estadoPedido === estadoPedido);
  }

  if (estadoGuia) {
    resultado = resultado.filter((p) => p.estadoGuia === estadoGuia);
  }

  if (nombreCliente) {
    resultado = resultado.filter((p) =>
      (p.nombreCliente || "")
        .toLowerCase()
        .includes(nombreCliente.toLowerCase())
    );
  }

  if (telefonoCliente) {
    resultado = resultado.filter((p) =>
      (p.telefonoCliente || "").includes(telefonoCliente)
    );
  }

  // Filtro por número de guía (# Guía)
  if (numeroGuia) {
    const q = numeroGuia.toLowerCase();
    resultado = resultado.filter((p) =>
      (p.numeroGuia || "").toLowerCase().includes(q)
    );
  }

  // Filtro con/sin guía
  if (conGuia === "con") {
    resultado = resultado.filter((p) => !!p.numeroGuia);
  } else if (conGuia === "sin") {
    resultado = resultado.filter((p) => !p.numeroGuia);
  }

  res.json(resultado);
});

// Editar pedido (datos y/o estado)
app.put("/api/pedidos/:id", (req, res) => {
  const id = parseInt(req.params.id, 10);
  const pedido = pedidos.find((p) => p.id === id);

  if (!pedido) {
    return res.status(404).json({ mensaje: "Pedido no encontrado" });
  }

  const {
    nombreCliente,
    telefonoCliente,
    producto,
    total,
    estadoPedido,
    provincia,
    ciudad
    // numeroGuia, estadoGuia, transportadoraId -> se manejan en guías
  } = req.body;

  if (nombreCliente !== undefined) pedido.nombreCliente = nombreCliente;
  if (telefonoCliente !== undefined) pedido.telefonoCliente = telefonoCliente;
  if (producto !== undefined) pedido.producto = producto;
  if (total !== undefined) pedido.total = total;
  if (estadoPedido !== undefined) pedido.estadoPedido = estadoPedido;
  if (provincia !== undefined) pedido.provincia = provincia;
  if (ciudad !== undefined) pedido.ciudad = ciudad;

  res.json(pedido);
});

// =====================
// RUTAS DE GUÍAS (AVANCE + NOVEDADES)
// =====================

// Ruta vieja (una sola guía desde pedidoId, por si la sigues usando)
app.post("/api/guias", (req, res) => {
  const { pedidoId } = req.body;

  const pedido = pedidos.find((p) => p.id === pedidoId);
  if (!pedido) {
    return res.status(404).json({ mensaje: "Pedido no encontrado" });
  }

  if (pedido.guiaId) {
    return res
      .status(400)
      .json({ mensaje: "El pedido ya tiene una guía generada" });
  }

  const nuevaGuia = {
    id: nextGuiaId++,
    pedidoId,
    codigo: "G-" + Date.now(),
    estadoGuia: "generada",
    textoNovedad: "",
    transportadoraId: null
  };

  guias.push(nuevaGuia);
  pedido.guiaId = nuevaGuia.id;

  res.status(201).json(nuevaGuia);
});

// NUEVA: generar guías en lote con transportadora
app.post("/api/generar-guias", (req, res) => {
  const { transportadoraId, idsPedidos } = req.body;

  const t = findTransportadoraById(transportadoraId);
  if (!t) {
    return res.status(400).send("Transportadora no válida");
  }

  if (!Array.isArray(idsPedidos) || !idsPedidos.length) {
    return res.status(400).send("idsPedidos vacío");
  }

  // Si no hay secuencia registrada para esa transportadora, la iniciamos
  if (secuenciasGuias[transportadoraId] === undefined) {
    secuenciasGuias[transportadoraId] = 1;
  }

  const actualizadas = [];

  idsPedidos.forEach((pid) => {
    const pedido = pedidos.find((p) => p.id === pid);
    if (!pedido) return;

    // si ya tiene guía, lo saltamos
    if (pedido.guiaId) return;

    const sec = secuenciasGuias[transportadoraId] || 1;
    const numero = `${t.prefijoGuia || "OBG"}-${String(sec).padStart(4, "0")}`;
    secuenciasGuias[transportadoraId] = sec + 1;

    const nuevaGuia = {
      id: nextGuiaId++,
      pedidoId: pedido.id,
      codigo: numero,
      estadoGuia: "generada",
      textoNovedad: "",
      transportadoraId
    };

    guias.push(nuevaGuia);
    pedido.guiaId = nuevaGuia.id;

    actualizadas.push({
      pedidoId: pedido.id,
      numeroGuia: numero
    });
  });

  res.json({
    actualizados: actualizadas.length,
    detalle: actualizadas
  });
});

// Listar guías (todas o sólo novedades)
app.get("/api/guias", (req, res) => {
  const { soloNovedades } = req.query;

  let resultado = guias.map((g) => {
    const pedido = pedidos.find((p) => p.id === g.pedidoId);
    return {
      ...g,
      nombreCliente: pedido ? pedido.nombreCliente : null,
      telefonoCliente: pedido ? pedido.telefonoCliente : null
    };
  });

  if (soloNovedades === "true") {
    resultado = resultado.filter((g) => g.estadoGuia === "novedad");
  }

  res.json(resultado);
});

// Cambiar estado de guía y registrar novedad
app.put("/api/guias/:id", (req, res) => {
  const id = parseInt(req.params.id, 10);
  const guia = guias.find((g) => g.id === id);

  if (!guia) {
    return res.status(404).json({ mensaje: "Guía no encontrada" });
  }

  const { estadoGuia, textoNovedad } = req.body;

  if (estadoGuia) {
    guia.estadoGuia = estadoGuia;
    if (estadoGuia !== "novedad") {
      guia.textoNovedad = "";
    }
  }

  if (textoNovedad !== undefined) {
    guia.textoNovedad = textoNovedad;
  }

  res.json(guia);
});

// =====================
// MÉTRICAS PARA DASHBOARD
// =====================
app.get("/api/metrics", (req, res) => {
  const totalPedidos = pedidos.length;
  const pedidosPorEstado = {
    nuevo: pedidos.filter((p) => p.estadoPedido === "nuevo").length,
    confirmado: pedidos.filter((p) => p.estadoPedido === "confirmado").length,
    enviado: pedidos.filter((p) => p.estadoPedido === "enviado").length
  };

  const totalGuias = guias.length;
  const guiasPorEstado = {
    generada: guias.filter((g) => g.estadoGuia === "generada").length,
    empacado: guias.filter((g) => g.estadoGuia === "empacado").length,
    enviada: guias.filter((g) => g.estadoGuia === "enviada").length,
    "en ciudad destino": guias.filter((g) => g.estadoGuia === "en ciudad destino").length,
    novedad: guias.filter((g) => g.estadoGuia === "novedad").length
  };

  res.json({
    totalPedidos,
    pedidosPorEstado,
    totalGuias,
    guiasPorEstado
  });
});

// =====================
// RUTAS DE TRANSPORTADORAS
// =====================

// Listar transportadoras (base + creadas en módulo)
app.get("/api/transportadoras", (req, res) => {
  const listaBase = transportadorasBase.map((t) => ({
    id: t.id,
    nombre: t.nombre,
    efectividad: t.efectividad,
    logoUrl: null,
    secuencial: secuenciasGuias[t.id] || 1,
    prefijoGuia: t.prefijoGuia
  }));

  res.json([...listaBase, ...transportadoras]);
});

// Crear transportadora (desde módulo Transportadoras)
app.post("/api/transportadoras", (req, res) => {
  const { nombre, secuencial, efectividad, logoUrl } = req.body;

  if (!nombre || !secuencial || efectividad === undefined) {
    return res.status(400).json({
      mensaje: "Faltan datos: nombre, secuencial y efectividad son obligatorios"
    });
  }

  const id = `t-${nextTransportadoraId++}`;
  const prefijoGuia = nombre.trim().substring(0, 3).toUpperCase();

  const nueva = {
    id,
    nombre,
    secuencial: Number(secuencial),
    efectividad: Number(efectividad),
    logoUrl: logoUrl || null,
    prefijoGuia,
    creadoEn: new Date()
  };

  // Iniciar secuencia para esta transportadora nueva
  secuenciasGuias[id] = Number(secuencial) || 1;

  transportadoras.push(nueva);
  res.status(201).json(nueva);
});

// =====================
// CHAT DEMO (Ob-chat)
// =====================
app.post("/api/bot", (req, res) => {
  const { mensajeCliente } = req.body;

  if (!mensajeCliente) {
    return res
      .status(400)
      .json({ respuesta: "No recibí ningún mensaje 😅" });
  }

  const msg = mensajeCliente.toLowerCase();
  let respuesta =
    "No entendí bien tu mensaje, ¿puedes explicarlo de otra forma?";

  if (msg.includes("hola")) {
    respuesta =
      "¡Hola! Soy OneBot 🤖. Te ayudo a revisar pedidos, guías y novedades de tu tienda.";
  } else if (msg.includes("pedido")) {
    respuesta =
      "Puedo ayudarte a revisar el estado de tu pedido o confirmar uno nuevo (demo).";
  } else if (msg.includes("guia") || msg.includes("guía")) {
    respuesta =
      "Las guías pasan por estados como generada, empacado, enviada, en ciudad destino o novedad.";
  } else if (msg.includes("novedad")) {
    respuesta =
      "Cuando una guía entra en novedad, se registra el motivo para que puedas gestionarlo rápido.";
  }

  res.json({ respuesta });
});

// =====================
// INICIAR SERVIDOR
// =====================
app.listen(PORT, () => {
  console.log(`Servidor OneBot corriendo en http://localhost:${PORT}`);
});
