const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const rutas = require("./routes");
const { noEncontrado, manejarErrores } = require("./middleware/errores");
const { montarInterfaz } = require("./interfaz");

const app = express();

// Si el servidor queda detrás de un proxy (Render, Railway, Nginx...), indica
// cuántos saltos hay para que el límite de intentos vea la IP real del cliente.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// Solo en la app de escritorio: sirve la app del personal compilada. Va antes del
// helmet de abajo porque su CSP es distinta (ver interfaz.js). Sin STATIC_DIR no hace nada.
if (process.env.STATIC_DIR) montarInterfaz(app, process.env.STATIC_DIR);

// Cabeceras de seguridad (y oculta "X-Powered-By: Express").
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        "script-src": ["'self'", "https://accounts.google.com/gsi/client"],
        "frame-src": ["'self'", "https://accounts.google.com/gsi/"],
        "connect-src": ["'self'", "https://accounts.google.com/gsi/"],
        "style-src": ["'self'", "https://accounts.google.com/gsi/style"],
      },
    },
  })
);

// CORS_ORIGIN admite varios orígenes separados por coma. Sin definir, permite todos.
const origenes = process.env.CORS_ORIGIN?.split(",").map((o) => o.trim());
app.use(cors(origenes ? { origin: origenes } : undefined));
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        mensaje: "Servidor de Brunch funcionando correctamente"
    });
});

app.use("/api", rutas);

app.use(noEncontrado);
app.use(manejarErrores);

module.exports = app;
