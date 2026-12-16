import { useState } from "react";
import { GAME_TIME } from "../game/config.js";

const RULES = [
	{
		icon: "🔴🟢",
		text: (
			<>
				Huellas normales: <b>+10</b> y un mensaje navideño
			</>
		),
	},
	{
		icon: "⭐",
		text: (
			<>
				Huella dorada: <b>+50 y +1 segundo</b>
			</>
		),
	},
	{
		icon: "✖",
		text: (
			<>
				Huella de carbón: <b>¡evítala!</b> −3 s y rompe el combo
			</>
		),
	},
	{
		icon: "🛷",
		text: (
			<>
				Trineo de Papá Noel: <b>+100 y +3 segundos</b>
			</>
		),
	},
	{
		icon: "✨",
		text: (
			<>
				Llena la Magia y lanza la <b>lluvia mágica</b>
			</>
		),
	},
];

export function MenuCard({ onStart, busy, error, pendingName }) {
	const [name, setName] = useState(pendingName || "");
	return (
		<div className="card">
			<div className="card-emoji">🎅👣🎄</div>
			<h2>¡Atrapa las huellas de Papá Noel!</h2>
			<p>
				Tienes <b>{GAME_TIME} segundos</b>. Las huellas se desvanecen: ¡sé
				rápido y encadena combos!
			</p>
			<ul className="rules">
				{RULES.map((rule) => (
					<li key={rule.icon}>
						<span className="i" aria-hidden="true">
							{rule.icon}
						</span>
						<span>{rule.text}</span>
					</li>
				))}
			</ul>
			<form
				className="save-form"
				onSubmit={(event) => {
					event.preventDefault();
					onStart(name);
				}}
			>
				<label className="sr-only" htmlFor="player-name">
					Tu nombre
				</label>
				<input
					id="player-name"
					value={name}
					onChange={(event) => setName(event.target.value)}
					maxLength={24}
					placeholder="Tu nombre"
					autoComplete="nickname"
					required
					disabled={busy || Boolean(pendingName)}
				/>
				<button type="submit" disabled={busy}>
					{busy
						? "Comprobando…"
						: pendingName
							? "▶ Recuperar partida"
							: "▶ ¡Jugar!"}
				</button>
			</form>
			{error && (
				<p className="save-msg error" role="alert">
					{error}
				</p>
			)}
		</div>
	);
}
