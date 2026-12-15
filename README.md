# 🎄 Huellas mágicas de Navidad — Edición Turbo

Juego navideño para la familia: atrapa las huellas de Papá Noel antes de que se desvanezcan, encadena combos,
esquiva el carbón y caza el trineo. Se juega con el **mouse**, con el **dedo** en pantallas táctiles o con la
**mano frente a la cámara** (MediaPipe).

Es la versión en **React + Vite** del juego `juego_huellas_navidad_turbo.html`, con una **API en Node/Express**
y **PostgreSQL** para guardar los puntajes y la **tabla de campeones** (de hoy e histórica). La tabla de "Hoy" se
reinicia cada medianoche, así que cada noche de novena tiene su propia competencia.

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

> Si PostgreSQL no está encendido, el juego **sigue funcionando** (con el récord guardado en el navegador); solo
> la tabla de campeones muestra un aviso hasta que la base de datos vuelva.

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
│   │   │   └── handTracker.js   Cámara + reconocimiento de manos (MediaPipe, carga diferida)
│   │   ├── components/          Tablero, HUD, huellas, pantallas, tabla de campeones…
│   │   ├── hooks/               useGameEngine, useLeaderboard, useHandCamera, useKeyboardControls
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
- MediaPipe (≈150 KB de JS y 14 MB de WASM) solo se descarga al pulsar **Activar cámara**. El WASM viene del paquete
  npm y Vite lo sirve junto a la app. El modelo de la mano se descarga de Google; para usar uno propio, define
  `VITE_HAND_MODEL_URL`.

## API

| Método | Ruta                                       | Descripción                                               |
| ------ | ------------------------------------------ | --------------------------------------------------------- |
| GET    | `/api/health`                              | Estado del servidor y de PostgreSQL                       |
| GET    | `/api/messages`                            | Mensajes navideños activos                                |
| GET    | `/api/leaderboard?period=today&limit=10`   | Mejor partida de cada jugador (`period`: `today` o `all`) y estadísticas |
| POST   | `/api/games`                               | Guarda una partida y devuelve el puesto del jugador       |

Ejemplo de `POST /api/games`:

```json
{ "playerName": "Abuela Rosa", "score": 840, "maxCombo": 22, "hits": 61, "level": 8, "durationMs": 74210, "inputMode": "camera" }
```

Respuesta (`201`):

```json
{
  "game": { "id": 1, "score": 840, "maxCombo": 22, "hits": 61, "level": 8, "durationMs": 74210, "inputMode": "camera", "playedAt": "2026-12-16T01:15:00.000Z" },
  "player": { "id": 1, "name": "Abuela Rosa" },
  "isPersonalBest": true,
  "isRecord": true,
  "rank": { "today": 1, "allTime": 1 }
}
```

Los nombres no distinguen mayúsculas ("ana" y "Ana" son la misma persona). Se valida cada campo y se limita a 30
partidas guardadas por minuto por IP. Los puntajes los envía el navegador, así que no son a prueba de trampas: es un
juego familiar.

## Base de datos

| Tabla                | Contenido                                                            |
| -------------------- | -------------------------------------------------------------------- |
| `players`            | Jugadores (nombre único sin distinguir mayúsculas)                   |
| `games`              | Partidas: puntaje, combo máximo, huellas, nivel, duración, control usado y fecha |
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
| `VITE_HAND_MODEL_URL` | modelo de Google       | Modelo de MediaPipe propio (p. ej. para jugar sin internet)  |

> Cambia la contraseña de PostgreSQL si vas a publicar el juego fuera de tu casa.

## Jugar desde varios dispositivos

En modo producción (`npm run build` + `npm start`, o Docker) el servidor también escucha en la red local: desde un
celular en el mismo Wi-Fi abre `http://IP-DE-TU-PC:3001` (o `:8088` con Docker). Windows puede pedir permiso en
el firewall. La tabla de campeones se actualiza sola cada 30 segundos en todos los dispositivos.

La **cámara** solo funciona en `localhost` o con **HTTPS** (es una regla de los navegadores); desde otros
dispositivos por HTTP se juega con el dedo.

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
| La cámara no enciende | Revisa el permiso en el candado del navegador, que ninguna otra app la esté usando y que la página esté en `localhost` o HTTPS |
| No suena nada | Revisa el botón **Sonido**; los navegadores solo activan el audio después de un clic o una tecla |

## Cambios respecto al HTML original

Se mantiene la misma jugabilidad, las mismas reglas y el mismo aspecto. Además:

- Tabla de campeones en PostgreSQL (hoy e histórica), con puesto, mejor puntaje personal y récord.
- Mensajes navideños editables desde la base de datos.
- El RÉCORD del marcador tiene en cuenta el récord de la tabla.
- Con la cámara, pellizcar funciona sobre **cualquier** botón de las pantallas de inicio y final.
- La cámara se puede apagar y la preferencia de sonido se recuerda.
- Correcciones: la vibración al tocar carbón ya no cancela el parpadeo rojo de los últimos 10 segundos, y la lista de
  reglas ya no se descuadra en celulares.
