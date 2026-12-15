/**
 * Cámara + reconocimiento de manos con MediaPipe (se carga solo al activar la cámara).
 * Los archivos WASM vienen del paquete npm y Vite los sirve junto a la app, así que
 * siempre coinciden con la versión instalada.
 */
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

const MODEL_URL =
  import.meta.env.VITE_HAND_MODEL_URL ||
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

class CameraCancelledError extends Error {
  constructor() {
    super('Activación de la cámara cancelada')
    this.name = 'CameraCancelledError'
  }
}

export class HandTracker {
  constructor(video, canvas) {
    this.video = video
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.stream = null
    this.landmarker = null
    this.mp = null
    this.drawer = null
    this.lastVideoTime = -1
    this.stopped = false
  }

  /** Pide permiso, enciende la cámara y carga el modelo. `onStatus` recibe mensajes de progreso. */
  async start(onStatus = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        'Este navegador no permite acceder a la cámara. Abre el juego desde localhost o HTTPS y usa un navegador actualizado.',
      )
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    })
    this.checkCancelled()
    this.video.srcObject = this.stream
    await this.video.play()

    onStatus('Cargando reconocimiento de manos…')
    const mp = await import('@mediapipe/tasks-vision')
    this.checkCancelled()
    const fileset = { wasmLoaderPath, wasmBinaryPath }
    const create = (delegate) =>
      mp.HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 1,
      })
    let landmarker
    try {
      landmarker = await create('GPU')
    } catch {
      landmarker = await create('CPU')
    }
    if (this.stopped) {
      landmarker.close()
      throw new CameraCancelledError()
    }
    this.landmarker = landmarker
    this.mp = mp
    this.drawer = new mp.DrawingUtils(this.ctx)
  }

  checkCancelled() {
    if (this.stopped) throw new CameraCancelledError()
  }

  /**
   * Analiza el fotograma actual del video.
   * @returns {Array|null|undefined} puntos de la mano, `null` si no hay mano,
   *   o `undefined` si no hay un fotograma nuevo que analizar.
   */
  detect() {
    const { video, landmarker } = this
    if (!landmarker || video.readyState < 2 || video.currentTime === this.lastVideoTime) return undefined
    this.lastVideoTime = video.currentTime
    let result
    try {
      result = landmarker.detectForVideo(video, performance.now())
    } catch {
      return undefined
    }
    this.draw(result)
    return result.landmarks?.[0] ?? null
  }

  draw(result) {
    const { video, canvas, ctx, drawer, mp } = this
    const w = video.videoWidth
    const h = video.videoHeight
    if (!w || !h || !ctx) return
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    ctx.clearRect(0, 0, w, h)
    for (const landmarks of result.landmarks ?? []) {
      drawer.drawConnectors(landmarks, mp.HandLandmarker.HAND_CONNECTIONS, { color: '#7CFFB2', lineWidth: 3 })
      drawer.drawLandmarks(landmarks, { color: '#FFD45C', lineWidth: 1, radius: 3 })
    }
  }

  stop() {
    this.stopped = true
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.video.srcObject = null
    this.landmarker?.close()
    this.landmarker = null
    this.ctx?.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }
}

/** Traduce los errores de la cámara a mensajes para el jugador. */
export function cameraErrorMessage(error) {
  if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
    return 'No se concedió el permiso de cámara. Autoriza el acceso desde el candado del navegador y vuelve a intentarlo. Puedes jugar con el mouse.'
  }
  if (error?.name === 'NotFoundError' || error?.name === 'DevicesNotFoundError') {
    return 'No se encontró una cámara conectada. Puedes jugar con el mouse.'
  }
  if (error?.name === 'NotReadableError') {
    return 'La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentarlo. Puedes jugar con el mouse.'
  }
  return `No fue posible activar la cámara: ${error?.message || 'error desconocido'}. Puedes jugar con el mouse.`
}
