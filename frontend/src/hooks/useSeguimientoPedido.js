import { useCallback, useEffect, useRef, useState } from "react";
import { obtenerPedido } from "../services/pedidosService";
import { ESTADOS_FINALES } from "../utils/estadosPedido";
import useAvisosPedidos from "./useAvisosPedidos";

const CADA_CUANTO_CONSULTAR = 30_000;

/**
 * Carga un pedido del cliente y lo mantiene al día: el backend avisa por
 * WebSocket cada vez que cambia, y una consulta cada 30 s (y al volver a la
 * pestaña) cubre los avisos que se pierdan o un socket que no conecte.
 */
export default function useSeguimientoPedido(id) {
  const [pedido, setPedido] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [actualizando, setActualizando] = useState(false);
  const activo = useRef(true);
  const estadoActual = useRef(null);

  const cargar = useCallback(async () => {
    setActualizando(true);
    try {
      const datos = await obtenerPedido(id);
      if (!activo.current) return;
      estadoActual.current = datos.estado;
      setPedido(datos);
      setError(null);
    } catch (err) {
      if (activo.current) setError(err);
    } finally {
      if (activo.current) {
        setCargando(false);
        setActualizando(false);
      }
    }
  }, [id]);

  // Primera carga y consultas de respaldo.
  useEffect(() => {
    activo.current = true;
    estadoActual.current = null;
    setCargando(true);
    setPedido(null);
    setError(null);
    cargar();

    const reloj = setInterval(() => {
      if (!ESTADOS_FINALES.includes(estadoActual.current)) cargar();
    }, CADA_CUANTO_CONSULTAR);
    const alVolver = () => {
      if (document.visibilityState === "visible" && !ESTADOS_FINALES.includes(estadoActual.current)) cargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);

    return () => {
      activo.current = false;
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [cargar]);

  // Se vuelve a pedir el pedido entero: el pago o el domiciliario también pudieron cambiar.
  const enVivo = useAvisosPedidos((aviso) => {
    if (String(aviso.id) === String(id)) cargar();
  });

  return { pedido, setPedido, cargando, error, actualizando, enVivo, recargar: cargar };
}
