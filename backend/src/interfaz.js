const path = require("node:path");
const express = require("express");
const helmet = require("helmet");

// Modo escritorio: el mismo servidor entrega la app del personal ya compilada,
// así la ventana y la API comparten origen (sin CORS ni VITE_BACKEND_URL).
//
// Se monta ANTES del helmet global de app.js por dos razones:
// - La CSP de la API (style-src solo 'self' y Google) bloquearía los estilos en
//   línea de React y las fuentes de Google Fonts que usa la app del personal.
// - Un archivo estático termina la respuesta aquí, así que el helmet de la API
//   nunca corre para él. Lo que no es un archivo cae a las rutas de la API, y
//   ahí helmet vuelve a fijar sus cabeceras (usa setHeader y pisa las de esta CSP).
const montarInterfaz = (app, directorio) => {
  const raiz = path.resolve(directorio);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'"],
          "style-src": ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          "font-src": ["'self'", "https://fonts.gstatic.com", "data:"],
          "img-src": ["'self'", "data:", "blob:", "https:"],
          "connect-src": ["'self'"],
        },
      },
    })
  );

  app.use(express.static(raiz));

  // Respaldo de la SPA (/mesas, /cocina…). Lo que empieza por /api no entra:
  // sigue a la API y a su 404 en JSON.
  app.get(/^(?!\/api(\/|$)).*/, (req, res) => {
    res.sendFile(path.join(raiz, "index.html"));
  });
};

module.exports = { montarInterfaz };
