import { useCallback, useEffect, useRef, useState } from "react";
import { misPedidos } from "../services/pedidosService";
import { ESTADOS_ACTIVOS } from "../utils/estadosPedido";
import useAvisosPedidos from "./useAvisosPedidos";

const CADA_CUANTO_CONSULTAR = 30_000;

/**
 * La lista de pedidos del cliente, al día sin pulsar nada: un aviso del backend
 * la vuelve a pedir, y una consulta cada 30 s (mientras haya pedidos en curso)
 * y al volver a la pestaña cubre los avisos que se pierdan.
 */
export default function useMisPedidos(habilitado) {
  const [pedidos, setPedidos] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [actualizando, setActualizando] = useState(false);
  const [error, setError] = useState("");
  const activo = useRef(true);
  const hayActivos = useRef(false);

  // `silencioso` refresca sin volver a mostrar el esqueleto de carga.
  const cargar = useCallback(async (silencioso = true) => {
    if (silencioso) setActualizando(true);
    else setCargando(true);
    try {
      const resultado = await misPedidos();
      if (!activo.current) return;
      hayActivos.current = resultado.some((p) => ESTADOS_ACTIVOS.includes(p.estado));
      setPedidos(resultado);
      setError("");
    } catch (err) {
      if (activo.current) setError(err.message);
    } finally {
      if (activo.current) {
        setCargando(false);
        setActualizando(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!habilitado) return undefined;
    activo.current = true;
    cargar(false);

    const reloj = setInterval(() => {
      if (hayActivos.current) cargar();
    }, CADA_CUANTO_CONSULTAR);
    const alVolver = () => {
      if (document.visibilityState === "visible") cargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);

    return () => {
      activo.current = false;
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [habilitado, cargar]);

  // Se pide la lista entera: el aviso solo trae el id y el estado, y el pago o el domiciliario también pudieron cambiar.
  const enVivo = useAvisosPedidos(() => cargar(), habilitado);

  return { pedidos, cargando, actualizando, error, enVivo, recargar: cargar };
}
