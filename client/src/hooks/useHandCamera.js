import { useCallback, useEffect, useRef, useState } from 'react'
import { HandTracker, cameraErrorMessage } from '../game/handTracker.js'

function stopTracker(trackerRef) {
  trackerRef.current?.stop()
  trackerRef.current = null
}

/** Enciende/apaga la cámara y conecta el reconocimiento de manos con el motor. */
export function useHandCamera(engine) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const trackerRef = useRef(null)
  const [state, setState] = useState('off') // off | starting | on

  const turnOn = useCallback(async () => {
    if (trackerRef.current) return
    const tracker = new HandTracker(videoRef.current, canvasRef.current)
    trackerRef.current = tracker
    setState('starting')
    engine.setStatus('Solicitando permiso para usar la cámara…')
    try {
      await tracker.start((message) => engine.setStatus(message))
      engine.setHandTracker(tracker)
      setState('on')
      engine.setStatus('Cámara activa. Pasa el índice sobre las huellas; palma abierta = lluvia mágica.')
    } catch (error) {
      if (trackerRef.current !== tracker) return // se canceló mientras cargaba
      console.error(error)
      stopTracker(trackerRef)
      setState('off')
      engine.setStatus(cameraErrorMessage(error))
    }
  }, [engine])

  const turnOff = useCallback(() => {
    stopTracker(trackerRef)
    engine.setHandTracker(null)
    setState('off')
    engine.setStatus('Cámara apagada. Puedes seguir jugando con el mouse o el dedo.')
  }, [engine])

  const toggle = useCallback(() => {
    engine.sound?.ensure()
    if (state === 'on') turnOff()
    else if (state === 'off') turnOn()
  }, [engine, state, turnOff, turnOn])

  // Libera la cámara al cerrar la página o desmontar el componente.
  useEffect(() => () => stopTracker(trackerRef), [])

  return { videoRef, canvasRef, state, toggle }
}
