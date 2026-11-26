import { app, BrowserWindow, shell } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { arrancar, FalloArranque } from "./arranque.js";

// Solo modo desarrollo: lee el backend y la interfaz de este repositorio.
// Todavía no hay instalador (empaquetado); cuando lo haya, estas rutas cambian.
const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizBackend = path.resolve(aqui, "../backend");
const directorioInterfaz = path.join(aqui, "interfaz");
const envDesarrollo = path.resolve(aqui, "../backend/.env");

const TITULO = "Brunch & Co. · Personal";
// Mismo color de fondo (--color-sala) que la app del personal, para que no
// parpadee en blanco mientras carga.
const COLOR_FONDO = "#faf6ef";

let servidor = null;
let ventana = null;

// Una sola copia a la vez: dos servidores pelearían por el puerto.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (ventana) {
      if (ventana.isMinimized()) ventana.restore();
      ventana.focus();
    }
  });

  app.whenReady().then(iniciar);
}

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: COLOR_FONDO,
    title: TITULO,
    show: false,
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false },
  });
  ventana.once("ready-to-show", () => ventana.show());
  // Los enlaces externos se abren en el navegador, no dentro de la app.
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  ventana.on("closed", () => {
    ventana = null;
  });
  return ventana;
}

function mostrarError(error) {
  const falla =
    error instanceof FalloArranque
      ? error
      : new FalloArranque("Error inesperado", String(error?.message ?? error), []);
  console.error(`✖ ${falla.titulo}: ${falla.detalle}`);
  const v = ventana ?? crearVentana();
  v.loadFile(path.join(aqui, "ventanas", "error.html"), {
    search: new URLSearchParams({
      titulo: falla.titulo,
      detalle: falla.detalle,
      consejos: JSON.stringify(falla.consejos ?? []),
    }).toString(),
  });
}

async function iniciar() {
  try {
    servidor = await arrancar({
      rutaConfig: path.join(app.getPath("userData"), "config.env"),
      raizBackend,
      directorioInterfaz,
      envDesarrollo,
    });
  } catch (error) {
    mostrarError(error);
    return;
  }

  if (servidor.remoto) {
    console.log(`✔ Abriendo ${servidor.url}`);
  } else {
    console.log(`✔ Servidor en ${servidor.url}`);
    for (const direccion of servidor.direcciones) {
      console.log(`  Para los meseros: ${direccion}`);
    }
  }
  crearVentana().loadURL(servidor.url);
}

app.on("window-all-closed", () => app.quit());
app.on("before-quit", () => {
  // Se suelta la referencia antes de cerrar para no cerrar dos veces.
  const actual = servidor;
  servidor = null;
  actual?.cerrar().catch(() => {});
});
