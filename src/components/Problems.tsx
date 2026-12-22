import { format, parseISO } from 'date-fns'
import { useEffect, useState } from 'react'
import { errorMessage, type Profile } from '../lib/data'
import { deleteProblem, listProblems, onProblemsChange, photoUrl, reportProblem, setFixed, type Problem } from '../lib/problems'
import { ask } from './ConfirmDialog'
import './Problems.css'
import { ErrorBanner, Icon, useAction, useLive } from './ui'

const day = (iso: string) => format(parseISO(iso), 'd MMM')

/** What is broken in the kitchen. Hidden when the database doesn't have the table yet. */
export default function Problems({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(listProblems, [])
  const run = useAction(reload, setError)
  const [adding, setAdding] = useState(false)
  const [viewer, setViewer] = useState<string | null>(null)

  const ready = !!data
  useEffect(() => (ready ? onProblemsChange(reload) : undefined), [ready, reload])

  useEffect(() => {
    if (!viewer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewer(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewer])

  if (!data) return error ? <ErrorBanner error={error} onClose={() => setError(null)} /> : null
  const { open, fixed } = data

  const remove = async (p: Problem) => {
    const ok = await ask({
      title: `Delete “${p.title}”?`,
      text: 'The report disappears for everyone. This can’t be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (ok) run(deleteProblem(p.id))
  }

  const row = (p: Problem) => (
    <li key={p.id}>
      {p.photo && (
        <button className="problem-photo" onClick={() => setViewer(photoUrl(p.photo!))} aria-label={`Open the photo of ${p.title}`}>
          <img src={photoUrl(p.photo)} alt="" loading="lazy" />
        </button>
      )}
      <div className="who">
        <b>{p.title}</b>
        {p.note && <p>{p.note}</p>}
        <span>
          {p.fixed && p.fixed_at ? `Fixed by ${p.fixed_name ?? 'a flatmate'}, ${day(p.fixed_at)}` : `Reported by ${p.name}, ${day(p.created_at)}`}
        </span>
      </div>
      <div className="acts">
        {(p.user_id === me.id || me.is_admin) && (
          <button className="act bad calm" onClick={() => remove(p)} aria-label={`Delete ${p.title}`}>
            Delete
          </button>
        )}
        <button className={`act ${p.fixed ? 'quiet' : 'pri'}`} onClick={() => run(setFixed(p.id, !p.fixed))} aria-label={`${p.fixed ? 'Still broken' : 'Mark as fixed'}: ${p.title}`}>
          {p.fixed ? 'Still broken' : 'Mark as fixed'}
        </button>
      </div>
    </li>
  )

  return (
    <section className="problems">
      <div className="hd">
        <h2>{open.length === 0 ? 'Nothing is broken' : `${open.length} ${open.length === 1 ? 'thing is' : 'things are'} broken`}</h2>
        {!adding && (
          <button className="act quiet" onClick={() => setAdding(true)} aria-label="Report something broken">
            Report
          </button>
        )}
      </div>
      <ErrorBanner error={error} onClose={() => setError(null)} />

      {adding && (
        <Report
          onDone={() => {
            setAdding(false)
            reload()
          }}
          onError={setError}
        />
      )}

      {open.length > 0 && <ul className="rows">{open.map(row)}</ul>}

      {fixed.length > 0 && (
        <details>
          <summary>Fixed lately</summary>
          <ul className="rows">{fixed.map(row)}</ul>
        </details>
      )}

      {viewer && (
        <button className="viewer" onClick={() => setViewer(null)} aria-label="Close photo" autoFocus>
          <img src={viewer} alt="" />
        </button>
      )}
    </section>
  )
}

function Report({ onDone, onError }: { onDone(): void; onError(msg: string | null): void }) {
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)

  return (
    <form
      className="fm"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!title.trim()) return
        setSaving(true)
        onError(null)
        try {
          await reportProblem(title.trim(), note.trim(), file)
          onDone()
        } catch (err) {
          onError(errorMessage(err))
          setSaving(false)
        }
      }}
    >
      <div className="field">
        <label htmlFor="btitle">What’s broken?</label>
        <input id="btitle" placeholder="e.g. Left stove plate" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={80} autoFocus />
      </div>
      <div className="field">
        <label htmlFor="bnote">Details (optional)</label>
        <textarea id="bnote" rows={2} placeholder="It doesn’t get warm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
      </div>
      <label className="file-drop">
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <Icon.Camera />
        <span>{file ? 'Photo added' : 'Add a photo (optional)'}</span>
      </label>
      <div className="acts">
        <button type="button" className="act quiet" onClick={onDone} disabled={saving}>
          Cancel
        </button>
        <button className="act pri" disabled={saving}>
          {saving ? 'Sending…' : 'Report'}
        </button>
      </div>
    </form>
  )
}
