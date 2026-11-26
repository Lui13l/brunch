import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const electron = createRequire(import.meta.url)("electron");

// Las terminales de VS Code definen ELECTRON_RUN_AS_NODE y, con ella, Electron
// se comporta como Node y no abre ventana. Hay que quitarla antes de lanzarlo.
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const hijo = spawn(electron, [aqui], { stdio: "inherit", env });
hijo.on("exit", (codigo) => process.exit(codigo ?? 0));
