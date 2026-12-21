import { useEffect, useRef, useState } from 'react'

interface Question {
  title: string
  text?: string
  /** Shown in a box, e.g. a message that is about to be sent. */
  preview?: string
  confirmLabel: string
  /** Red button, and Cancel is focused so Enter doesn't delete anything. */
  danger?: boolean
}

interface Pending extends Question {
  resolve(ok: boolean): void
}

let show: ((p: Pending) => void) | null = null

/** Opens the app's own popup. Resolves to true if the person confirms. */
export function ask(question: Question): Promise<boolean> {
  return new Promise((resolve) => {
    if (show) show({ ...question, resolve })
    else resolve(false)
  })
}

/** Rendered once, in App. */
export function ConfirmHost() {
  const [pending, setPending] = useState<Pending | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const ok = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    show = setPending
    return () => {
      show = null
    }
  }, [])

  useEffect(() => {
    if (!pending) return
    dialog.current?.showModal()
    ;(pending.danger ? cancel : ok).current?.focus()
  }, [pending])

  if (!pending) return null

  const answer = (value: boolean) => {
    dialog.current?.close()
    pending.resolve(value)
    setPending(null)
  }

  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        // Escape
        e.preventDefault()
        answer(false)
      }}
      onClick={(e) => {
        // A click on the dark background
        if (e.target === dialog.current) answer(false)
      }}
    >
      <div className="dialog-body">
        <h2 id="dialog-title">{pending.title}</h2>
        {pending.text && <p>{pending.text}</p>}
        {pending.preview && <div className="dialog-preview">{pending.preview}</div>}
        <div className="dialog-actions">
          <button ref={cancel} type="button" className="btn btn-outline-grey" onClick={() => answer(false)}>
            Cancel
          </button>
          <button
            ref={ok}
            type="button"
            className={`btn ${pending.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => answer(true)}
          >
            {pending.confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
