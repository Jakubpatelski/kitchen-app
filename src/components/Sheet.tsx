import { useEffect, useRef, type ReactNode } from 'react'

/** A popup in the same style as ConfirmDialog, for when there is something to choose. */
export function Sheet({ title, onClose, children }: { title: string; onClose(): void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="dialog sheet"
      aria-label={title}
      onCancel={(e) => {
        // Closing the photo picker sends "cancel" too
        if (e.target !== dialog.current) return
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div className="dialog-body">
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
