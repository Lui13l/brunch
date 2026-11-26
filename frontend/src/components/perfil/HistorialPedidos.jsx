import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Clock, MessageCircle } from "lucide-react";
import { cancelarPedido } from "../../services/pedidosService";
import { codigoCorto, formatearFecha, formatearPrecio } from "../../utils/formato";
import { TIEMPO_ESTIMADO, enlaceWhatsapp } from "../../utils/horario";
import {
  ESTADOS_ACTIVOS,
  ESTADOS_CANCELABLES,
  ESTADOS_PAGO,
  METODOS_PAGO,
  PASOS_PEDIDO,
  explicacionPaso,
  nombreCompleto,
  pagoDe,
} from "../../utils/estadosPedido";
import "./HistorialPedidos.css";

// "en_camino" -> "en-camino": define el color de la etiqueta de estado.
const claseEstado = (estado) => String(estado || "").toLowerCase().replace(/[^a-z]+/g, "-");
const resumenItems = (pedido) => (pedido.items || []).map((item) => `${item.cantidad}× ${item.nombre}`).join(", ");
const fechaPedido = (pedido) => formatearFecha(pedido.createdAt || pedido.fecha_inicio);

// Los pasos van como puntos para que quepan en un celular: solo el actual
// lleva su nombre y su explicación debajo.
function ProgresoPedido({ pedido }) {
  const indice = PASOS_PEDIDO.findIndex((p) => p.estado === pedido.estado);
  const paso = PASOS_PEDIDO[indice];
  return (
    <div className="ped-progreso">
      <ol className="ped-pasos" aria-label="Progreso del pedido">
        {PASOS_PEDIDO.map((p, i) => (
          <li
            key={p.estado}
            className={`ped-punto${i < indice ? " ped-punto--hecho" : ""}${i === indice ? " ped-punto--actual" : ""}`}
            aria-current={i === indice ? "step" : undefined}
          >
            <span className="ped-punto-marca" aria-hidden="true">
              {i < indice ? <Check size={13} strokeWidth={2.6} /> : i + 1}
            </span>
            <span className="visually-hidden">{p.titulo}</span>
          </li>
        ))}
      </ol>
      <p className="ped-paso-actual">
        <strong>{paso?.titulo}</strong>
        <span>{explicacionPaso(pedido)}</span>
      </p>
    </div>
  );
}

function PedidoEnCurso({ pedido, alCambiar }) {
  const [confirmando, setConfirmando] = useState(false);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState("");
  const codigo = codigoCorto(pedido._id);
  const pago = pagoDe(pedido);
  const domiciliario = nombreCompleto(pedido.domiciliario_id);

  const cancelar = async () => {
    setCancelando(true);
    setError("");
    try {
      await cancelarPedido(pedido._id);
      setConfirmando(false);
      await alCambiar();
    } catch (err) {
      setError(err.message);
    } finally {
      setCancelando(false);
    }
  };

  return (
    <li className="ped-tarjeta">
      <article aria-label={`Pedido ${codigo}`}>
        <header className="ped-cabecera">
          <div>
            <h3 className="ped-codigo">Pedido {codigo}</h3>
            <p className="ped-fecha">{fechaPedido(pedido)}</p>
          </div>
          <p className="ped-tiempo">
            <Clock size={16} strokeWidth={1.8} aria-hidden="true" />
            <span>Entrega estimada: <strong>{TIEMPO_ESTIMADO}</strong></span>
          </p>
        </header>

        <ProgresoPedido pedido={pedido} />

        <dl className="ped-datos">
          {pago && (
            <div>
              <dt>Pago</dt>
              <dd>{METODOS_PAGO[pago.metodo] || pago.metodo} · {ESTADOS_PAGO[pago.estado] || pago.estado}</dd>
            </div>
          )}
          {domiciliario && (
            <div>
              <dt>Domiciliario</dt>
              <dd>{domiciliario}</dd>
            </div>
          )}
          <div>
            <dt>Pedido</dt>
            <dd>{resumenItems(pedido)}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd><strong>{formatearPrecio(pedido.total)}</strong></dd>
          </div>
        </dl>

        {error && <p className="aviso aviso--error" role="alert">{error}</p>}

        {confirmando ? (
          <div className="ped-confirmar" role="alertdialog" aria-label={`Cancelar el pedido ${codigo}`}>
            <p>¿Seguro que quieres cancelar el pedido {codigo}?</p>
            <div className="ped-acciones">
              <button type="button" className="boton boton--primario boton--chico" onClick={cancelar} disabled={cancelando}>
                {cancelando ? "Cancelando…" : "Sí, cancelar pedido"}
              </button>
              <button
                type="button"
                className="boton boton--secundario boton--chico"
                onClick={() => setConfirmando(false)}
                disabled={cancelando}
              >
                No, mantenerlo
              </button>
            </div>
          </div>
        ) : (
          <div className="ped-acciones">
            <a
              className="boton boton--secundario boton--chico"
              href={enlaceWhatsapp(`Hola, quiero saber de mi pedido ${codigo}`)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} strokeWidth={1.8} aria-hidden="true" />
              Escribir por WhatsApp
            </a>
            {ESTADOS_CANCELABLES.includes(pedido.estado) && (
              <button type="button" className="boton boton--secundario boton--chico" onClick={() => setConfirmando(true)}>
                Cancelar pedido
              </button>
            )}
            <Link to={`/pedidos/${pedido._id}`} className="perfil-detail-link ped-enlace">
              Ver seguimiento completo
            </Link>
          </div>
        )}
      </article>
    </li>
  );
}

function PedidoAnterior({ pedido }) {
  return (
    <li className="ped-fila">
      <div className="ped-fila-cabecera">
        <strong className="ped-fila-codigo">{codigoCorto(pedido._id)}</strong>
        <span className={`perfil-estado perfil-estado--${claseEstado(pedido.estado)}`}>
          {String(pedido.estado || "").replace(/_/g, " ")}
        </span>
        <span className="ped-fecha">{fechaPedido(pedido)}</span>
        <strong className="ped-fila-total">{formatearPrecio(pedido.total)}</strong>
      </div>
      <p className="ped-fila-detalle">{resumenItems(pedido)}</p>
      <p className="ped-fila-detalle">{pedido.direccion_pedido || "Dirección no especificada"}</p>
      <Link to={`/pedidos/${pedido._id}`} className="perfil-detail-link ped-enlace">Ver detalle</Link>
    </li>
  );
}

export function HistorialPedidos({ pedidos, cargando, error, actualizando, enVivo, recargar }) {
  const enCurso = pedidos.filter((p) => ESTADOS_ACTIVOS.includes(p.estado));
  const anteriores = pedidos.filter((p) => !ESTADOS_ACTIVOS.includes(p.estado));

  return (
    <section className="perfil-card perfil-history" aria-labelledby="pedidos-title">
      <h1 id="pedidos-title" className="perfil-title">Mis pedidos</h1>
      <p className="perfil-subtitle">Mira en qué va cada pedido sin abrir nada.</p>
      {error && <p className="aviso aviso--error" role="alert">{error}</p>}
      {cargando && pedidos.length === 0 ? (
        <div className="ped-esqueleto" role="status" aria-label="Cargando tus pedidos">
          <span className="esqueleto ped-esqueleto-bloque" />
          <span className="esqueleto ped-esqueleto-bloque" />
        </div>
      ) : pedidos.length === 0 ? (
        error ? null : <p className="perfil-history-status">Todavía no tienes pedidos.</p>
      ) : (
        <>
          {enCurso.length > 0 && (
            <>
              <p className="ped-vivo" role="status">
                <span className={`ped-vivo-punto${enVivo ? " ped-vivo-punto--activo" : ""}`} aria-hidden="true" />
                {actualizando ? "Actualizando…" : enVivo ? "En vivo" : "Se actualiza solo"}
              </p>
              <div className="ped-seccion">
                <h2 className="ped-seccion-titulo">En curso</h2>
                <ul className="ped-lista">
                  {enCurso.map((pedido) => (
                    <PedidoEnCurso key={pedido._id} pedido={pedido} alCambiar={recargar} />
                  ))}
                </ul>
              </div>
            </>
          )}
          {anteriores.length > 0 && (
            <div className="ped-seccion">
              <h2 className="ped-seccion-titulo">Anteriores</h2>
              <ul className="ped-lista ped-lista--compacta">
                {anteriores.map((pedido) => (
                  <PedidoAnterior key={pedido._id} pedido={pedido} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  );
}
