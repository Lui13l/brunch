# Backend Brunch

API REST con Express 5 + Mongoose 9 sobre MongoDB Atlas.

## Puesta en marcha

```bash
cd backend
npm install
cp .env.example .env   # completa MONGO_URI y JWT_SECRET
npm run seed           # roles, usuario admin, categorías y productos de ejemplo
npm run dev            # http://localhost:3000
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor con recarga automática (`node --watch`) |
| `npm start` | Servidor normal |
| `npm run seed` | Carga roles, admin, el menú de Brunch & Co. e intenciones del chatbot. Se puede repetir sin duplicar nada |
| `npm test` | Tests de la API sobre una MongoDB en memoria (no toca Atlas). Corre los archivos de uno en uno: cada uno levanta su propio `mongod` |
| `npm run lint` | ESLint del backend (`eslint.config.js`) |
| `npm run chat:sincronizar` | Lleva a la base las intenciones y palabras clave del chatbot que falten respecto a `src/data/intenciones.js`. No borra ni pisa lo editado. Sin `-- --confirmar` solo muestra lo que cambiaría |
| `npm run e2e:limpiar` | Cuenta (o borra, con `-- --confirmar`) los datos de prueba e2e de la base compartida |

La primera vez que se ejecuta `npm test` se descarga el binario de MongoDB (~1,3 GB). Cada prueba necesita además unos 500 MB libres en disco. Si ya tienes MongoDB instalado puedes evitarlo así:
`MONGOMS_SYSTEM_BINARY="C:/Program Files/MongoDB/Server/8.3/bin/mongod.exe" npm test`

## Variables de entorno

Ver [.env.example](.env.example). Las obligatorias son `MONGO_URI` y `JWT_SECRET`. Para activar el login con Google, define `GOOGLE_CLIENT_ID` con el ID de cliente OAuth 2.0 de tipo aplicación web. Para que los comprobantes de pedidos salgan por correo, define `GMAIL_USUARIO` y `GMAIL_CLAVE_APP` (Gmail, sin dominio) o `RESEND_API_KEY` y `CORREO_REMITENTE` ([Resend](https://resend.com), con dominio verificado); sin ninguna, el comprobante se emite y queda "sin enviar".

## Seguridad

- **Cabeceras:** `helmet` añade las cabeceras de seguridad HTTP habituales y oculta `X-Powered-By`.
- **CORS:** solo acepta peticiones de los orígenes de `CORS_ORIGIN`. Si no se define, acepta todos (útil en desarrollo).
- **Login y registro:** como máximo `RATE_LIMIT_AUTH_MAX` intentos **fallidos** por IP cada 15 minutos (10 por defecto). Pasado el límite se responde 429.
- **Chatbot:** como máximo `RATE_LIMIT_CHAT_MAX` mensajes por usuario y minuto (20 por defecto).
- **Detrás de un proxy:** en producción con proxy, define `TRUST_PROXY=1`. Si no, todos los clientes parecerán tener la misma IP y compartirán el límite.
- **Contraseñas:** se guardan cifradas con bcrypt y nunca se devuelven en las respuestas.

## Estructura

```
src/
  server.js        arranque: conecta a la BD y levanta el servidor
  app.js           configuración de Express (CORS, JSON, rutas, errores)
  seed.js          datos iniciales
  config/          conexión a MongoDB
  models/          esquemas de Mongoose (index.js los exporta todos)
  routes/          definición de endpoints (admin/ y salon.js son las de la app del personal)
  controllers/     leen la petición, llaman a los servicios y responden
  services/        reglas de negocio compartidas: comandas, inventario, caja, pedidos,
                   cuentas (cambio de rol seguro), menu (desactivar), auditoría, chatbot,
                   facturas (PDF y correo), imagenes (fotos de platos)
  schemas/         esquemas zod de las rutas de comandas
  data/            menú inicial, intenciones del chatbot y etiquetas e2e
  middleware/      autenticación, roles, errores (JSON o texto), límites y auditar()
  utils/           HttpError, validar (zod), serializar (contrato del personal), tiempo
                   (hora de Bogotá, rangoLocal), horarioReservas, dinero, roles (ROL),
                   codigo (#XXXXXX), transaccion (conTransaccion), pagos (partes de un cobro),
                   plano (celdas del salón)
  ws/              WebSocket: hub (temas y permisos) e index (protocolo)
tests/             tests de integración (node:test + supertest)
```

## Autenticación

`POST /api/auth/login` devuelve un `token`. En las rutas protegidas se envía en la cabecera:

```
Authorization: Bearer <token>
```

Roles: `cliente` (por defecto al registrarse), `admin`, `mesero` y `cocina`. En el código se usan las constantes `ROL.*` de `utils/roles.js`.

## Endpoints

Todas las rutas empiezan por `/api`. Las respuestas incluyen `id` además de `_id`.

### Auth y usuarios
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/auth/registro` | Público | `{nombre, correo, password, direccion?, celular?}` |
| POST | `/auth/login` | Público | `{correo, password}` → `{token, usuario}` |
| POST | `/auth/google` | Público | `{credential}` (ID token verificado por Google) → `{token, usuario}` |
| GET | `/auth/perfil` | Usuario | Datos del usuario del token |
| POST | `/auth/logout` | Usuario | Revoca el token de la sesión actual |
| PUT | `/usuarios/perfil` | Usuario | Actualiza `nombre, direccion, celular, password` |
| GET | `/usuarios` | Admin | Lista usuarios (`?rol_id=`) |
| GET | `/usuarios/:id` | Admin | Detalle |
| PATCH | `/usuarios/:id/rol` | Admin | `{rol_id}`. Solo puede haber un administrador: dar el rol `admin` a otra cuenta responde 409 |

### Menú
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| GET | `/productos` | Público | Productos activos ordenados por `orden` (`?categoria=`, `?tipo=`). Admin: `?incluir_inactivos=true` |
| GET | `/productos/:id` | Público | Detalle |
| POST | `/productos` | Admin | `{tipo, nombre, precio, categoria_id, descripcion?, img_url?, orden?}`. `img_url` puede ser una ruta del frontend, como `/menu/pancakes.jpg` |
| PUT | `/productos/:id` | Admin | Actualiza campos |
| DELETE | `/productos/:id` | Admin | Lo desactiva (`activo: false`); no se borra porque los pedidos viejos lo referencian. `DELETE /api/admin/menu/:id` hace lo mismo y conserva la receta |
| GET | `/categorias` | Público | Lista |
| POST / PUT / DELETE | `/categorias[/:id]` | Admin | `{nombre, orden?}`. Se listan por `orden`. No se borra si tiene productos |

### Pedidos
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/pedidos` | Usuario | `{items: [{menu_item_id, cantidad}], direccion_pedido?, observaciones?, fecha_programada?}`. Precios y total se calculan en el servidor |
| GET | `/pedidos/mis-pedidos` | Usuario | Pedidos propios, con `pago_id` (método, estado, referencia) y `domiciliario_id` (nombre, apellido) poblados |
| GET | `/pedidos` | Admin | Todos (`?estado=`, `?usuario_id=`, `?domiciliario_id=`) |
| GET | `/pedidos/:id` | Dueño / admin | Detalle con pago y domiciliario |
| PATCH | `/pedidos/:id/cancelar` | Dueño / admin | Solo si está `pendiente` o `confirmado` |
| PATCH | `/pedidos/:id/estado` | Admin | `{estado}` |
| PATCH | `/pedidos/:id/domiciliario` | Admin | `{domiciliario_id}`. El domiciliario pasa a `ocupado`; si el pedido ya tenía otro, ese vuelve a `disponible` |

Flujo de estados (`Order.TRANSICIONES`): `pendiente → confirmado → preparando → en_camino → entregado`. Se puede cancelar desde cualquier estado anterior a `en_camino`. Al entregar o cancelar, el domiciliario vuelve a quedar `disponible`.

**Paso por la cocina.** Al confirmarse (lo confirma el admin o se aprueba su pago), los platos del pedido entran a la pantalla de cocina y descuentan inventario por receta, igual que los de una mesa:
- Cada plato lleva `estado_cocina`: `PENDIENTE → PREPARANDO → LISTO` (o `CANCELADO`).
- Cuando la cocina toca el primer plato, el pedido pasa solo a `preparando`. `en_camino` sigue siendo manual: es cuando sale el domiciliario.
- Cancelar un pedido devuelve el inventario de los platos que no habían salido de cocina.
- Confirmar y cancelar usan una transacción (necesitan replica set, como Atlas).

### Pagos
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/pagos` | Dueño del pedido | `{pedido_id, metodo, referencia?}`. `metodo`: efectivo, tarjeta o transferencia. El monto es el total del pedido |
| GET | `/pagos` | Admin | Lista (`?estado=`, `?metodo=`, `?pedido_id=`) |
| GET | `/pagos/:id` | Dueño / admin | Detalle |
| PATCH | `/pagos/:id/estado` | Admin | `{estado: "aprobado" \| "rechazado"}`. Aprobar confirma el pedido pendiente y guarda `aprobado_en`: desde ahí el pago cuenta en el arqueo de caja abierto |

### Facturas (comprobantes en PDF, solo admin)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/facturas` | Últimos 200 comprobantes (`?estado=sin_enviar\|enviada\|error`). Cada uno trae `numero` ("BC-000001"), `pedidoId`, `cliente`, `total`, `metodoPago` y `envio {estado, detalle, fecha, intentos}` |
| GET | `/facturas/pendientes` | Pedidos entregados que todavía no tienen comprobante |
| POST | `/facturas` | `{pedidoId}`. Genera el comprobante de un pedido entregado y lo envía (201). Si ya existía, responde ese mismo sin reenviarlo (200) |
| POST | `/facturas/:id/enviar` | Vuelve a enviar el correo |
| GET | `/facturas/:id/pdf` | El PDF (`application/pdf`) |

- Es un comprobante del pedido, **no una factura electrónica ante la DIAN**.
- Todo pedido que pasa a `entregado` recibe su comprobante por correo, sea cual sea el método o el estado del pago. El panel genera y reenvía los de pedidos entregados antes sin comprobante.
- El comprobante guarda una copia de los platos, el total y los datos del cliente; el PDF se arma con eso cada vez que se pide (`pdfkit`), así que no cambia si luego se edita la carta.
- El correo sale por Gmail (SMTP con `nodemailer` y una contraseña de aplicación; no necesita dominio) o por la API de Resend (necesita un dominio verificado: sin él solo entrega al correo de su propia cuenta). Si están configurados los dos, se usa Gmail. Si falla o no hay ninguno, el pedido queda entregado igual y el motivo se ve en `envio.detalle`.

### Imágenes de platos
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/admin/imagenes` | Admin | El cuerpo es la imagen (`Content-Type: image/webp`, `image/jpeg` o `image/png`; máximo 1 MB). Responde `{id, url}`; la `url` (`/api/imagenes/:id`) es la que se guarda en `imagenUrl` del plato. Errores en texto plano |
| GET | `/imagenes/:id` | Público | La imagen, con caché de un año |

- Las fotos se guardan en la base (colección `imagenes`). El panel y la app las reducen a WebP de 1200 px antes de subirlas.
- El formato se comprueba con los primeros bytes del archivo, no con la cabecera.
- Al cambiar la foto de un plato, la anterior se borra si era una subida y ningún otro plato la usa.

### Reservas
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/reservas` | Usuario | `{dia: "YYYY-MM-DD", hora: "HH:MM", cupo, ocasion?, detalles?}` |
| GET | `/reservas/mis-reservas` | Usuario | Reservas propias |
| GET | `/reservas` | Admin | Todas (`?fecha=YYYY-MM-DD`, `?estado=`) |
| GET | `/reservas/:id` | Dueño / admin | Detalle |
| PATCH | `/reservas/:id` | Dueño | `{dia, hora, cupo}`. Cambia una reserva pendiente o confirmada |
| PATCH | `/reservas/:id/cancelar` | Dueño / admin | Cancela |
| PATCH | `/reservas/:id/estado` | Admin | `{estado}`: `pendiente → confirmada → finalizada` |

Las reservas deben ser futuras y estar dentro del horario de atención: lunes a viernes de 08:00 a 18:00; sábados y domingos de 09:00 a 17:00 (la hora de cierre no se admite). La hora se evalúa en la zona del restaurante. Cada horario (misma fecha y hora) admite hasta 30 personas entre reservas pendientes y confirmadas. Al cancelar, el cupo queda disponible.

### Domiciliarios (solo admin)
| Método | Ruta | Descripción |
|---|---|---|
| GET | `/domiciliarios` | Lista (`?estado=`) |
| GET | `/domiciliarios/:id` | Detalle |
| POST | `/domiciliarios` | `{nombre, apellido}` |
| PUT | `/domiciliarios/:id` | Actualiza |
| PATCH | `/domiciliarios/:id/estado` | `{estado: "disponible" \| "ocupado" \| "inactivo"}` |
| DELETE | `/domiciliarios/:id` | Lo marca `inactivo` |

### Chatbot
| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/chat/mensaje` | Público | `{mensaje, conversacion_id?, anterior?}` → `{conversacion_id, intencion, respuesta, sugerencias}`. Sin sesión responde pero no guarda la conversación (`conversacion_id: null`); `anterior` es la última respuesta del bot, para no repetirla |
| GET | `/chat/conversaciones` | Usuario | Conversaciones propias, sin mensajes (`?estado=`). Admin: `?todas=true` |
| GET | `/chat/conversaciones/:id` | Dueño / admin | Conversación con todos sus mensajes |
| PATCH | `/chat/conversaciones/:id/finalizar` | Dueño / admin | Cierra la conversación |
| GET | `/chat/intenciones` | Admin | Lista las intenciones |
| POST | `/chat/intenciones` | Admin | `{nombre, palabras_clave: [], respuestas: [{respuesta}], sugerencias?: [], descripcion?, activa?}` |
| PUT | `/chat/intenciones/:id` | Admin | Actualiza campos (por ejemplo `{activa: false}`) |
| DELETE | `/chat/intenciones/:id` | Admin | Elimina |

**Cómo funciona:**
- **Conversación:** si no se envía `conversacion_id`, el mensaje sigue la última conversación activa del usuario, o abre una nueva.
- **Visitantes:** sin sesión el bot responde igual (menú, horario, pagos…). `{nombre}` se omite y `{ultimo_pedido}` / `{mis_reservas}` piden iniciar sesión.
- **Detección:** el texto se compara palabra por palabra con las `palabras_clave` de cada intención activa. No importan mayúsculas, tildes ni plurales ("reservas" = "reserva"), y se tolera un error de escritura en palabras de 5 letras o más ("resevar", "horaro"). Gana la que más palabras coinciden, así que "hacer un pedido" gana a "pedido"; una coincidencia exacta le gana a una aproximada. Si ninguna coincide se usa la intención `desconocida`.
- **Validaciones:** `conversacion_id` debe ser un id válido (400 si no), se quitan los caracteres de control del mensaje y no se agendan reservas a más de 90 días.
- **Preguntas sobre la carta:** "¿venden cerveza?", "¿cuánto cuesta el latte?", "un café porfa". Antes de responder que no entendió, el bot busca en la carta de la web: si el producto está, lo dice con su precio; si hay algo parecido o una sección entera ("¿qué bebidas tienen?"), lo lista; si no, avisa que no se vende y ofrece lo que hay de ese tipo. La respuesta sale con `intencion: "consulta_producto"`. Solo afirma que algo no se vende si la pregunta es claramente de venta ("venden", "cuánto cuesta"…) o lo buscado es una comida o bebida conocida; el vocabulario está en [src/data/carta.js](src/data/carta.js).
- **Charla:** saludos, "¿cómo estás?", gracias y despedidas ceden ante una pregunta de verdad: "hola, ¿a qué hora abren?" responde el horario, y empieza devolviendo el saludo.
- **Respuesta:** si la intención tiene varias respuestas, se elige una al azar y no se repite la que el bot acaba de dar (la recuerda la conversación guardada o, sin sesión, el campo `anterior`).
- **Sugerencias:** cada respuesta trae hasta 4 textos para mostrar como botones: las `sugerencias` de la intención o, si no tiene, lo que la propia respuesta pide contestar entre « » ("dime «sí» o «no»" → `["Sí", "No"]`).
- **Reservas:** un usuario con sesión puede indicar fecha (`DD/MM/AAAA` o mañana), hora y cantidad (puede responder con un número solo cuando el bot pregunta cuántas personas). El bot valida horario de atención, fechas y horas pasadas, y el límite de 30 personas; pregunta y guarda la ocasión y las notas adicionales antes de confirmar. La reserva se guarda como pendiente. También puede editar o cancelar sus reservas pendientes o confirmadas desde el chat. Los visitantes deben iniciar sesión.
- **Variables:** una respuesta puede incluir variables que se rellenan con datos reales:

| Variable | Se reemplaza por |
|---|---|
| `{nombre}` | Nombre del usuario |
| `{menu}` | Productos activos agrupados por categoría, con precio |
| `{recomendacion}` | Un plato al azar de la carta de la web, con su precio |
| `{ultimo_pedido}` | Productos, total y estado del último pedido |
| `{mis_reservas}` | Reservas próximas pendientes o confirmadas |
| `{reservas_hoy}` | **Solo admin:** reservas pendientes y confirmadas de hoy, con hora, personas y nombre. Un cliente recibe solo las suyas |
| `{pedidos_pendientes}` | **Solo admin:** cuántos pedidos web activos hay en cada estado. Un cliente recibe su último pedido |
| `{ventas_hoy}` | **Solo admin:** cuentas cobradas hoy en el salón y su total. Un cliente recibe "Esa información es solo para el equipo del restaurante." |

Las intenciones iniciales están en [src/data/intenciones.js](src/data/intenciones.js). Volver a ejecutar el seed solo crea las que falten y no sobrescribe las que el admin haya editado. Para llevar a una base ya sembrada las palabras clave nuevas, usa `npm run chat:sincronizar`; con `-- --respuestas` agrega también las respuestas que falten y pone sugerencias donde no haya. Sin `--confirmar` solo muestra lo que cambiaría.

## Salón y administración (app `personal`)

La app del personal ([../personal](../personal)) usa estas rutas. Responden en camelCase, con ids como texto, dinero y stock como números y fechas en hora de Bogotá sin `Z` (`ZONA_HORARIA`). **Sus errores son texto plano**, no JSON.

**Roles:** `admin`, `mesero`, `cocina` y `cliente`. Hacia la app salen en mayúscula (`ADMIN`, `MESERO`, `COCINA`, y `USUARIO` para cliente). Una cuenta con `activo: false` no puede entrar y sus tokens dejan de servir.

| Ruta | Quién | Qué hace |
|---|---|---|
| `POST /api/usuarios/login` | público | Login del personal: `{email, password}` → usuario plano + `token` |
| `GET /api/mesas` | mesero, cocina, admin | Mesas activas con `comandaAbiertaId`, `grupo` (números de las mesas que comparten su cuenta) y `principal` |
| `GET /api/salon/menu` | mesero, cocina, admin | Carta del salón. Cada plato trae `agotado` y `faltan` (insumos de su receta que no alcanzan para una unidad). Es un aviso: se puede vender igual |
| `/api/comandas` | mesero, admin | Abrir cuenta (`mesasExtra: [id]` junta hasta 6 mesas más), agregar, editar y quitar platos en borrador, `enviar` a cocina (descuenta inventario por receta), `cancelar`, `entregar`, `cerrar` (cobro: `{metodoPago}` o, dividida, `{pagos: [{metodo, monto, etiqueta?}]}`) |
| `PATCH /api/comandas/:id/mesas` | mesero, admin | `{mesasExtra: [id]}` reemplaza las mesas juntadas a una cuenta abierta |
| `POST /api/comandas/:id/anular` | mesero, admin | Cierra sin cobrar una cuenta sin platos servidos (vacía, solo borradores o todo cancelado). No cuenta como venta |
| `/api/cocina` | cocina, admin | `GET /pendientes` (platos de mesas **y de pedidos web**, cada uno con su `contenedor {tipo, id, titulo}`) y `PATCH /items/:id {estado: PREPARANDO\|LISTO}` |
| `/api/admin/mesas`, `/api/admin/menu` | admin | Mesas (`forma`: cuadrada, redonda o rectangular) y carta (`disponible`, `visibleWeb`, `visibleSalon`) |
| `PUT /api/admin/mesas/plano` | admin | `{mesas: [{id, x, y, rotacion}]}` guarda el plano del salón en celdas (`x` e `y` en `null` saca la mesa del plano). Rechaza mesas encimadas o fuera del plano |
| `/api/admin/insumos`, `/api/admin/recetas` | admin | Inventario (ajustes y movimientos) y recetas por plato |
| `/api/admin/caja` | admin | Abrir y cerrar caja, entradas y salidas (`metodo`: EFECTIVO, TARJETA o TRANSFERENCIA; por defecto efectivo), cuadre, historial. El cuadre suma solo las cuentas de mesa (`ventas`, `comandas`) y los pedidos web con pago aprobado y sin cancelar (`ventasWeb`, `pedidosWeb`) |
| `/api/admin/reportes/ventas\|consumo` | admin | `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD` (por defecto, hoy) o `?todo=true` para todo el tiempo |
| `/api/admin/personal` | admin | Crear meseros y cocina, cambiar rol (nunca a `ADMIN`: solo hay un administrador, responde 409), activar o desactivar, poner contraseña |
| `/api/admin/pedidos` | admin | Pedidos web (`?activos=true`, `?estado=`, fechas), `PATCH /:id/estado` y `PATCH /:id/domiciliario` con `{domiciliarioId}` (asigna o cambia quién lo lleva) |
| `/api/admin/domiciliarios` | admin | `GET`: domiciliarios que no están inactivos, como `{id, nombre, estado}`. `POST {nombre, apellido}`: registra uno |
| `/api/admin/auditoria` | admin | Quién hizo qué: `?servicio=&usuarioId=&desde=&hasta=&limite=`. Sin fechas trae todo; `?antes=<id>` pide la página siguiente (los anteriores a ese registro) |

Reglas importantes:
- Una mesa solo puede tener una cuenta abierta, y solo puede haber una caja abierta (índices únicos parciales).
- Una cuenta puede ocupar varias mesas (`mesas_extra`). Una mesa juntada no se puede abrir aparte ni juntar a otra cuenta; al cobrar se liberan todas.
- En caja, solo los movimientos en efectivo cambian lo esperado en el cajón. Los de tarjeta y transferencia suman a lo que debe cuadrar contra el datáfono o el banco.
- Enviar a cocina nunca se bloquea por falta de stock. El stock queda en negativo y se avisa con `faltantes`.
- Enviar, cancelar y cobrar usan **transacciones**, que necesitan un replica set. Atlas ya lo es; un MongoDB local suelto no.
- Cobrar con platos todavía en cocina exige `forzar: true` (solo admin): esos platos pasan a `CANCELADO`, se devuelve su inventario y desaparecen de la pantalla de cocina. No se cobran.
- Una cuenta se puede dividir: `pagos` lleva una parte por persona, cada una con su método, y la suma debe dar exactamente el total que calcula el servidor (400 si no). La comanda guarda `pagos` y `metodoPago` queda como resumen (`MIXTO` si hubo más de un método). La caja y el reporte de ventas reparten el total entre los métodos de cada parte.

### Tiempo real (WebSocket en `/ws`)

1. El cliente envía `{type:"auth", token}` y el servidor responde `ready`.
2. El cliente se suscribe con `{type:"subscribe", topics:[...]}`.
3. Los avisos llegan como `{type:"message", topic, data}`.

Temas:

| Tema | Quién puede suscribirse |
|---|---|
| `/topic/salon` | mesero, cocina, admin |
| `/topic/cocina` | cocina, admin |
| `/topic/mesero/{id}/comandas` | ese mesero o un admin |
| `/topic/admin/caja`, `/topic/admin/pedidos`, `/topic/admin/pedidos/estado`, `/topic/admin/inventario` | admin |

Avisos que no son un documento completo (llevan `tipo`):

| Tema | `tipo` | Cuándo |
|---|---|---|
| `/topic/salon` | `mesaCompleta` | La cocina terminó todo lo de una mesa |
| `/topic/salon` | `carta` | Cambió el inventario: la carta del salón puede tener otros platos agotados |
| `/topic/salon` | `mesas` | Se creó, editó o borró una mesa |
| `/topic/admin/inventario` | `inventario` | Hubo un movimiento de inventario |
| `/topic/cocina` | `pedidoWeb` | Un pedido web entró a cocina o se canceló |

`/topic/admin/pedidos/estado` trae `{id, estado, siguientes, cocina}` y, cuando cambia quién lleva el pedido, también `domiciliario`; `cocina` es `{total, listos, completo}` o `null` si el pedido aún no entra a cocina.

Códigos de cierre:
- **4401**: la sesión no vale (token inválido, logout o cuenta desactivada).
- **4403**: cambió el rol del usuario.

El origen del navegador debe estar en `WS_ORIGINS` (o en `CORS_ORIGIN`). Las suscripciones viven en memoria, así que hay que usar **una sola instancia** del backend.

### Pruebas e2e en la base compartida

Las pruebas end-to-end marcan todo lo que crean:
- correos `@e2e.brunch.test`
- mesas con número 900 o más, o con nombre que empieza por `E2E`
- insumos y platos con nombre que empieza por `[E2E]`

Para limpiar:
- `npm run e2e:limpiar` cuenta lo que borraría.
- `npm run e2e:limpiar -- --confirmar` lo borra.

## Errores

Las respuestas de error de la web tienen la forma `{ "mensaje": "..." }`, y los errores de validación añaden un array `errores`. Las rutas del personal responden el mismo mensaje en texto plano.

| Código | Cuándo |
|---|---|
| 400 | Datos inválidos, id mal formado o transición de estado no permitida |
| 401 | Falta el token o no es válido |
| 403 | El rol no tiene permiso o el recurso es de otro usuario |
| 404 | Recurso o ruta inexistente |
| 409 | Duplicado (correo, categoría) o conflicto: domiciliario ocupado, pago repetido, o el pedido, pago o reserva cambió mientras tanto (los cambios de estado son condicionales y dos peticiones a la vez no se pisan) |
| 429 | Demasiados intentos (login, registro o mensajes al chatbot) |
