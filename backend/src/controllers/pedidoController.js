const { Order, MenuItem } = require("../models");
const { HttpError, pick } = require("../utils/http");
const { verificarDueno } = require("../middleware/auth");
const servicioPedidos = require("../services/pedidos");
const { aplicarEstado } = servicioPedidos;
const eventosPedido = require("../services/eventosPedido");

const buscarPedido = async (id) => {
  const pedido = await Order.findById(id);
  if (!pedido) throw new HttpError(404, "Pedido no encontrado");
  return pedido;
};

// El cliente solo manda productos y cantidades; nombres, precios y total
// se toman de la base de datos para que no se puedan manipular.
const crear = async (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    throw new HttpError(400, "El pedido debe tener al menos un producto");
  }

  const ids = items.map((i) => i.menu_item_id);
  const productos = await MenuItem.find({ _id: { $in: ids }, activo: true, visible_web: { $ne: false } });
  const porId = new Map(productos.map((p) => [String(p._id), p]));

  const lineas = items.map((item) => {
    const producto = porId.get(String(item.menu_item_id));
    if (!producto) {
      throw new HttpError(400, `Producto no disponible: ${item.menu_item_id}`);
    }
    const cantidad = Number(item.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1) {
      throw new HttpError(400, `Cantidad inválida para ${producto.nombre}`);
    }
    return {
      menu_item_id: producto._id,
      nombre: producto.nombre,
      cantidad,
      precio_unitario: producto.precio,
      subtotal: producto.precio * cantidad,
    };
  });

  const datos = pick(req.body, ["direccion_pedido", "observaciones", "fecha_programada"]);
  if (datos.fecha_programada && new Date(datos.fecha_programada) < new Date()) {
    throw new HttpError(400, "La fecha programada no puede estar en el pasado");
  }

  const pedido = await Order.create({
    ...datos,
    direccion_pedido: datos.direccion_pedido || req.usuario.direccion,
    usuario_id: req.usuario._id,
    items: lineas,
    total: lineas.reduce((suma, l) => suma + l.subtotal, 0),
  });

  // Aviso en vivo para el admin; no cambia la respuesta de la web.
  eventosPedido.nuevo(pedido, req.usuario);
  res.status(201).json(pedido);
};

const misPedidos = async (req, res) => {
  // El pago y el domiciliario vienen poblados para que la lista del perfil muestre
  // el estado del pago y quién lleva el pedido sin pedir cada detalle.
  const pedidos = await Order.find({ usuario_id: req.usuario._id })
    .populate("pago_id", "metodo estado referencia")
    .populate("domiciliario_id", "nombre apellido")
    .sort({ createdAt: -1 });
  res.json(pedidos);
};

const listar = async (req, res) => {
  const filtro = pick(req.query, ["estado", "usuario_id", "domiciliario_id"]);
  const pedidos = await Order.find(filtro)
    .populate("usuario_id", "nombre correo celular")
    .populate("domiciliario_id", "nombre apellido")
    .sort({ createdAt: -1 });
  res.json(pedidos);
};

const obtener = async (req, res) => {
  const pedido = await Order.findById(req.params.id)
    .populate("domiciliario_id", "nombre apellido")
    .populate("pago_id");
  if (!pedido) throw new HttpError(404, "Pedido no encontrado");
  verificarDueno(req, pedido.usuario_id);
  res.json(pedido);
};

const cambiarEstado = async (req, res) => {
  const pedido = await buscarPedido(req.params.id);
  await aplicarEstado(pedido, req.body?.estado, req.usuario._id);
  res.json(pedido);
};

const cancelar = async (req, res) => {
  const pedido = await buscarPedido(req.params.id);
  verificarDueno(req, pedido.usuario_id);
  if (!["pendiente", "confirmado"].includes(pedido.estado)) {
    throw new HttpError(400, "Solo se pueden cancelar pedidos pendientes o confirmados");
  }
  await aplicarEstado(pedido, "cancelado", req.usuario._id);
  res.json(pedido);
};

const asignarDomiciliario = async (req, res) => {
  // Las reglas (reclamar al domiciliario, soltar al anterior) están en el
  // servicio, que también usa la app de comandas.
  await servicioPedidos.asignarDomiciliario(req.params.id, req.body?.domiciliario_id);
  res.json(await Order.findById(req.params.id));
};

module.exports = {
  crear,
  misPedidos,
  listar,
  obtener,
  cambiarEstado,
  cancelar,
  asignarDomiciliario,
};
