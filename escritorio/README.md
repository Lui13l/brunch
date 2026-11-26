# Escritorio

Ventana de escritorio (Electron) que abre la app del personal (comandas, cocina y caja) sin navegador. Por dentro levanta el backend y sirve la interfaz compilada de [personal/](../personal/) desde el mismo puerto, así los celulares de los meseros también pueden entrar por WiFi.

## Cómo abrirlo

Necesitas Node 20.19 o superior, y `npm install` hecho en `backend/` y en `personal/`.

```bash
cd escritorio
npm install
npm start          # compila la interfaz y abre la ventana
npm run abrir      # abre sin recompilar
npm run compilar   # solo compila (va a escritorio/interfaz/)
```

La primera vez crea `config.env` copiando lo que ya tienes en `backend/.env`. No siembra datos: usa la misma base compartida del equipo.

## Dónde está la configuración

`%APPDATA%\Brunch & Co. · Personal\config.env` en Windows (Electron usa el `productName` del `package.json`). Trae `MONGO_URI`, `JWT_SECRET` (no la cambies: todos tendrían que volver a entrar), `PORT` (8080) y `COMANDAS_URL`. Cierra y vuelve a abrir el programa después de editarla.

## Meseros por WiFi

En la terminal aparece `Para los meseros: http://IP:8080`. Esa dirección se teclea en el celular, con el PC y el celular en la misma red. Si no abre, revisa que el firewall de Windows permita Node/Electron en redes privadas.

## Usar el servidor de Render (`COMANDAS_URL`)

Si llenas `COMANDAS_URL` (por ejemplo con la dirección de Vercel de la app del personal), la ventana abre esa dirección y no levanta servidor propio. Úsalo cuando el backend de Render esté en uso: **el tiempo real no cruza entre este servidor y el de Render** (las suscripciones viven en la memoria de cada uno), así que no los mezcles.

## Con Docker

Electron es una ventana y no corre en un contenedor, pero su servidor sí: el backend sirviendo la interfaz compilada en el puerto 8080. Necesitas `backend/.env`; no siembra datos.

```bash
docker compose --profile salon up --build salon
```

Para entrar desde los celulares, define la dirección del PC antes de levantarlo (el WebSocket compara el Origin con esa lista): `SALON_ORIGENES=http://localhost:8080,http://192.168.1.50:8080`. No lo corras junto con el servicio `backend`: el tiempo real no cruza entre los dos.

## Notas

- Si la ventana no se abre desde una terminal de VS Code, es por `ELECTRON_RUN_AS_NODE`: `npm start` y `npm run abrir` ya la quitan antes de lanzar Electron.
- Todavía no hay instalador: solo funciona desde este repositorio.
