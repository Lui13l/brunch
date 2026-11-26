# Manual de uso

Guía práctica para quien monta y maneja Brunch & Co. en el restaurante, y para quien llega nuevo al proyecto. Si vas a programar, empieza por el [README.md](README.md).

## 1. Qué es cada aplicación

| Aplicación | Para quién | Dónde corre |
|---|---|---|
| Web de clientes (`frontend/`) | Clientes: menú, pedidos, reservas, chat. También trae el panel `/admin` | `http://localhost:5173` |
| App del personal (`personal/`) | Mesero, cocina y admin | `http://localhost:5174` en desarrollo |
| App de escritorio (`escritorio/`) | El PC del local: una ventana con la app del personal. Los celulares de los meseros entran por WiFi | `http://IP-del-PC:8080` |
| Backend (`backend/`) | Nadie lo ve: es la API y los avisos en vivo | `http://localhost:3000` |

Qué hace cada rol en la app del personal:

- **Mesero** (`/mesas`): abre cuentas, envía los platos a cocina, cobra y divide la cuenta.
- **Cocina** (`/cocina`): ve la cola de comandas de las mesas y los pedidos web, y marca cada plato como empezado o listo.
- **Admin** (`/admin`): caja, reportes, platos, insumos, recetas, mesas y plano del salón, pedidos, personal y auditoría.

## 2. Antes de empezar

- **Node 20.19 o superior.**
- **La `MONGO_URI` del equipo.** Pídela a quien administra el proyecto.
- **`backend/.env`**: copia `backend/.env.example` y completa `MONGO_URI` y `JWT_SECRET`. Ese archivo tiene secretos: no lo subas a git ni lo mandes por chat.

La base de datos es una sola, la de MongoDB Atlas, y la usa todo el equipo con datos reales. Por eso:

- No corras `npm run seed` si nadie te lo pidió.
- No borres ni edites pedidos, platos ni cuentas que no creaste tú.
- Lo que crees para probar debe llevar la etiqueta de prueba: correos `@e2e.brunch.test`, mesas desde el número 900 y nombres que empiezan por `[E2E]`. Así se limpia después sin riesgo (ver sección 7).

## 3. Instalar y arrancar en desarrollo

Tres terminales, una por carpeta:

```bash
cd backend  && npm install && npm run dev   # terminal 1
cd frontend && npm install && npm run dev   # terminal 2
cd personal && npm install && npm run dev   # terminal 3
```

Los detalles (variables, Google, usar la app desde el celular) están en el [README.md](README.md#cómo-ejecutarlo).

## 4. Para usarlo en el restaurante (app de escritorio)

Es la forma más simple: un PC en el local abre la ventana y los meseros entran desde el celular.

```bash
cd backend  && npm install    # una vez
cd personal && npm install    # una vez
cd escritorio
npm install                   # la primera vez baja Electron (~100 MB)
npm start                     # compila la interfaz y abre la ventana
```

Las veces siguientes, `npm run abrir` abre sin recompilar. Si cambió algo en `personal/`, usa `npm start`.

En la terminal aparece algo así:

```
✔ Servidor en http://127.0.0.1:8080
  Para los meseros: http://192.168.x.x:8080
```

Para que el mesero entre:

1. El celular y el PC deben estar en la misma red WiFi.
2. El mesero escribe esa dirección en el navegador del celular.
3. Si quiere tenerla como app: menú del navegador, "Añadir a pantalla de inicio".

Notas:

- Si salen varias direcciones, ignora las que empiezan por `172.` (son la red interna de Docker o WSL). Usa la de tu WiFi.
- Pídele al técnico que **reserve la IP del PC en el router** (reserva DHCP). Si la IP cambia, los celulares dejan de entrar.
- Si no abre desde el celular, revisa que el firewall de Windows deje pasar a Node o Electron en redes privadas.
- **Cerrar la ventana apaga el servidor.** Los celulares dejan de funcionar hasta que la abras otra vez.

**Dónde está la configuración:** `%APPDATA%\Brunch & Co. · Personal\config.env`. La primera vez se crea copiando los valores de `backend/.env`. Tiene `MONGO_URI`, `JWT_SECRET` (no la cambies: todos tendrían que volver a entrar), `PORT` (8080) y `COMANDAS_URL`. Cierra y abre el programa después de editarla.

`COMANDAS_URL` es opcional. Si la llenas (por ejemplo con la dirección de Vercel de la app del personal), la ventana abre esa dirección y no levanta servidor propio.

> **Aviso:** si el backend de Render también está en uso, los avisos en vivo no cruzan entre un servidor y otro. En ese caso usa `COMANDAS_URL` con la dirección de Vercel de la app del personal, para que todos hablen con el mismo backend.

**Alternativa con Docker:** el mismo servidor, sin Electron (sin ventana, solo para los celulares):

```bash
docker compose --profile salon up --build salon
```

Para que entren los celulares, crea un `.env` en la raíz del repo con la IP del PC (el WebSocket comprueba el origen):

```
SALON_ORIGENES=http://localhost:8080,http://192.168.1.50:8080
```

No lo corras junto con el backend normal ni con la app de escritorio: serían dos servidores y los avisos no se cruzan. Más detalle en [escritorio/README.md](escritorio/README.md).

## 5. Con Docker

Levanta las tres apps con un solo comando. Necesitas `backend/.env`; usa Atlas, no hay MongoDB en contenedor.

```bash
docker compose up --build    # web :5173, personal :5174, API :3000
docker compose down          # apagar
```

Si cambiaste código o variables `VITE_*`, vuelve a correr con `--build`. No recarga al guardar: para programar usa `npm run dev`.

## 6. En internet

La web y la app del personal van en Vercel y el backend en Render. Los pasos están en [DESPLIEGUE.md](DESPLIEGUE.md).

## 7. Comandos útiles

| Dónde | Comando | Para qué |
|---|---|---|
| `backend/` | `npm run dev` | Arrancar con recarga |
| `backend/` | `npm test` | Pruebas (MongoDB en memoria, no toca Atlas) |
| `backend/` | `npm run lint` | Revisar el código |
| `backend/` | `npm run e2e:limpiar` | Contar los datos de prueba (no borra) |
| `backend/` | `npm run e2e:limpiar -- --confirmar` | Borrar solo lo etiquetado como prueba |
| `backend/` | `npm run chat:sincronizar` | Actualizar el chatbot en la base. Lo corre una persona, no un asistente |
| `frontend/` | `npm run dev` / `npm run build` / `npm run lint` | Arrancar, compilar, revisar |
| `personal/` | `npm run dev` / `npm run build` / `npm run lint` | Arrancar, compilar, revisar |
| `escritorio/` | `npm start` | Compilar y abrir la ventana |
| `escritorio/` | `npm run abrir` | Abrir sin compilar |
| `escritorio/` | `npm run compilar` | Solo compilar la interfaz |
| raíz | `docker compose up --build` | Las tres apps en contenedores |
| raíz | `docker compose --profile salon up --build salon` | Solo el servidor del salón (8080) |
| raíz | `docker compose down` | Apagar los contenedores |

## 8. Problemas comunes

| Síntoma | Qué hacer |
|---|---|
| La app de escritorio se cierra sola al abrirla desde la terminal de VS Code | La terminal define `ELECTRON_RUN_AS_NODE`. `npm start` y `npm run abrir` ya la quitan: no lances Electron a mano |
| La ventana dice "Falta la interfaz compilada" | Ejecuta `npm run compilar` en `escritorio/`, o abre con `npm start` |
| "Falta la conexión a la base de datos" | `MONGO_URI` está vacío: escríbela en `config.env` (ver sección 4) |
| "No se pudo conectar con la base de datos" | Revisa internet; en Atlas, Network Access, que la IP de este PC esté permitida; y `MONGO_URI` en `config.env`. Si el detalle dice `queryTxt ETIMEOUT` o `ESERVFAIL`, es el DNS de la red: el programa ya prueba solo con DNS públicos; si sigue, cambia de red o pon 8.8.8.8 como DNS |
| "El puerto ya está en uso" | Hay otra copia abierta o el contenedor `salon`. Ciérralo, o cambia `PORT` en `config.env` |
| Los celulares cargan la app, pero no llega nada en vivo | Es el Origin del WebSocket. La app de escritorio agrega sola las IPs del PC. Con Docker, define `SALON_ORIGENES` con la IP. Con el backend a mano, agrega `http://<IP>:5174` a `WS_ORIGINS` en `backend/.env` y reinicia |
| El login con Google falla en `localhost:5173` | Falta agregar ese origen al cliente OAuth en Google Cloud Console |
| Cambiaste un `.env` y no se nota | Reinicia el servidor |

Más casos (comandas desde el panel, pruebas lentas, transacciones) en [Problemas comunes del README](README.md#problemas-comunes).
