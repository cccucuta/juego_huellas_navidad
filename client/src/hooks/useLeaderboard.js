import { useEffect, useState } from 'react'
import { api } from '../lib/api.js'

const POLL_MS = 30_000

/**
 * Tabla de campeones del periodo (`today` | `all`). Se vuelve a pedir cuando cambia
 * `refreshKey` y cada 30 s (si la pestaña está visible), por si otros dispositivos guardan partidas.
 */
export function useLeaderboard(period, refreshKey) {
  const [pollTick, setPollTick] = useState(0)
  const [state, setState] = useState({ key: null, data: null, error: null })
  const requestKey = `${period}:${refreshKey}:${pollTick}`

  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') setPollTick((tick) => tick + 1)
    }, POLL_MS)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    api
      .getLeaderboard(period, 10, { signal: controller.signal })
      .then((data) => setState({ key: requestKey, data, error: null }))
      .catch((error) => {
        if (controller.signal.aborted) return
        setState((prev) => ({ key: requestKey, data: prev.data, error: error.message }))
      })
    return () => controller.abort()
  }, [period, requestKey])

  const current = state.data?.period === period ? state.data : null
  return {
    entries: current?.entries ?? [],
    stats: state.data?.stats ?? null,
    loading: state.key !== requestKey,
    error: state.error,
  }
}
