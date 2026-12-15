/** Error con código HTTP que el manejador de errores devuelve tal cual al cliente. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.details = details
  }
}
