# Instrucciones del proyecto

## Tecnologías y estructura

- Monorepo npm con workspaces `client` y `server`; requiere Node.js 22.12 o superior.
- `client/`: aplicación principal en React 19 y Vite.
- `server/`: API en Express 5 con PostgreSQL (`pg`).
- `juego_huellas_navidad_turbo.html`: versión original independiente. La aplicación principal es `client/`; mantener ambas versiones sincronizadas solo cuando el cambio lo requiera.

## Cliente

- `client/src/App.jsx` compone la interfaz, la reserva de partida, sonido, mensajes y tabla de campeones.
- `client/src/game/engine.js` contiene la lógica del juego y no depende de React. Mantener las reglas en el motor y utilizar su suscripción (`subscribe` / `getSnapshot`) para publicar la vista.
- `client/src/game/config.js` define tiempo, niveles, dificultad, multiplicadores y mensajes predeterminados.
- La integración de cámara heredada permanece en el código, pero no está conectada a la interfaz principal.
- `client/src/game/particles.js` y `sound.js` gestionan efectos visuales y sonido.
- `client/src/hooks/` integra motor, cámara, teclado y tabla; `components/` contiene la interfaz; `lib/api.js` y `lib/storage.js` gestionan API y almacenamiento local.
- El movimiento y los efectos por fotograma se actualizan en canvas o directamente en el DOM cuando corresponde, evitando renders innecesarios de React.
- La interfaz principal usa mouse o pantalla táctil; Espacio activa la lluvia mágica.
- La API y PostgreSQL son obligatorios para reservar y guardar partidas. Los mensajes pueden usar los valores predeterminados si falla la API.
- Antes de jugar se reserva atómicamente el nombre normalizado, sin distinguir mayúsculas. Los jugadores existentes ya consumieron su oportunidad; `/admin` puede habilitar una adicional sin borrar el historial y revoca cualquier intento pendiente.
- La credencial aleatoria y el progreso del intento se guardan en localStorage del mismo navegador. Tras cerrar o recargar se puede recuperar; el tiempo continúa transcurriendo y, si se agotó, se guarda el resultado conservado. El navegador debe permitir almacenamiento local.
- El panel `/admin` inicia sesión con `ADMIN_USER` y `ADMIN_PASSWORD` mediante HTTP Basic y utiliza una cookie HttpOnly de una hora. Las peticiones que modifican datos requieren el token CSRF de la sesión en `X-CSRF-Token`. Las sesiones se guardan en memoria del servidor y se pierden al reiniciarlo; se limitan los intentos fallidos. Debe publicarse exclusivamente mediante HTTPS; proteger también el acceso directo al servidor detrás del proxy.

## Servidor y API

- `server/src/app.js` configura Express y el manejo de errores; `api.js` define rutas; `validation.js` valida y normaliza entradas; `repository.js` contiene consultas; `db.js` gestiona pool y transacciones.
- La API expone:
  - `GET /api/health`
  - `GET /api/messages`
  - `GET /api/leaderboard?period=today|all&limit=10`
  - `POST /api/attempts`: reserva de nombre idempotente mediante token UUID v4.
  - `POST /api/games`: finaliza el intento con ese token; los reintentos de guardado son idempotentes.
  - `POST /api/admin/session` y `DELETE /api/admin/session`: inician y cierran la sesión administrativa.
  - `GET /api/admin/players`, `POST /api/admin/players/:id/replay` y `DELETE /api/admin/players/:id`: requieren sesión o credenciales de administrador.
- Las partidas guardan jugador, puntaje, combo, huellas, nivel, duración y modo de entrada. Los nombres de jugador no distinguen mayúsculas; el límite es de 24 caracteres.
- Las reservas (`POST /api/attempts`) y los guardados (`POST /api/games`) comparten un límite de 400 solicitudes por IP por minuto para permitir el uso en auditorios de hasta 170 jugadores.
- El nivel máximo guardado debe coincidir con `MAX_LEVEL` del motor del juego (actualmente 20); al cambiarlo, actualizar la validación del servidor y la restricción mediante una migración nueva.
- Utilizar consultas SQL parametrizadas. Mantener validación del lado del servidor y transacciones para operaciones relacionadas con guardar una partida.
- El periodo `today` se calcula con `APP_TIMEZONE`; conservar esta zona horaria en consultas y estadísticas.
- Mantener coherentes los contratos de API entre cliente, servidor y pruebas cuando cambien campos o comportamiento.

## Base de datos

- Las migraciones SQL están en `server/db/migrations/` y se aplican en orden desde `server/src/migrate.js`, tanto al iniciar el servidor como con `npm run db:migrate`.
- Los cambios de esquema se agregan en una nueva migración; las migraciones existentes representan cambios ya versionados.
- `game_attempts` guarda el hash de la credencial del intento, su resultado y su revocación; `players.replay_allowed` habilita una única oportunidad adicional.
- El panel permite eliminar un jugador; la clave foránea con `ON DELETE CASCADE` elimina también sus partidas y oportunidades.
- La migración `004_resultado_intento.sql` agrega `game_attempts.result` cuando falta en instalaciones que aplicaron una versión anterior de `003`; no elimina partidas.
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
