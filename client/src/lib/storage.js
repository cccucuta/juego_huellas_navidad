/** Preferencias guardadas en el navegador (localStorage puede no estar disponible). */

const KEYS = {
  best: 'huellasBest',
  player: 'huellasPlayer',
  sound: 'huellasSound',
  attempt: 'huellasAttempt',
}

function read(key) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Modo privado o almacenamiento lleno: no pasa nada, solo no se recuerda.
  }
}

export const storage = {
  getBest: () => Number.parseInt(read(KEYS.best) ?? '0', 10) || 0,
  setBest: (score) => write(KEYS.best, String(score)),
  getPlayerName: () => read(KEYS.player) ?? '',
  setPlayerName: (name) => write(KEYS.player, name),
  getSoundOn: () => read(KEYS.sound) !== 'off',
  setSoundOn: (on) => write(KEYS.sound, on ? 'on' : 'off'),
  getAttempt: () => JSON.parse(localStorage.getItem(KEYS.attempt) || 'null'),
  setAttempt: (attempt) => localStorage.setItem(KEYS.attempt, JSON.stringify(attempt)),
  clearAttempt: () => localStorage.removeItem(KEYS.attempt),
}
