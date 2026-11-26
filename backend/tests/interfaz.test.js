// No necesita base de datos: solo comprueba cómo se sirve la interfaz compilada.
const { describe, test, before, after } = require("node:test");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const request = require("supertest");
// No usa helpers.js: ese archivo carga la app al importarse, antes de fijar STATIC_DIR.
const assert = require("node:assert/strict");

const MARCA = "interfaz-de-prueba";
let dir;
let app;

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "brunch-interfaz-"));
  fs.mkdirSync(path.join(dir, "assets"));
  fs.writeFileSync(path.join(dir, "index.html"), `<!doctype html><title>${MARCA}</title>`);
  fs.writeFileSync(path.join(dir, "assets", "x.js"), "console.log(1);");
  // Antes de cargar la app: STATIC_DIR se lee al montarla.
  process.env.STATIC_DIR = dir;
  app = require("../src/app");
});
after(() => {
  delete process.env.STATIC_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("Interfaz estática (modo escritorio)", () => {
  test("/ entrega index.html con una CSP apta para la app del personal", async () => {
    const res = await request(app).get("/");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /html/);
    assert.ok(res.text.includes(MARCA));
    const csp = res.headers["content-security-policy"];
    assert.ok(csp.includes("'unsafe-inline'"));
    assert.ok(csp.includes("fonts.googleapis.com"));
  });

  test("una ruta de la SPA vuelve a index.html", async () => {
    const res = await request(app).get("/mesas");
    assert.equal(res.status, 200);
    assert.ok(res.text.includes(MARCA));
  });

  test("sirve los archivos compilados", async () => {
    const res = await request(app).get("/assets/x.js");
    assert.equal(res.status, 200);
    assert.match(res.headers["content-type"], /javascript/);
  });

  test("lo que falta en /api sigue dando el 404 JSON de la API", async () => {
    const res = await request(app).get("/api/no-existe");
    assert.equal(res.status, 404);
    assert.ok(res.body.mensaje);
    // La CSP estricta de la API pisa la de la interfaz.
    assert.ok(!res.headers["content-security-policy"].includes("fonts.googleapis.com"));
  });
});
