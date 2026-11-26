import { useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { Check, Clock, MessageCircle, X } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import useSeguimientoPedido from "../hooks/useSeguimientoPedido";
import { cancelarPedido } from "../services/pedidosService";
import { codigoCorto, formatearFecha, formatearPrecio } from "../utils/formato";
import { LOCAL, TIEMPO_ESTIMADO, enlaceWhatsapp } from "../utils/horario";
import {
  ESTADOS_CANCELABLES,
  ESTADOS_PAGO,
  METODOS_PAGO as METODOS,
  PASOS_PEDIDO as PASOS,
  esperaComprobante as esperaComprobantePedido,
  nombreCompleto,
  pagoDe,
} from "../utils/estadosPedido";
import "./SeguimientoPedido.css";

const Cabecera = ({ children }) => (
  <>
    <Navbar />
    <main className="seg-main">
      <div className="contenedor seg-contenedor entrada-pagina">{children}</div>
    </main>
    <Footer />
  </>
);

const SeguimientoPedido = () => {
  const { id } = useParams();
  const { state } = useLocation();
  const { pedido, setPedido, cargando, error, actualizando, enVivo, recargar } = useSeguimientoPedido(id);
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [errorCancelar, setErrorCancelar] = useState("");

  if (cargando && !pedido) {
    return (
      <Cabecera>
        <div className="seg-esqueleto" role="status" aria-label="Cargando tu pedido">
          <span className="esqueleto seg-esqueleto-titulo" />
          <span className="esqueleto seg-esqueleto-bloque" />
          <span className="esqueleto seg-esqueleto-bloque" />
        </div>
      </Cabecera>
    );
  }

  if (!pedido) {
    const noExiste = error?.status === 404 || error?.status === 400;
    return (
      <Cabecera>
        <div className="seg-vacio tarjeta">
          <h1 className="seg-titulo">{noExiste ? "No encontramos ese pedido" : "No pudimos cargar tu pedido"}</h1>
          <p className="bajada">{noExiste ? "Revisa el enlace o busca el pedido en tu lista." : error?.message}</p>
          <div className="seg-acciones">
            {!noExiste && (
              <button type="button" className="boton boton--primario" onClick={recargar}>Intentar de nuevo</button>
            )}
            <Link to="/perfil?seccion=pedidos" className="boton boton--secundario">Ver mis pedidos</Link>
          </div>
        </div>
      </Cabecera>
    );
  }

  const codigo = codigoCorto(pedido._id ?? pedido.id);
  const pago = pagoDe(pedido);
  const cancelado = pedido.estado === "cancelado";
  const indice = PASOS.findIndex((p) => p.estado === pedido.estado);
  const finalizado = cancelado || pedido.estado === "entregado";
  const puedeCancelar = ESTADOS_CANCELABLES.includes(pedido.estado);
  const domiciliario = nombreCompleto(pedido.domiciliario_id);
  const esperaComprobante = esperaComprobantePedido(pedido);

  const cancelar = async () => {
    setCancelando(true);
    setErrorCancelar("");
    try {
      const actualizado = await cancelarPedido(pedido._id ?? pedido.id);
      // La respuesta no trae el pago ni el domiciliario: se conservan los que ya había.
      setPedido((actual) => ({ ...actual, ...actualizado, pago_id: actual.pago_id, domiciliario_id: actual.domiciliario_id }));
      setConfirmandoCancelar(false);
      recargar();
    } catch (err) {
      setErrorCancelar(err.message);
    } finally {
      setCancelando(false);
    }
  };

  return (
    <Cabecera>
      {state?.recien && (
        <section className="seg-bienvenida" aria-labelledby="seg-bienvenida-titulo">
          <h2 id="seg-bienvenida-titulo">¡Recibimos tu pedido!</h2>
          {esperaComprobante ? (
            <>
              <p>
                Para confirmarlo, envíanos el comprobante de tu transferencia por WhatsApp con el número de tu pedido.
                Apenas lo veamos, pasa a la cocina.
              </p>
              <a
                className="boton boton--primario boton--chico"
                href={enlaceWhatsapp(`Hola, envío el comprobante de mi pedido ${codigo} por ${formatearPrecio(pedido.total)}`)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
                Enviar comprobante por WhatsApp
              </a>
            </>
          ) : (
            <p>Te avisamos aquí cuando lo confirmemos. No hace falta que recargues la página.</p>
          )}
        </section>
      )}

      <header className="seg-cabecera">
        <div>
          <h1 className="seg-titulo">Pedido {codigo}</h1>
          <p className="seg-fecha">{formatearFecha(pedido.createdAt || pedido.fecha_inicio)}</p>
        </div>
        <p className="seg-tiempo">
          <Clock size={18} strokeWidth={1.8} aria-hidden="true" />
          <span>Entrega estimada: <strong>{TIEMPO_ESTIMADO}</strong></span>
        </p>
        {!finalizado && (
          <p className="seg-vivo" role="status">
            <span className={`seg-vivo-punto${enVivo ? " seg-vivo-punto--activo" : ""}`} aria-hidden="true" />
            {actualizando ? "Actualizando…" : enVivo ? "En vivo" : "Se actualiza solo"}
          </p>
        )}
      </header>

      {cancelado ? (
        <div className="seg-cancelado aviso aviso--error" role="status">
          <X size={20} strokeWidth={2} aria-hidden="true" />
          <span>Este pedido se canceló. Si fue un error, escríbenos y lo resolvemos.</span>
        </div>
      ) : (
        <ol className="seg-pasos" aria-label="Progreso del pedido">
          {PASOS.map((paso, i) => {
            const hecho = i < indice || pedido.estado === "entregado";
            const actual = i === indice && pedido.estado !== "entregado";
            return (
              <li
                key={paso.estado}
                className={`seg-paso${hecho ? " seg-paso--hecho" : ""}${actual ? " seg-paso--actual" : ""}`}
                aria-current={actual ? "step" : undefined}
              >
                <span className="seg-paso-marca" aria-hidden="true">
                  {hecho ? <Check size={16} strokeWidth={2.4} /> : i + 1}
                </span>
                <span className="seg-paso-texto">
                  <strong>{paso.titulo}</strong>
                  {(actual || (pedido.estado === "entregado" && i === PASOS.length - 1)) && <span>{paso.detalle}</span>}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="seg-grid">
        <section className="seg-bloque tarjeta" aria-labelledby="seg-detalle">
          <h2 id="seg-detalle" className="seg-subtitulo">Tu pedido</h2>
          <ul className="seg-items">
            {(pedido.items || []).map((item, i) => (
              <li key={`${item.menu_item_id || item.nombre}-${i}`}>
                <span>{item.cantidad}× {item.nombre}</span>
                <span>{formatearPrecio(item.subtotal)}</span>
              </li>
            ))}
            <li className="seg-total">
              <strong>Total</strong>
              <strong>{formatearPrecio(pedido.total)}</strong>
            </li>
          </ul>
        </section>

        <section className="seg-bloque tarjeta" aria-labelledby="seg-datos">
          <h2 id="seg-datos" className="seg-subtitulo">Pago y entrega</h2>
          <dl className="seg-datos">
            {pago && (
              <>
                <div>
                  <dt>Método de pago</dt>
                  <dd>{METODOS[pago.metodo] || pago.metodo}</dd>
                </div>
                <div>
                  <dt>Estado del pago</dt>
                  <dd>{ESTADOS_PAGO[pago.estado] || pago.estado}</dd>
                </div>
                {pago.referencia && (
                  <div>
                    <dt>Referencia</dt>
                    <dd>{pago.referencia}</dd>
                  </div>
                )}
              </>
            )}
            <div>
              <dt>Dirección</dt>
              <dd>{pedido.direccion_pedido || "No especificada"}</dd>
            </div>
            <div>
              <dt>Domiciliario</dt>
              <dd>{domiciliario || "Aún sin asignar"}</dd>
            </div>
            {pedido.observaciones && (
              <div>
                <dt>Notas</dt>
                <dd>{pedido.observaciones}</dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      {errorCancelar && <p className="aviso aviso--error" role="alert">{errorCancelar}</p>}

      {confirmandoCancelar && (
        <div className="seg-confirmar tarjeta" role="alertdialog" aria-labelledby="seg-confirmar-titulo">
          <p id="seg-confirmar-titulo">¿Seguro que quieres cancelar el pedido {codigo}?</p>
          <div className="seg-acciones">
            <button type="button" className="boton boton--primario boton--chico" onClick={cancelar} disabled={cancelando}>
              {cancelando ? "Cancelando…" : "Sí, cancelar pedido"}
            </button>
            <button
              type="button"
              className="boton boton--secundario boton--chico"
              onClick={() => setConfirmandoCancelar(false)}
              disabled={cancelando}
            >
              No, mantenerlo
            </button>
          </div>
        </div>
      )}

      <div className="seg-acciones">
        <a
          className="boton boton--secundario"
          href={enlaceWhatsapp(`Hola, quiero saber de mi pedido ${codigo}`)}
          target="_blank"
          rel="noopener noreferrer"
          title={`WhatsApp ${LOCAL.telefono}`}
        >
          <MessageCircle size={18} strokeWidth={1.8} aria-hidden="true" />
          Escribir por WhatsApp
        </a>
        {puedeCancelar && !confirmandoCancelar && (
          <button type="button" className="boton boton--secundario" onClick={() => setConfirmandoCancelar(true)}>
            Cancelar pedido
          </button>
        )}
        <Link to="/perfil?seccion=pedidos" className="boton boton--secundario">Ver mis pedidos</Link>
        <Link to="/menu" className="boton boton--primario">Hacer otro pedido</Link>
      </div>
    </Cabecera>
  );
};

export default SeguimientoPedido;
