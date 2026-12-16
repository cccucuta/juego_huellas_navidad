# 🎄 Huellas mágicas de Navidad — Edición Turbo

Juego navideño para la familia: atrapa las huellas de Papá Noel antes de que se desvanezcan, encadena combos,
esquiva el carbón y caza el trineo. Se juega con el **mouse** o con el **dedo** en pantallas táctiles.

Es la versión en **React + Vite** del juego `juego_huellas_navidad_turbo.html`, con una **API en Node/Express**
y **PostgreSQL** para guardar los puntajes y la **tabla de campeones** (de hoy e histórica). La tabla de "Hoy" se
reinicia cada medianoche, así que cada noche de novena tiene su propia competencia.
Consulta la tabla directamente en `/campeones`.

## Requisitos

- **Node.js 22.12 o superior** (recomendado: la LTS actual) → <https://nodejs.org>
- **Docker Desktop** para PostgreSQL (o un PostgreSQL 14+ propio, ver [Configuración](#configuración))

## Inicio rápido (desarrollo)

```bash
npm install          # instala cliente y servidor (npm workspaces)
npm run db:up        # levanta PostgreSQL 18 en Docker
npm run dev          # API en :3001 + juego con Vite en :5173
```

Abre **<http://localhost:5173>**. Las tablas se crean solas: el servidor aplica las migraciones al arrancar.

> Se necesitan la API y PostgreSQL para comprobar el nombre, iniciar la partida y guardar el resultado.

## Participación y administración

Cada nombre, sin distinguir mayúsculas, tiene una sola oportunidad. Se solicita antes de comenzar y se reserva
en la base de datos; los jugadores ya registrados también se consideran participantes. La partida se guarda
automáticamente, incluso con cero puntos.

Si se cierra o recarga la página, abre el juego en el **mismo navegador y dispositivo** y pulsa **Recuperar
partida**. El tiempo sigue corriendo mientras la página está cerrada; si se agota, se presenta y guarda el
resultado conservado. No borres los datos del navegador: contienen la credencial y el progreso de la partida.

Para habilitar otra oportunidad, configura `ADMIN_USER` y `ADMIN_PASSWORD` en el entorno del servidor o en
`.env`, reinicia la aplicación y entra en `/admin` (por ejemplo, `https://play-huellas.cccucuta.org.co/admin`).
Elige **Autorizar otra oportunidad** junto al jugador. Se conserva el historial y se cancela cualquier intento
anterior pendiente. También puedes eliminar al jugador: el panel pide confirmación y borra permanentemente sus
partidas y oportunidades junto con su registro. Tras jugar la nueva oportunidad, se necesita otra autorización
para volver a jugar.

El panel inicia sesión mediante HTTP Basic y mantiene una cookie HttpOnly durante una hora, incluso al recargar.
La sesión termina al cerrar sesión, al vencer la hora o al reiniciar el servidor. El panel y la API deben
compartir origen. Las acciones administrativas están protegidas con un token CSRF propio de la sesión.
Publica el dominio **solo por HTTPS**, usa una contraseña larga y
única y bloquea el acceso público directo al puerto HTTP del servidor detrás del proxy. El acceso se deshabilita
si faltan las credenciales; los intentos fallidos están limitados. El nombre no verifica la identidad de una
persona, que podría usar otro nombre.

## Sin instalar Node: todo con Docker

```bash
docker compose up --build
```

Abre **<http://localhost:8088>** (juego + API + PostgreSQL). Para detenerlo: `docker compose down`.

## Scripts

| Comando              | Qué hace                                                           |
| -------------------- | ------------------------------------------------------------------ |
| `npm run dev`        | Servidor API (con recarga automática) + Vite, juntos               |
| `npm run db:up`      | Inicia PostgreSQL en Docker y espera a que esté listo              |
| `npm run db:down`    | Detiene los contenedores (los datos se conservan)                  |
| `npm run db:migrate` | Aplica las migraciones pendientes a mano                           |
| `npm run build`      | Compila el cliente en `client/dist`                                |
| `npm start`          | Producción: el servidor publica la API **y** el juego compilado en <http://localhost:3001> |
| `npm test`           | Pruebas del motor (Vitest) y de la API (node:test + PostgreSQL)    |
| `npm run lint`       | ESLint del cliente                                                 |

## Estructura

```
├── client/                      React 19 + Vite 8
│   ├── src/
│   │   ├── game/
│   │   │   ├── engine.js        Motor del juego (lógica pura, sin React) + engine.test.js
│   │   │   ├── config.js        Reglas: tiempo, niveles, multiplicador, mensajes por defecto
│   │   │   ├── particles.js     Nieve, confeti y chispas en <canvas>
│   │   │   ├── sound.js         Efectos con WebAudio (sin archivos de audio)
│   │   ├── components/          Tablero, HUD, huellas, pantallas, tabla de campeones…
│   │   ├── hooks/               Integración del motor, tabla y controles
│   │   └── lib/                 Cliente de la API y localStorage
│   └── vite.config.js           Proxy de /api → servidor en desarrollo
├── server/                      Express 5 + pg
│   ├── src/
│   │   ├── index.js             Arranque, migraciones automáticas y apagado ordenado
│   │   ├── app.js / api.js      Aplicación y rutas /api
│   │   ├── repository.js        Consultas SQL
│   │   └── validation.js        Validación de datos de entrada
│   ├── db/migrations/           Esquema y mensajes navideños (SQL versionado)
│   └── test/                    Pruebas unitarias y de integración
├── docker-compose.yml           PostgreSQL 18 (+ la app completa)
├── Dockerfile                   Imagen de producción (cliente compilado + API)
└── juego_huellas_navidad_turbo.html   Versión original en un solo archivo
```

### Cómo está armado el juego

- `engine.js` contiene toda la lógica y no depende de React. Los componentes se suscriben con
  `useSyncExternalStore` y reciben una "vista" que solo cambia cuando hay algo nuevo que pintar (puntos, huellas,
  mensajes…), como mucho una vez por fotograma.
- Lo que se mueve en cada fotograma (nieve, partículas, trineo y puntero) se dibuja directamente en el canvas o en
  el DOM, así React no se re-renderiza 60 veces por segundo.
- La interfaz principal no activa la cámara. El código de la integración anterior permanece para la versión histórica.

## API

| Método | Ruta                                       | Descripción                                               |
| ------ | ------------------------------------------ | --------------------------------------------------------- |
| GET    | `/api/health`                              | Estado del servidor y de PostgreSQL                       |
| GET    | `/api/messages`                            | Mensajes navideños activos                                |
| GET    | `/api/leaderboard?period=today&limit=10`   | Mejor partida de cada jugador (`period`: `today` o `all`) y estadísticas |
| POST   | `/api/attempts`                            | Reserva el nombre con un `token` UUID v4 generado por el navegador |
| POST   | `/api/games`                               | Guarda una partida usando el mismo `token` y devuelve el puesto |
| POST   | `/api/admin/session`                       | Inicia una sesión de una hora con credenciales HTTP Basic |
| DELETE | `/api/admin/session`                       | Cierra la sesión administrativa |
| GET    | `/api/admin/players`                       | Lista jugadores; requiere autenticación administrativa |
| POST   | `/api/admin/players/:id/replay`            | Autoriza otra oportunidad; requiere autenticación administrativa |
| DELETE | `/api/admin/players/:id`                   | Elimina el jugador y en cascada sus partidas y oportunidades; requiere autenticación administrativa |

Primero, `POST /api/attempts` recibe `playerName` y `token`. La reserva es idempotente para ese token;
un nombre ya utilizado responde `409`. Ejemplo de `POST /api/games`:

```json
{ "token": "b7ad48a9-6fc0-46a5-b453-bd85c91f8ec1", "playerName": "Abuela Rosa", "score": 840, "maxCombo": 22, "hits": 61, "level": 8, "durationMs": 74210, "inputMode": "touch" }
```

Respuesta (`201`):

```json
{
  "game": { "id": 1, "score": 840, "maxCombo": 22, "hits": 61, "level": 8, "durationMs": 74210, "inputMode": "touch", "playedAt": "2026-12-16T01:15:00.000Z" },
  "player": { "id": 1, "name": "Abuela Rosa" },
  "isPersonalBest": true,
  "isRecord": true,
  "rank": { "today": 1, "allTime": 1 }
}
```

Los nombres no distinguen mayúsculas ("ana" y "Ana" son el mismo nombre). El guardado es idempotente por token.
Las reservas y los guardados comparten un límite de **400 solicitudes por IP por minuto**. Esto deja margen para
170 jugadores en un auditorio, con una reserva y un guardado por persona dentro del mismo minuto. La capacidad
real también depende del servidor y PostgreSQL. Los puntajes y el progreso los envía el navegador, así que no son
a prueba de trampas: es un juego familiar.

## Base de datos

| Tabla                | Contenido                                                            |
| -------------------- | -------------------------------------------------------------------- |
| `players`            | Jugadores (nombre único sin distinguir mayúsculas)                   |
| `games`              | Partidas: puntaje, combo máximo, huellas, nivel (máximo 20), duración, control usado y fecha |
| `game_attempts`      | Reservas, hash de credencial, resultado guardado y revocación |
| `christmas_messages` | Mensajes que aparecen al atrapar huellas (editables)                 |
| `schema_migrations`  | Migraciones aplicadas                                                |

Para abrir una consola SQL:

```bash
docker compose exec db psql -U huellas -d huellas_navidad
```

**Agregar o cambiar mensajes navideños** (el juego los carga al abrir la página):

```sql
INSERT INTO christmas_messages (emoji, title, body, sort_order)
VALUES ('🙏', 'Noche de novena', 'Que cada noche de novena nos encuentre unidos en familia.', 9);

UPDATE christmas_messages SET active = false WHERE id = 3;   -- ocultar uno
```

**Empezar de cero** (borra todos los puntajes): `docker compose down -v` y luego `npm run db:up`.

Para cambiar el esquema, agrega un archivo nuevo en `server/db/migrations/` (por ejemplo `003_algo.sql`): se aplica
solo al arrancar el servidor o con `npm run db:migrate`.

## Configuración

Copia `.env.example` como `.env` si necesitas cambiar algo; sin `.env` todo funciona con los valores por defecto.
El mismo archivo lo leen docker compose, el servidor y Vite.

| Variable              | Por defecto            | Uso                                                          |
| --------------------- | ---------------------- | ------------------------------------------------------------ |
| `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB` | `huellas` / `huellas` / `huellas_navidad` | Credenciales de PostgreSQL |
| `POSTGRES_PORT`       | `5432`                 | Puerto local de PostgreSQL (solo accesible desde este equipo) |
| `DATABASE_URL`        | —                      | Conexión completa; si existe, tiene prioridad sobre las anteriores |
| `PORT`                | `3001`                 | Puerto del servidor API                                      |
| `APP_TIMEZONE`        | zona del equipo        | Zona horaria IANA de la tabla "Hoy" (p. ej. `America/Bogota`) |
| `APP_PORT`            | `8088`                 | Puerto de la app completa en Docker                          |
| `VITE_API_URL`        | —                      | URL de la API si se publica en otro dominio                  |
| `ADMIN_USER` / `ADMIN_PASSWORD` | —             | Usuario (sin `:`) y contraseña del panel administrativo; ambos obligatorios |

> Cambia la contraseña de PostgreSQL si vas a publicar el juego fuera de tu casa.

## Jugar desde varios dispositivos

En modo producción (`npm run build` + `npm start`, o Docker) el servidor también escucha en la red local: desde un
celular en el mismo Wi-Fi abre `http://IP-DE-TU-PC:3001` (o `:8088` con Docker). Windows puede pedir permiso en
el firewall. La tabla de campeones se actualiza sola cada 30 segundos en todos los dispositivos.

Para publicar el panel administrativo y generar las credenciales de los intentos, utiliza **HTTPS**.

## Pruebas

```bash
npm test
```

- **Cliente** (Vitest): reglas del motor (cuenta regresiva, puntos, multiplicador, carbón, trineo, niveles, lluvia
  mágica y fin de partida).
- **Servidor** (node:test + supertest): validación y API completa contra una base de datos de prueba
  (`huellas_navidad_test`, se crea sola). Si PostgreSQL no está encendido, las pruebas de integración se omiten.

## Solución de problemas

| Problema | Solución |
| --- | --- |
| "La base de datos no está disponible" | `npm run db:up` y pulsa **Reintentar** en la tabla |
| `port is already allocated` / puerto en uso | Cambia `POSTGRES_PORT`, `PORT` o `APP_PORT` en `.env` |
| Ya tienes PostgreSQL instalado en el 5432 | Usa `POSTGRES_PORT=5433` en `.env` |
| El panel administrativo no permite ingresar | Configura ambas variables `ADMIN_USER` y `ADMIN_PASSWORD` y reinicia el servidor |
| No suena nada | Revisa el botón **Sonido**; los navegadores solo activan el audio después de un clic o una tecla |

## Cambios respecto al HTML original

Se mantiene la misma jugabilidad, las mismas reglas y el mismo aspecto. Además:

- Tabla de campeones en PostgreSQL (hoy e histórica), con puesto, mejor puntaje personal y récord.
- Mensajes navideños editables desde la base de datos.
- El RÉCORD del marcador tiene en cuenta el récord de la tabla.
- Una oportunidad por nombre y panel administrativo para autorizar otras.
- La preferencia de sonido se recuerda.
- Correcciones: la vibración al tocar carbón ya no cancela el parpadeo rojo de los últimos 10 segundos, y la lista de
  reglas ya no se descuadra en celulares.
