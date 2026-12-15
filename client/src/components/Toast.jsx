/** Mensaje navideño que aparece al atrapar una huella. */
export function Toast({ toast }) {
  const message = toast.message
  return (
    <div className={toast.visible ? 'toast show' : 'toast'} aria-hidden={!toast.visible}>
      {message && (
        <>
          <span className="e">{message.emoji}</span>
          <div>
            <b>{message.title}</b>
            <br />
            {message.body}
          </div>
        </>
      )}
    </div>
  )
}
