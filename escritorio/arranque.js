import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

// Error con instrucciones para la persona: la ventana de error lo muestra tal cual.
export class FalloArranque extends Error {
  constructor(titulo, detalle, consejos = []) {
    super(`${titulo}: ${detalle}`);
    this.name = "FalloArranque";
    this.titulo = titulo;
    this.detalle = detalle;
    this.consejos = consejos;
  }
}

// Claves del backend/.env que NO se heredan: son de otro modo de ejecución.
const NO_HEREDAR = new Set(["PORT", "CORS_ORIGIN", "WS_ORIGINS", "TRUST_PROXY"]);
const PUERTO_POR_DEFECTO = 8080;

function leerEnv(ruta) {
  const valores = {};
  if (!ruta || !fs.existsSync(ruta)) return valores;
  for (const linea of fs.readFileSync(ruta, "utf8").split(/\r?\n/)) {
    const texto = linea.trim();
    if (!texto || texto.startsWith("#")) continue;
    const igual = texto.indexOf("=");
    if (igual < 1) continue;
    const clave = texto.slice(0, igual).trim();
    let valor = texto.slice(igual + 1).trim();
    if (/^(".*"|'.*')$/.test(valor)) valor = valor.slice(1, -1);
    valores[clave] = valor;
  }
  return valores;
}

// Primera vez: crea config.env. En desarrollo hereda lo que ya tiene backend/.env
// para que quien ya corre el backend no copie secretos a mano.
function crearConfig(rutaConfig, envDesarrollo) {
  const heredado = leerEnv(envDesarrollo);
  const propias = new Set(["MONGO_URI", "JWT_SECRET", "COMANDAS_URL"]);
  const resto = Object.entries(heredado).filter(
    ([clave]) => !NO_HEREDAR.has(clave) && !propias.has(clave)
  );
  const jwt = heredado.JWT_SECRET || crypto.randomBytes(48).toString("hex");
  const lineas = [
    "# Configuración de Brunch & Co. · Personal (escritorio).",
    "# Cierra y vuelve a abrir el programa después de cambiar algo.",
    "",
    "# La misma base del equipo. No la cambies si no sabes.",
    `MONGO_URI=${heredado.MONGO_URI ?? ""}`,
    "",
    "# NO la cambies: todos tendrían que volver a entrar.",
    `JWT_SECRET=${jwt}`,
    "",
    "# Puerto del servidor. 8080 para no chocar con `npm run dev` del backend (3000).",
    "# Es el que teclean los meseros desde el celular.",
    `PORT=${PUERTO_POR_DEFECTO}`,
    "",
    "# Si se llena, por ejemplo con la dirección de Vercel de la app del personal,",
    "# la ventana abre esa dirección y no levanta servidor propio. Úsalo si el backend",
    "# de Render está en uso, porque dos backends no comparten el tiempo real.",
    "COMANDAS_URL=",
  ];
  if (resto.length) {
    lineas.push("", "# Otras variables heredadas del backend.");
    for (const [clave, valor] of resto) lineas.push(`${clave}=${valor}`);
  }
  fs.mkdirSync(path.dirname(rutaConfig), { recursive: true });
  fs.writeFileSync(rutaConfig, lineas.join("\n") + "\n", "utf8");
}

// Direcciones IPv4 de la red local, sin la interna ni las 169.254.* (sin DHCP).
function direccionesLan() {
  const lista = [];
  for (const interfaces of Object.values(os.networkInterfaces())) {
    for (const i of interfaces ?? []) {
      if (i.family !== "IPv4" || i.internal || i.address.startsWith("169.254.")) continue;
      lista.push(i.address);
    }
  }
  return lista;
}

export async function arrancar({ rutaConfig, raizBackend, directorioInterfaz, envDesarrollo }) {
  if (!fs.existsSync(rutaConfig)) crearConfig(rutaConfig, envDesarrollo);
  const config = leerEnv(rutaConfig);

  // Modo remoto: solo se abre una dirección ya publicada; no se toca backend ni interfaz.
  if (config.COMANDAS_URL) {
    return { remoto: true, url: config.COMANDAS_URL, direcciones: [], cerrar: async () => {} };
  }

  if (!fs.existsSync(path.join(directorioInterfaz, "index.html"))) {
    throw new FalloArranque("Falta la interfaz compilada", "No existe la carpeta con la app del personal ya compilada.", [
      "Ejecuta `cd escritorio && npm run compilar`.",
      "O abre con `npm start`, que compila primero.",
    ]);
  }

  if (!config.MONGO_URI) {
    throw new FalloArranque("Falta la conexión a la base de datos", "MONGO_URI está vacío.", [
      `Escribe la MONGO_URI del equipo en \`${rutaConfig}\`.`,
    ]);
  }

  const puerto = Number(config.PORT) || PUERTO_POR_DEFECTO;
  const direcciones = direccionesLan().map((ip) => `http://${ip}:${puerto}`);
  const origenes = [`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`, ...direcciones];

  // Lo que ya esté en el entorno (por ejemplo definido a mano) manda sobre el archivo.
  for (const [clave, valor] of Object.entries(config)) {
    if (clave === "PORT" || clave === "COMANDAS_URL") continue;
    if (process.env[clave] === undefined) process.env[clave] = valor;
  }
  // Siempre se pisan: el origen de las peticiones es este mismo servidor.
  process.env.CORS_ORIGIN = origenes.join(",");
  process.env.WS_ORIGINS = origenes.join(",");
  process.env.STATIC_DIR = directorioInterfaz;

  // Se carga el backend desde su propia carpeta, con su mongoose: el mismo
  // que usan los modelos.
  const requerir = createRequire(path.join(raizBackend, "package.json"));
  const app = requerir("./src/app.js");
  const mongoose = requerir("mongoose");
  const { adjuntarWebSocket } = requerir("./src/ws");

  // No se usa config/database.js: llama a process.exit(1) si falla y cerraría Electron sin explicar nada.
  try {
    // Si el DNS de la red no resuelve Atlas, pasa a DNS públicos antes de conectar.
    await requerir("./src/config/dnsAtlas.js").asegurarDnsAtlas(process.env.MONGO_URI);
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  } catch (error) {
    const detalle = String(error?.message ?? error).trim().split("\n").pop();
    throw new FalloArranque("No se pudo conectar con la base de datos", detalle, [
      "Revisa la conexión a internet.",
      "En Atlas → Network Access, que la IP de este PC esté permitida.",
      `Revisa MONGO_URI en \`${rutaConfig}\`.`,
    ]);
  }

  // Igual que backend/src/server.js. No se siembra nada: la base es compartida.
  await Promise.all(mongoose.modelNames().map((n) => mongoose.model(n).init()));
  const hola = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hola.setName && hola.msg !== "isdbgrid") {
    console.warn("Aviso: MongoDB no es un replica set; enviar a cocina y otras operaciones fallarán. Usa Atlas o un replica set local.");
  }

  const server = http.createServer(app);
  const cerrarWs = adjuntarWebSocket(server);

  try {
    // 0.0.0.0: así también entran los celulares de los meseros por WiFi.
    await new Promise((resolver, rechazar) => {
      server.once("error", rechazar);
      server.listen(puerto, "0.0.0.0", resolver);
    });
  } catch (error) {
    cerrarWs();
    await mongoose.disconnect().catch(() => {});
    if (error.code === "EADDRINUSE") {
      throw new FalloArranque("El puerto ya está en uso", `Algo más usa el puerto ${puerto}.`, [
        "Cierra la otra copia de este programa si la tienes abierta.",
        `O cambia PORT en \`${rutaConfig}\`.`,
      ]);
    }
    throw error;
  }

  return {
    remoto: false,
    puerto,
    direcciones,
    url: `http://127.0.0.1:${puerto}`,
    cerrar: async () => {
      cerrarWs();
      await new Promise((r) => server.close(() => r()));
      await mongoose.disconnect();
    },
  };
}
