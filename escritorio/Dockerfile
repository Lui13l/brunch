# Modo "salón" de la app de escritorio, en contenedor. Electron es una ventana y
# no va en un contenedor; lo que sí se puede empaquetar es su servidor: el
# backend sirviendo la app del personal compilada desde el mismo puerto, para que
# los celulares de los meseros abran http://IP-DEL-PC:8080.
# El contexto de compilación es la raíz del repo (necesita personal/ y backend/):
#   docker build -f escritorio/Dockerfile .
# No siembra datos: usa la base de backend/.env (Atlas, compartida).
FROM node:22-alpine AS interfaz

WORKDIR /app
COPY personal/package.json personal/package-lock.json ./
RUN npm ci

COPY personal/ ./

# Vacía: la interfaz habla con el mismo origen que la sirve (igual que compilar.js).
ENV VITE_BACKEND_URL=
RUN npx vite build --outDir /interfaz --emptyOutDir

FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    MONGOMS_DISABLE_POSTINSTALL=1

# Sin las dependencias de desarrollo: mongodb-memory-server descargaría ~1,3 GB.
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY backend/src ./src
COPY backend/scripts ./scripts
COPY --from=interfaz /interfaz ./interfaz

# Con STATIC_DIR el backend sirve la interfaz (src/interfaz.js).
ENV STATIC_DIR=/app/interfaz \
    PORT=8080

USER node
EXPOSE 8080

# Una sola instancia: las suscripciones del WebSocket viven en memoria.
# Con STATIC_DIR la raíz devuelve el index.html (200) sin tocar la base.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||8080)+'/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
