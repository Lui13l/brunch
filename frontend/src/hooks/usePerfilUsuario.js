import { useEffect, useState } from "react";
import useMisPedidos from "./useMisPedidos";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { usePantallaCarga } from "../context/CargaContext";
import { actualizarPerfil } from "../services/usuarioService";
import { actualizarReserva, cancelarReserva, misReservas } from "../services/reservasService";

const FORMULARIO_INICIAL = (user) => ({
  nombre: user?.nombre || "",
  direccion: user?.direccion || "",
  celular: user?.celular || "",
  password: "",
  confirmarPassword: "",
});

export default function usePerfilUsuario() {
  // El seguimiento de un pedido vuelve aquí con ?seccion=pedidos.
  const [parametros] = useSearchParams();
  const [seccion, setSeccion] = useState(() =>
    ["pedidos", "reservas"].includes(parametros.get("seccion")) ? parametros.get("seccion") : "perfil");
  const { user, setUser, logout } = useAuth();
  const navigate = useNavigate();
  const { cubrir } = usePantallaCarga();
  const [form, setForm] = useState(() => FORMULARIO_INICIAL(user));
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const listaPedidos = useMisPedidos(seccion === "pedidos");
  const [reservas, setReservas] = useState([]);
  const [cargandoReservas, setCargandoReservas] = useState(false);
  const [errorReservas, setErrorReservas] = useState("");
  const [reservaCancelandoId, setReservaCancelandoId] = useState(null);
  const [reservaGuardandoId, setReservaGuardandoId] = useState(null);

  useEffect(() => {
    let activo = true;

    const cargarReservas = async () => {
      setCargandoReservas(true);
      setErrorReservas("");
      try {
        const resultado = await misReservas();
        if (activo) setReservas(resultado);
      } catch (err) {
        if (activo) setErrorReservas(err.message);
      } finally {
        if (activo) setCargandoReservas(false);
      }
    };

    if (seccion === "reservas") cargarReservas();

    return () => {
      activo = false;
    };
  }, [seccion]);

  const cambiarCampo = (event) => {
    const { name, value } = event.target;
    setForm((actual) => ({ ...actual, [name]: value }));
  };

  const guardarPerfil = async (event) => {
    event.preventDefault();
    setError("");
    setMensaje("");

    if (form.password && form.password.length < 6) {
      setError("La nueva contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (form.password !== form.confirmarPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }

    setGuardando(true);
    try {
      const datos = {
        nombre: form.nombre,
        direccion: form.direccion,
        celular: form.celular,
        ...(form.password ? { password: form.password } : {}),
      };
      setUser(await actualizarPerfil(datos));
      setForm((actual) => ({ ...actual, password: "", confirmarPassword: "" }));
      setMensaje("Tu perfil se actualizó correctamente.");
    } catch (err) {
      setError(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const cerrarSesion = async () => {
    setError("");
    setCerrandoSesion(true);
    try {
      // Primero se tapa la página: al salir, el perfil deja de poder mostrarse.
      await cubrir("¡Hasta pronto!");
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.message);
      setSeccion("perfil");
      setCerrandoSesion(false);
    }
  };

  const cancelarReservaPerfil = async (reserva) => {
    const dia = reserva.dia?.slice(0, 10);
    if (!window.confirm(`¿Cancelar tu reserva del ${dia} a las ${reserva.hora}?`)) return;

    setErrorReservas("");
    setReservaCancelandoId(reserva._id);
    try {
      const actualizada = await cancelarReserva(reserva._id);
      setReservas((actuales) => actuales.map((item) => (item._id === actualizada._id ? actualizada : item)));
    } catch (err) {
      setErrorReservas(err.message);
    } finally {
      setReservaCancelandoId(null);
    }
  };

  const editarReservaPerfil = async (id, datos) => {
    setErrorReservas("");
    setReservaGuardandoId(id);
    try {
      const actualizada = await actualizarReserva(id, datos);
      setReservas((actuales) => actuales.map((item) => (item._id === actualizada._id ? actualizada : item)));
      return true;
    } catch (err) {
      setErrorReservas(err.message);
      return false;
    } finally {
      setReservaGuardandoId(null);
    }
  };

  return {
    seccion,
    setSeccion,
    user,
    form,
    cambiarCampo,
    guardarPerfil,
    error,
    mensaje,
    guardando,
    cerrarSesion,
    cerrandoSesion,
    listaPedidos,
    reservas,
    cargandoReservas,
    errorReservas,
    reservaCancelandoId,
    cancelarReservaPerfil,
    reservaGuardandoId,
    editarReservaPerfil,
  };
}
