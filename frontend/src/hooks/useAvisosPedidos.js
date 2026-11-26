import { useEffect, useRef, useState } from "react";
import { ORIGEN_API, getToken } from "../api/api";
import { useAuth } from "../context/AuthContext";

const ESPERAS_RECONEXION = [1000, 2000, 5000];

// El socket vive en el mismo servidor que la API. Con una API relativa ("/api",
// como en Docker) el origen es el de la página.
const urlSocket = () => {
  const origen = ORIGEN_API || window.location.origin;
  return `${origen.replace(/^http/, "ws")}/ws`;
};

/**
 * Un WebSocket por pestaña con los avisos de los pedidos del cliente: llama a
 * `alAviso({ id, estado })` cada vez que uno cambia. Devuelve si hay conexión.
 * La función se guarda en una ref para que cambiarla no reconecte el socket.
 */
export default function useAvisosPedidos(alAviso, habilitado = true) {
  const { user } = useAuth();
  const idUsuario = user?.id ?? user?._id;
  const [enVivo, setEnVivo] = useState(false);
  const callback = useRef(alAviso);

  useEffect(() => {
    callback.current = alAviso;
  });

  useEffect(() => {
    const token = getToken();
    if (!habilitado || !token || !idUsuario) return undefined;

    let cerrado = false;
    let socket = null;
    let intento = 0;
    let temporizador = null;

    const conectar = () => {
      try {
        socket = new WebSocket(urlSocket());
      } catch {
        return;
      }

      socket.onopen = () => socket.send(JSON.stringify({ type: "auth", token }));
      socket.onmessage = (evento) => {
        let mensaje;
        try {
          mensaje = JSON.parse(evento.data);
        } catch {
          return;
        }
        if (mensaje.type === "ready") {
          intento = 0;
          setEnVivo(true);
          socket.send(JSON.stringify({ type: "subscribe", topics: [`/topic/usuario/${idUsuario}/pedido`] }));
        } else if (mensaje.type === "message" && mensaje.data?.id) {
          callback.current?.(mensaje.data);
        }
      };
      socket.onclose = (evento) => {
        setEnVivo(false);
        // 4401 y 4403: la sesión ya no vale, reconectar no sirve de nada.
        if (cerrado || evento.code === 4401 || evento.code === 4403) return;
        const espera = ESPERAS_RECONEXION[Math.min(intento, ESPERAS_RECONEXION.length - 1)];
        intento += 1;
        temporizador = setTimeout(conectar, espera);
      };
      socket.onerror = () => socket?.close();
    };

    conectar();

    // StrictMode monta dos veces: se limpia todo para que no quede un socket huérfano.
    return () => {
      cerrado = true;
      clearTimeout(temporizador);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
      setEnVivo(false);
    };
  }, [idUsuario, habilitado]);

  return enVivo;
}
