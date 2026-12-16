/** Reglas y textos del juego (los mismos de la versión HTML original). */

export const GAME_TIME = 15; // segundos
export const COUNTDOWN_STEP_MS = 750;
export const MAX_LEVEL = 13;
export const HITS_PER_LEVEL = 10;

/** Dificultad según el nivel: cada nivel aparecen más huellas, más seguido y duran menos. */
export const levelConfig = {
	interval: (level) => Math.max(340, 900 - level * 65),
	life: (level) => Math.max(1100, 2900 - level * 170),
	maxAlive: (level) => Math.min(10, 3 + level),
};

/** Multiplicador de puntos: x1 y sube uno cada 5 huellas seguidas (máximo x5). */
export const multiplierFor = (combo) => 1 + Math.min(4, Math.floor(combo / 5));

/** Mensajes por defecto; si el servidor responde, se usan los de la base de datos. */
export const DEFAULT_MESSAGES = [
	{
		emoji: "🎄",
		title: "La magia de compartir",
		body: "Que esta Navidad esté llena de abrazos, unión y momentos inolvidables.",
	},
	{
		emoji: "⭐",
		title: "Una luz para ti",
		body: "Que la esperanza ilumine tu hogar y cada uno de tus nuevos sueños.",
	},
	{
		emoji: "🎁",
		title: "Un regalo especial",
		body: "El mejor regalo es compartir tiempo y cariño con quienes más queremos.",
	},
	{
		emoji: "🔔",
		title: "Alegría navideña",
		body: "Que nunca falten motivos para sonreír, agradecer y celebrar.",
	},
	{
		emoji: "❤️",
		title: "Deseos de amor",
		body: "Que la paz y el amor acompañen a tu familia hoy y siempre.",
	},
	{
		emoji: "☃️",
		title: "Un año de oportunidades",
		body: "Que el nuevo año llegue con salud, prosperidad y nuevos comienzos.",
	},
	{
		emoji: "🕯️",
		title: "Tiempo de agradecer",
		body: "Agradece lo vivido y recibe con ilusión todo lo bueno que viene.",
	},
	{
		emoji: "🦌",
		title: "Espíritu de Navidad",
		body: "Que la generosidad y la alegría estén presentes en cada día.",
	},
];

/** Título que se gana según el puntaje final. */
export function rankFor(score) {
	if (score < 200)
		return {
			emoji: "🦌",
			text: "¡Buen comienzo! Los renos celebran tu participación.",
		};
	if (score < 600)
		return { emoji: "🧝", text: "¡Ayudante de elfo nivel experto!" };
	if (score < 1200)
		return { emoji: "🎅", text: "¡Eres el mejor ayudante de Papá Noel!" };
	return {
		emoji: "👑",
		text: "¡LEYENDA NAVIDEÑA! Papá Noel te quiere en su equipo.",
	};
}
