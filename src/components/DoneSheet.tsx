import { useEffect, useMemo, useState } from 'react'
import { errorMessage } from '../lib/data'
import { finishWeek } from '../lib/swaps'
import { Sheet } from './Sheet'
import { ErrorBanner, Icon } from './ui'
import './swaps.css'

/** What "done" means. Change the list here. */
const CHECKLIST = ['Table and counters wiped', 'Stove and sink cleaned', 'Floor swept and mopped', 'Bins emptied', 'Old food out of the fridge']

/** The short list before a week is marked as done. */
export function DoneSheet({ week, title, photos, onClose, onDone }: { week: string; title: string; photos: boolean; onClose(): void; onDone(): void }) {
  const [ticked, setTicked] = useState<string[]>([])
  const [photo, setPhoto] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const missing = CHECKLIST.filter((t) => !ticked.includes(t))

  const preview = useMemo(() => photo && URL.createObjectURL(photo), [photo])
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      await finishWeek(week, photo)
      onDone()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Sheet title={title} onClose={() => !busy && onClose()}>
      <ul className="picks">
        {CHECKLIST.map((task) => (
          <li key={task}>
            <label>
              <input type="checkbox" checked={ticked.includes(task)} onChange={(e) => setTicked(e.target.checked ? [...ticked, task] : ticked.filter((t) => t !== task))} />
              <b>{task}</b>
            </label>
          </li>
        ))}
      </ul>
      {photos && (
        <label className="file-drop">
          {preview ? <img src={preview} alt="" /> : <Icon.Camera />}
          {photo ? 'Change photo' : 'Add a photo (optional)'}
          <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && setPhoto(e.target.files[0])} />
        </label>
      )}
      <p className="hint" aria-live="polite">
        {missing.length === 0
          ? 'Everything is ticked.'
          : ticked.length === 0
            ? 'Nothing is ticked yet.'
            : `Not ticked: ${missing.join(', ').toLowerCase()}.`}
        {missing.length > 0 && ' You can still mark it as done.'}
      </p>
      <ErrorBanner error={error} onClose={() => setError(null)} />
      <div className="dialog-actions">
        <button type="button" className="btn btn-outline-grey" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Mark as done'}
        </button>
      </div>
    </Sheet>
  )
}
