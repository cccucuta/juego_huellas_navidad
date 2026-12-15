# Instrucciones del proyecto

## Tecnologías y estructura

- Monorepo npm con workspaces `client` y `server`; requiere Node.js 22.12 o superior.
- `client/`: aplicación principal en React 19 y Vite.
- `server/`: API en Express 5 con PostgreSQL (`pg`).
- `juego_huellas_navidad_turbo.html`: versión original independiente. La aplicación principal es `client/`; mantener ambas versiones sincronizadas solo cuando el cambio lo requiera.

## Cliente

- `client/src/App.jsx` compone la interfaz, cámara, sonido, mensajes y tabla de campeones.
- `client/src/game/engine.js` contiene la lógica del juego y no depende de React. Mantener las reglas en el motor y utilizar su suscripción (`subscribe` / `getSnapshot`) para publicar la vista.
- `client/src/game/config.js` define tiempo, niveles, dificultad, multiplicadores y mensajes predeterminados.
- `client/src/game/handTracker.js` integra MediaPipe y la cámara; el reconocimiento se carga al activar la cámara.
- `client/src/game/particles.js` y `sound.js` gestionan efectos visuales y sonido.
- `client/src/hooks/` integra motor, cámara, teclado y tabla; `components/` contiene la interfaz; `lib/api.js` y `lib/storage.js` gestionan API y almacenamiento local.
- El movimiento y los efectos por fotograma se actualizan en canvas o directamente en el DOM cuando corresponde, evitando renders innecesarios de React.
- Preservar el juego con mouse, pantalla táctil y cámara, además de los controles de teclado existentes. El acceso a cámara requiere `localhost` o HTTPS.
- Si la API no está disponible, el juego sigue siendo utilizable con los valores predeterminados y el récord local. La tabla de campeones depende del servidor.

## Servidor y API

- `server/src/app.js` configura Express y el manejo de errores; `api.js` define rutas; `validation.js` valida y normaliza entradas; `repository.js` contiene consultas; `db.js` gestiona pool y transacciones.
- La API expone:
  - `GET /api/health`
  - `GET /api/messages`
  - `GET /api/leaderboard?period=today|all&limit=10`
  - `POST /api/games`
- Las partidas guardan jugador, puntaje, combo, huellas, nivel, duración y modo de entrada. Los nombres de jugador no distinguen mayúsculas; el límite es de 24 caracteres.
- Utilizar consultas SQL parametrizadas. Mantener validación del lado del servidor y transacciones para operaciones relacionadas con guardar una partida.
- El periodo `today` se calcula con `APP_TIMEZONE`; conservar esta zona horaria en consultas y estadísticas.
- Mantener coherentes los contratos de API entre cliente, servidor y pruebas cuando cambien campos o comportamiento.

## Base de datos

- Las migraciones SQL están en `server/db/migrations/` y se aplican en orden desde `server/src/migrate.js`, tanto al iniciar el servidor como con `npm run db:migrate`.
- Los cambios de esquema se agregan en una nueva migración; las migraciones existentes representan cambios ya versionados.
- PostgreSQL local de desarrollo: `npm run db:up`; detenerlo con `npm run db:down`. La configuración de contenedores está en `docker-compose-dev.yml`.
- Las pruebas de integración usan `huellas_navidad_test` por defecto y requieren PostgreSQL. Mantener separada esa base de cualquier base con datos reales.

## Comandos

Desde la raíz del repositorio:

- `npm run dev`: inicia API y cliente para desarrollo.
- `npm run db:up` / `npm run db:down`: inicia o detiene PostgreSQL de desarrollo.
- `npm run db:migrate`: aplica migraciones pendientes.
- `npm run build`: compila el cliente en `client/dist`.
- `npm start`: inicia el servidor, que también publica el cliente compilado si existe.
- `npm test`: ejecuta las pruebas disponibles de cliente y servidor.
- `npm run lint`: ejecuta ESLint del cliente.

Las variables de entorno y sus valores predeterminados están documentados en `.env.example`; se usa `.env` en la raíz para la configuración local.
