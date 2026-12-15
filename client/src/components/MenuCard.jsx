import { GAME_TIME } from '../game/config.js'

const RULES = [
  { icon: '🔴🟢', text: <>Huellas normales: <b>+10</b> y un mensaje navideño</> },
  { icon: '⭐', text: <>Huella dorada: <b>+50 y +3 segundos</b></> },
  { icon: '✖', text: <>Huella de carbón: <b>¡evítala!</b> −3 s y rompe el combo</> },
  { icon: '🛷', text: <>Trineo de Papá Noel: <b>+100 y +5 segundos</b></> },
  { icon: '✨', text: <>Llena la Magia y lanza la <b>lluvia mágica</b></> },
]

export function MenuCard({ onStart }) {
  return (
    <div className="card">
      <div className="card-emoji">🎅👣🎄</div>
      <h2>¡Atrapa las huellas de Papá Noel!</h2>
      <p>
        Tienes <b>{GAME_TIME} segundos</b>. Las huellas se desvanecen: ¡sé rápido y encadena combos!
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
      <button type="button" onClick={onStart}>
        ▶ ¡Jugar!
      </button>
      <p className="small">Con la cámara: pellizca sobre el botón o cierra el puño para empezar.</p>
    </div>
  )
}
