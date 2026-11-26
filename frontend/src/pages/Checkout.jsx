import { Navigate, useNavigate } from "react-router-dom";
import { useState } from "react";
import { Banknote, Clock, CreditCard, MessageCircle, Smartphone } from "lucide-react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useCart } from "../context/CartContext";
import { useAuth } from "../context/AuthContext";
import { usePantallaCarga } from "../context/CargaContext";
import { formatearPrecio } from "../utils/formato";
import { LOCAL, TIEMPO_ESTIMADO, enlaceWhatsapp } from "../utils/horario";
import { crearPedido, crearPago } from "../services/pedidosService";
import { actualizarPerfil } from "../services/usuarioService";
import "./Checkout.css";

const METODOS = {
  efectivo: "Efectivo contra entrega",
  transferencia: "Transferencia / Nequi",
  tarjeta: "Tarjeta en puerta",
};

const ICONOS_METODO = { efectivo: Banknote, transferencia: Smartphone, tarjeta: CreditCard };

// Los pasos que sigue un pedido; son los mismos de la página de seguimiento.
const PASOS_DESPUES = [
  "Recibimos tu pedido",
  "Confirmamos tu pago",
  "Lo preparamos",
  "Va en camino",
  "Entregado",
];

const soloDigitos = (texto) => texto.replace(/\D/g, "");

const Checkout = () => {
  const { items, total, clearCart } = useCart();
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const { cubrir } = usePantallaCarga();
  const [direccion, setDireccion] = useState(user?.direccion || "");
  const [telefono, setTelefono] = useState(user?.celular || "");
  const [metodo, setMetodo] = useState("efectivo");
  const [notas, setNotas] = useState("");
  const [pagaCon, setPagaCon] = useState("");
  const [referencia, setReferencia] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Si el pedido se creó pero falló el pago, al reintentar no se duplica el pedido.
  const [pedidoCreado, setPedidoCreado] = useState(null);
  // Al terminar se vacía el carrito antes de navegar: sin esto, la guarda de
  // abajo mandaría al menú en vez de al seguimiento.
  const [terminado, setTerminado] = useState(false);

  if (items.length === 0 && !terminado) return <Navigate to="/menu" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setEnviando(true);

    // El pedido no tiene campo para el billete: va en las notas, donde lo lee el domiciliario.
    const billete = Number(soloDigitos(pagaCon));
    const observaciones = [
      notas.trim(),
      metodo === "efectivo" && billete ? `Paga con ${formatearPrecio(billete)}` : "",
    ].filter(Boolean).join(". ");

    try {
      const pedido =
        pedidoCreado ||
        (await crearPedido({
          items: items.map((i) => ({ menu_item_id: i.id, cantidad: i.qty })),
          direccion_pedido: direccion,
          observaciones: observaciones || undefined,
        }));
      setPedidoCreado(pedido);

      const idPedido = pedido.id ?? pedido._id;
      await crearPago(idPedido, metodo, metodo === "transferencia" ? referencia.trim() : "");

      // El pedido no guarda teléfono: se guarda en el perfil para que el
      // restaurante pueda contactar al cliente y para rellenarlo la próxima vez.
      if (telefono !== user.celular || !user.direccion) {
        const perfil = await actualizarPerfil({ celular: telefono, direccion: user.direccion || direccion })
          .catch(() => null);
        if (perfil) setUser(perfil);
      }

      // El pago queda pendiente hasta que el restaurante lo confirme; el
      // seguimiento explica qué sigue. Se navega detrás de la pantalla de carga.
      await cubrir("Llevando tu pedido…");
      setTerminado(true);
      clearCart();
      navigate(`/pedidos/${idPedido}`, { replace: true, state: { recien: true } });
    } catch (err) {
      setError(err.message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      <Navbar />

      <main className="checkout-main">
        <div className="contenedor entrada-pagina">
          <h1 className="checkout-title">Confirma tu pedido</h1>

          <div className="checkout-grid">
            {/* Formulario de domicilio */}
            <section className="checkout-form-section" aria-labelledby="checkout-entrega">
              <h2 id="checkout-entrega" className="checkout-section-title">Datos del domicilio</h2>

              <form id="checkout-form" className="checkout-form" onSubmit={handleSubmit}>
                <div className="campo">
                  <label htmlFor="checkout-nombre">Nombre completo</label>
                  <input id="checkout-nombre" type="text" value={user.nombre} readOnly />
                </div>
                <div className="campo">
                  <label htmlFor="checkout-direccion">Dirección de entrega</label>
                  <input
                    id="checkout-direccion"
                    type="text"
                    autoComplete="street-address"
                    placeholder="Calle 10 # 5-23, Apto 301"
                    value={direccion}
                    onChange={(e) => setDireccion(e.target.value)}
                    required
                  />
                </div>
                <div className="campo">
                  <label htmlFor="checkout-telefono">Teléfono</label>
                  <input
                    id="checkout-telefono"
                    type="tel"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="3000000000"
                    value={telefono}
                    onChange={(e) => setTelefono(soloDigitos(e.target.value))}
                    required
                  />
                </div>

                <fieldset className="checkout-metodos">
                  <legend>Método de pago</legend>
                  {Object.entries(METODOS).map(([valor, texto]) => {
                    const Icono = ICONOS_METODO[valor];
                    return (
                      <label key={valor} className="checkout-metodo">
                        <input
                          type="radio"
                          name="metodo"
                          value={valor}
                          checked={metodo === valor}
                          onChange={() => setMetodo(valor)}
                        />
                        <Icono size={20} strokeWidth={1.7} aria-hidden="true" />
                        <span>{texto}</span>
                      </label>
                    );
                  })}
                </fieldset>

                <div className="checkout-pago-info" aria-live="polite">
                  {metodo === "efectivo" && (
                    <>
                      <p>Le pagas en efectivo al domiciliario cuando llegue con tu pedido.</p>
                      <div className="campo">
                        <label htmlFor="checkout-paga-con">¿Con cuánto pagas? (opcional)</label>
                        <input
                          id="checkout-paga-con"
                          type="text"
                          inputMode="numeric"
                          placeholder="$100.000"
                          value={pagaCon ? formatearPrecio(soloDigitos(pagaCon)) : ""}
                          onChange={(e) => setPagaCon(soloDigitos(e.target.value))}
                        />
                      </div>
                    </>
                  )}
                  {metodo === "transferencia" && (
                    <>
                      <p>
                        Al confirmar te damos los pasos. Envía el comprobante por WhatsApp al{" "}
                        {LOCAL.telefono.replace("+57 ", "")} con el número de tu pedido; lo confirmamos y pasa a la cocina.
                      </p>
                      <div className="campo">
                        <label htmlFor="checkout-referencia">Referencia de la transferencia (opcional)</label>
                        <input
                          id="checkout-referencia"
                          type="text"
                          maxLength={60}
                          placeholder="Si ya pagaste, escríbela aquí"
                          value={referencia}
                          onChange={(e) => setReferencia(e.target.value)}
                        />
                      </div>
                    </>
                  )}
                  {metodo === "tarjeta" && (
                    <p>El domiciliario lleva un datáfono: puedes pagar con tarjeta débito o crédito al recibir tu pedido.</p>
                  )}
                </div>

                <div className="campo">
                  <label htmlFor="checkout-notas">Notas adicionales</label>
                  <textarea
                    id="checkout-notas"
                    placeholder="Instrucciones especiales para el domiciliario..."
                    rows={3}
                    value={notas}
                    onChange={(e) => setNotas(e.target.value)}
                  />
                </div>
              </form>
            </section>

            {/* Resumen del pedido */}
            <aside className="checkout-summary tarjeta" aria-labelledby="checkout-resumen">
              <h2 id="checkout-resumen" className="checkout-section-title">Resumen</h2>
              <p className="checkout-tiempo">
                <Clock size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>Entrega estimada: <strong>{TIEMPO_ESTIMADO}</strong></span>
              </p>

              <ul className="checkout-items">
                {items.map((item) => (
                  <li key={item.id} className="checkout-item">
                    {item.img ? (
                      <img src={item.img} alt="" className="checkout-item-img" />
                    ) : (
                      <span className="checkout-item-img" aria-hidden="true" />
                    )}
                    <span className="checkout-item-name">
                      {item.nombre}
                      <span className="checkout-item-qty">Cantidad: {item.qty}</span>
                    </span>
                    <span className="checkout-item-price">{formatearPrecio(item.precio * item.qty)}</span>
                  </li>
                ))}
              </ul>

              <div className="checkout-total-row">
                <span>Total</span>
                <span className="checkout-total-price">{formatearPrecio(total)}</span>
              </div>

              {error && <p className="aviso aviso--error" role="alert">{error}</p>}

              <button
                type="submit"
                form="checkout-form"
                className="boton boton--primario boton--ancho"
                disabled={enviando}
              >
                {enviando ? "Enviando pedido..." : "Confirmar pedido"}
              </button>

              <div className="checkout-despues">
                <h3 className="checkout-despues-titulo">Qué pasa después</h3>
                <ol>
                  {PASOS_DESPUES.map((paso) => <li key={paso}>{paso}</li>)}
                </ol>
                <p className="checkout-despues-ayuda">
                  ¿Dudas?{" "}
                  <a
                    href={enlaceWhatsapp("Hola, tengo una duda sobre mi pedido")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="enlace-whatsapp"
                  >
                    <MessageCircle size={16} strokeWidth={1.8} aria-hidden="true" />
                    Escríbenos por WhatsApp
                  </a>
                </p>
              </div>
            </aside>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
};

export default Checkout;
