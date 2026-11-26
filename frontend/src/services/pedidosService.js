import { api } from "../api/api";

// Pedidos web del cliente.
export const crearPedido = (datos) => api.post("/pedidos", datos);
export const misPedidos = () => api.get("/pedidos/mis-pedidos");
export const obtenerPedido = (id) => api.get(`/pedidos/${id}`);

export const cancelarPedido = (id) => api.patch(`/pedidos/${id}/cancelar`);

// `referencia` es opcional: el número de la transferencia, si el cliente ya la hizo.
export const crearPago = (pedidoId, metodo, referencia) =>
  api.post("/pagos", { pedido_id: pedidoId, metodo, ...(referencia ? { referencia } : {}) });
