import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
	allowReplay,
	deletePlayer,
	getLeaderboard,
	getStats,
	listMessages,
	listPlayers,
	saveGame,
	startAttempt,
} from "./repository.js";
import {
	parseAttempt,
	parseAttemptToken,
	parseGamePayload,
	parseLimit,
	parsePeriod,
} from "./validation.js";

/**
 * Rutas de /api.
 *
 *   GET  /api/health       Estado del servidor y de PostgreSQL
 *   GET  /api/messages     Mensajes navideños activos
 *   GET  /api/leaderboard  Tabla de campeones (?period=today|all&limit=10) + estadísticas
 *   POST /api/games        Guarda una partida y devuelve el puesto del jugador
 */
export function createApiRouter({
	pool,
	ensureDatabase,
	timezone,
	participantRequestLimitPerMinute,
	adminUser,
	adminPassword,
}) {
	const router = Router();
	const adminSessions = new Map();
	const sessionDuration = 60 * 60_000;
	const cookieName = "huellas_admin_session";

	function sessionCookieOptions(req) {
		return {
			httpOnly: true,
			sameSite: "strict",
			secure: !["localhost", "127.0.0.1", "::1"].includes(req.hostname),
			path: "/api/admin",
		};
	}

	function sessionToken(req) {
		const cookie = (req.get("cookie") || "")
			.split(";")
			.map((part) => part.trim())
			.find((part) => part.startsWith(`${cookieName}=`));
		return cookie?.slice(cookieName.length + 1);
	}

	// Garantiza que PostgreSQL responde y que las migraciones están aplicadas.
	// Si falla, el manejador de errores responde 503 (o 500 si es otro problema).
	const requireDatabase = async (req, res, next) => {
		await ensureDatabase();
		next();
	};

	const participantRequestLimiter = rateLimit({
		windowMs: 60_000,
		limit: participantRequestLimitPerMinute,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		message: {
			error:
				"Se recibieron demasiadas solicitudes en poco tiempo. Espera un minuto.",
		},
	});
	const adminLimiter = rateLimit({
		windowMs: 15 * 60_000,
		limit: 30,
		standardHeaders: "draft-8",
		legacyHeaders: false,
		skipSuccessfulRequests: true,
		message: { error: "Demasiados intentos. Espera 15 minutos." },
	});

	function requireBasicAdmin(req, res, next) {
		if (!adminUser || !adminPassword) {
			return res
				.status(503)
				.json({ error: "El acceso administrativo no está configurado." });
		}
		const header = req.get("authorization") || "";
		const encoded = header.startsWith("Basic ") ? header.slice(6) : "";
		const decoded = Buffer.from(encoded, "base64").toString("utf8");
		const separator = decoded.indexOf(":");
		const user = separator < 0 ? "" : decoded.slice(0, separator);
		const password = separator < 0 ? "" : decoded.slice(separator + 1);
		const digest = (value) => createHash("sha256").update(value).digest();
		const validUser = timingSafeEqual(digest(user), digest(adminUser));
		const validPassword = timingSafeEqual(
			digest(password),
			digest(adminPassword),
		);
		if (!validUser || !validPassword)
			return res.status(401).json({ error: "Credenciales incorrectas." });
		next();
	}

	function requireAdmin(req, res, next) {
		if (!adminUser || !adminPassword) {
			return res
				.status(503)
				.json({ error: "El acceso administrativo no está configurado." });
		}
		const token = sessionToken(req);
		const session = adminSessions.get(token);
		if (session && session.expiresAt > Date.now()) {
			if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
				const csrfToken = req.get("x-csrf-token") || "";
				if (
					!/^[a-f0-9]{64}$/.test(csrfToken) ||
					!timingSafeEqual(
						Buffer.from(csrfToken, "hex"),
						Buffer.from(session.csrfToken, "hex"),
					)
				) {
					return res
						.status(403)
						.json({
							error:
								"La protección de la sesión no es válida. Recarga la página.",
						});
				}
			}
			req.adminSession = { token, ...session };
			return next();
		}
		if (token) adminSessions.delete(token);
		return requireBasicAdmin(req, res, next);
	}

	router.get("/health", async (req, res) => {
		try {
			await ensureDatabase();
			await pool.query("SELECT 1");
			res.json({ ok: true, database: "up", timezone });
		} catch {
			res.status(503).json({ ok: false, database: "down", timezone });
		}
	});

	router.get("/messages", requireDatabase, async (req, res) => {
		res.json({ messages: await listMessages(pool) });
	});

	router.get("/leaderboard", requireDatabase, async (req, res) => {
		const period = parsePeriod(req.query.period);
		const limit = parseLimit(req.query.limit);
		const [entries, stats] = await Promise.all([
			getLeaderboard(pool, { period, limit, timezone }),
			getStats(pool, timezone),
		]);
		res.json({ period, timezone, entries, stats });
	});

	router.post(
		"/attempts",
		participantRequestLimiter,
		requireDatabase,
		async (req, res) => {
			res.status(201).json(await startAttempt(pool, parseAttempt(req.body)));
		},
	);

	router.post(
		"/games",
		participantRequestLimiter,
		requireDatabase,
		async (req, res) => {
			const game = parseGamePayload(req.body);
			const token = parseAttemptToken(req.body.token);
			res.status(201).json(await saveGame(pool, game, token, timezone));
		},
	);

	router.post(
		"/admin/session",
		adminLimiter,
		requireBasicAdmin,
		requireDatabase,
		async (req, res) => {
			const players = await listPlayers(pool);
			const now = Date.now();
			for (const [token, session] of adminSessions) {
				if (session.expiresAt <= now) adminSessions.delete(token);
			}
			const token = randomBytes(32).toString("hex");
			const expiresAt = now + sessionDuration;
			const csrfToken = randomBytes(32).toString("hex");
			adminSessions.set(token, { expiresAt, csrfToken });
			res.cookie(cookieName, token, {
				...sessionCookieOptions(req),
				maxAge: sessionDuration,
			});
			res
				.set("Cache-Control", "no-store")
				.json({ players, expiresAt, csrfToken });
		},
	);
	router.delete("/admin/session", adminLimiter, requireAdmin, (req, res) => {
		if (req.adminSession) adminSessions.delete(req.adminSession.token);
		res.clearCookie(cookieName, sessionCookieOptions(req)).status(204).end();
	});
	router.use("/admin", adminLimiter, requireAdmin, requireDatabase);
	router.get("/admin/players", async (req, res) => {
		res.set("Cache-Control", "no-store").json({
			players: await listPlayers(pool),
			...(req.adminSession && {
				expiresAt: req.adminSession.expiresAt,
				csrfToken: req.adminSession.csrfToken,
			}),
		});
	});
	router.post("/admin/players/:id/replay", async (req, res) => {
		const id = Number(req.params.id);
		if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
			return res.status(400).json({ error: "El jugador no es válido." });
		}
		await allowReplay(pool, id);
		res.status(204).end();
	});
	router.delete("/admin/players/:id", async (req, res) => {
		const id = Number(req.params.id);
		if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
			return res.status(400).json({ error: "El jugador no es válido." });
		}
		await deletePlayer(pool, id);
		res.status(204).end();
	});

	router.use((req, res) => {
		res
			.status(404)
			.json({ error: `No existe la ruta ${req.method} ${req.originalUrl}` });
	});

	return router;
}
