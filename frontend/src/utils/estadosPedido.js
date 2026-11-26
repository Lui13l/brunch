// Pasos y textos del seguimiento de un pedido web. Los usan la página
// /pedidos/:id y la lista "Mis pedidos" del perfil, para no repetirlos.

export const PASOS_PEDIDO = [
  { estado: "pendiente", titulo: "Recibimos tu pedido", detalle: "Estamos revisando tu pago." },
  { estado: "confirmado", titulo: "Confirmamos tu pago", detalle: "Tu pedido ya pasó a la cocina." },
  { estado: "preparando", titulo: "Lo preparamos", detalle: "Estamos cocinando tu pedido con cariño." },
  { estado: "en_camino", titulo: "Va en camino", detalle: "El domiciliario va hacia tu dirección." },
  { estado: "entregado", titulo: "Entregado", detalle: "¡Buen provecho!" },
];

export const METODOS_PAGO = {
  efectivo: "Efectivo contra entrega",
  transferencia: "Transferencia / Nequi",
  tarjeta: "Tarjeta en puerta",
};

export const ESTADOS_PAGO = {
  pendiente: "Pendiente de confirmar",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
};

export const ESTADOS_ACTIVOS = ["pendiente", "confirmado", "preparando", "en_camino"];
export const ESTADOS_FINALES = ["entregado", "cancelado"];
export const ESTADOS_CANCELABLES = ["pendiente", "confirmado"];

export const nombreCompleto = (persona) => [persona?.nombre, persona?.apellido].filter(Boolean).join(" ");

// El pago llega poblado (objeto) o solo como id, según el endpoint.
export const pagoDe = (pedido) => (pedido?.pago_id && typeof pedido.pago_id === "object" ? pedido.pago_id : null);

// Una transferencia sin aprobar deja el pedido esperando el comprobante.
export const esperaComprobante = (pedido) => {
  const pago = pagoDe(pedido);
  return pago?.metodo === "transferencia" && pago?.estado === "pendiente" && pedido.estado === "pendiente";
};

// Una frase que dice qué pasa ahora con el pedido.
export const explicacionPaso = (pedido) => {
  if (esperaComprobante(pedido)) return "Envíanos el comprobante por WhatsApp para confirmarlo.";
  return PASOS_PEDIDO.find((p) => p.estado === pedido.estado)?.detalle ?? "";
};
