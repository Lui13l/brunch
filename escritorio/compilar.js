import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const raizPersonal = path.resolve(aqui, "../personal");
const salida = path.join(aqui, "interfaz");

if (!fs.existsSync(path.join(raizPersonal, "node_modules"))) {
  console.error("Instala primero: cd personal && npm install");
  process.exit(1);
}

// La salida va a escritorio/interfaz y no a personal/dist, para no pisar la
// compilación de Vercel ni ensuciar el lint de personal.
// VITE_BACKEND_URL vacío: la interfaz habla con el mismo origen que la sirve.
// Vite da prioridad a process.env sobre los .env, así que un personal/.env que
// apunte a Render no se cuela en la versión de escritorio.
// Se llama al binario de Vite con el mismo Node, sin shell: así no hay
// diferencias entre Windows y el resto ni problemas con rutas con espacios.
const vite = path.join(raizPersonal, "node_modules", "vite", "bin", "vite.js");
const resultado = spawnSync(
  process.execPath,
  [vite, "build", "--outDir", salida, "--emptyOutDir"],
  {
    cwd: raizPersonal,
    stdio: "inherit",
    env: { ...process.env, VITE_BACKEND_URL: "" },
  }
);

if (resultado.status !== 0) {
  console.error("No se pudo compilar la app del personal.");
  process.exit(resultado.status ?? 1);
}
console.log(`Interfaz compilada en ${salida}`);
