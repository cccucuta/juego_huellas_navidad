import { existsSync } from "node:fs";
import express from "express";
import { createApiRouter } from "./api.js";
import { isDatabaseUnavailable } from "./db.js";
import { HttpError } from "./http-error.js";

export const DB_UNAVAILABLE_MESSAGE =
	'La base de datos no está disponible. Inicia PostgreSQL con "npm run db:up" y vuelve a intentarlo.';

/**
 * Crea la aplicación Express. Recibe sus dependencias para poder probarla con otra base de datos.
 * @param {object} options
 * @param {import('pg').Pool} options.pool
 * @param {() => Promise<unknown>} options.ensureDatabase  Conecta y aplica migraciones (con reintento).
 * @param {string} options.timezone  Zona horaria IANA para la tabla "Hoy".
 * @param {string} [options.clientDist]  Carpeta del cliente compilado para servirlo en producción.
 * @param {number} [options.participantRequestLimitPerMinute]  Reservas y guardados por IP por minuto.
 */
export function createApp({
	pool,
	ensureDatabase,
	timezone,
	clientDist,
	participantRequestLimitPerMinute = 400,
	adminUser,
	adminPassword,
}) {
	const app = express();
	app.disable("x-powered-by");
	app.use(express.json({ limit: "10kb" }));

	app.use(
		"/api",
		createApiRouter({
			pool,
			ensureDatabase,
			timezone,
			participantRequestLimitPerMinute,
			adminUser,
			adminPassword,
		}),
	);

	if (clientDist && existsSync(clientDist)) {
		app.use(express.static(clientDist));
		app.get(["/admin", "/campeones"], (req, res) =>
			res.sendFile("index.html", { root: clientDist }),
		);
	}

	app.use(errorHandler);
	return app;
}

// Express 5 reenvía aquí también los errores de las rutas async.
function errorHandler(err, req, res, next) {
	if (res.headersSent) return next(err);
	if (err.type === "entity.parse.failed") {
		return res
			.status(400)
			.json({ error: "El cuerpo de la petición no es un JSON válido" });
	}
	if (err.type === "entity.too.large") {
		return res.status(413).json({ error: "La petición es demasiado grande" });
	}
	if (err instanceof HttpError) {
		return res
			.status(err.status)
			.json({
				error: err.message,
				...(err.details && { details: err.details }),
			});
	}
	if (isDatabaseUnavailable(err)) {
		return res.status(503).json({ error: DB_UNAVAILABLE_MESSAGE });
	}
	console.error("[api] Error inesperado:", err);
	return res.status(500).json({ error: "Error interno del servidor" });
}
