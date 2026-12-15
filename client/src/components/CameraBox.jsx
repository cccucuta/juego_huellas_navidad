/** Vista previa de la cámara con los puntos de la mano dibujados encima. */
export function CameraBox({ videoRef, canvasRef, active }) {
  return (
    <aside className="camera-box" hidden={!active} aria-label="Vista previa de la cámara">
      <video ref={videoRef} autoPlay playsInline muted />
      <canvas ref={canvasRef} />
      <div className="camera-label">Vista de la cámara y puntos de la mano</div>
    </aside>
  )
}
