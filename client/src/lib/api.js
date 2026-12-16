/** Cliente de la API de puntajes. En desarrollo Vite redirige /api al servidor Express. */

const BASE_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const TIMEOUT_MS = 8000

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request(path, { signal, ...options } = {}) {
  // AbortController manual (en vez de AbortSignal.any/timeout) para funcionar también en iPhones con iOS < 17.4.
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, TIMEOUT_MS)
  const forwardAbort = () => controller.abort()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', forwardAbort, { once: true })

  let response
  try {
    response = await fetch(`${BASE_URL}/api${path}`, {
      ...options,
      headers: { Accept: 'application/json', ...(options.body && { 'Content-Type': 'application/json' }), ...options.headers },
      signal: controller.signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    if (timedOut) throw new ApiError('El servidor tardó demasiado en responder.')
    throw new ApiError('No hay conexión con el servidor. ¿Está corriendo "npm run dev"?')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const fallback =
      response.status >= 500
        ? 'El servidor no está disponible en este momento.'
        : `La petición falló (código ${response.status}).`
    throw new ApiError(data?.error || fallback, response.status)
  }
  return data
}

export const api = {
  /** @returns {Promise<{messages: Array<{id: number, emoji: string, title: string, body: string}>}>} */
  getMessages: (options) => request('/messages', options),

  /** @param {'today'|'all'} period */
  getLeaderboard: (period, limit = 10, options) =>
    request(`/leaderboard?${new URLSearchParams({ period, limit: String(limit) })}`, options),

  saveGame: (game) => request('/games', { method: 'POST', body: JSON.stringify(game) }),
  startAttempt: (attempt) => request('/attempts', { method: 'POST', body: JSON.stringify(attempt) }),
  loginAdmin: (authorization) => request('/admin/session', { method: 'POST', headers: { Authorization: authorization } }),
  logoutAdmin: (csrfToken) => request('/admin/session', {
    method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken },
  }),
  getAdminPlayers: (options) => request('/admin/players', options),
  allowReplay: (id, csrfToken) => request(`/admin/players/${id}/replay`, {
    method: 'POST', headers: { 'X-CSRF-Token': csrfToken },
  }),
  deleteAdminPlayer: (id, csrfToken) => request(`/admin/players/${id}`, {
    method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken },
  }),
}
