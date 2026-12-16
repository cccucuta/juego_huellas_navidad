export function Toolbar({ magicReady, onMagic, soundOn, onToggleSound }) {
	return (
		<div className="toolbar">
			<button
				type="button"
				className={magicReady ? "magic ready" : "magic"}
				onClick={onMagic}
				disabled={!magicReady}
			>
				✨ Lluvia mágica
			</button>
			<button
				type="button"
				className="secondary"
				onClick={onToggleSound}
				aria-pressed={soundOn}
			>
				{soundOn ? "🔊 Sonido: sí" : "🔇 Sonido: no"}
			</button>
		</div>
	);
}
