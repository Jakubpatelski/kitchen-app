import { useState } from 'react'
import { api, errorMessage, type Profile } from '../lib/data'
import { ErrorBanner, Icon, PageHeader, useAction, useLive } from './ui'

export default function Guides({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(() => api.listSections(), [])
  const run = useAction(reload, setError)
  const [adding, setAdding] = useState(false)
  const [viewer, setViewer] = useState<string | null>(null)
  const sections = data ?? []

  return (
    <div className="page">
      <PageHeader title="Cleaning guide" subtitle="What “clean” means here, with photos of how it should look.">
        {!adding && (
          <button className="btn btn-primary btn-md" onClick={() => setAdding(true)}>
            <Icon.Plus />
            Add section
          </button>
        )}
      </PageHeader>

      <ErrorBanner error={error} onClose={() => setError(null)} />

      {adding && (
        <AddSection
          onDone={() => {
            setAdding(false)
            reload()
          }}
          onError={setError}
        />
      )}

      {data && sections.length === 0 && !adding && (
        <section className="card empty-state">
          <Icon.Book />
          <h2>No sections yet</h2>
          <p className="muted">Add one for the stove, fridge, floor, sink… with a photo of how it should look.</p>
        </section>
      )}

      <div className="guide-grid">
        {sections.map((s) => (
          <article key={s.id} className="card guide-card">
            {s.image_urls.length > 0 && (
              <div className={`guide-photos n${Math.min(s.image_urls.length, 3)}`}>
                {s.image_urls.slice(0, 3).map((u) => (
                  <img key={u} src={u} alt={s.title} loading="lazy" onClick={() => setViewer(u)} />
                ))}
              </div>
            )}
            <div className="guide-body">
              <div className="card-title-row">
                <h2>{s.title}</h2>
                {(s.created_by === me.id || me.is_admin) && (
                  <button
                    className="text-link small danger"
                    onClick={() => {
                      if (confirm(`Delete “${s.title}”?`)) run(api.deleteSection(s.id))
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
              {s.notes && (
                <ul className="steps">
                  {s.notes
                    .split('\n')
                    .map((l) => l.trim())
                    .filter(Boolean)
                    .map((l, i) => (
                      <li key={i}>{l.replace(/^[-•*]\s*/, '')}</li>
                    ))}
                </ul>
              )}
              {s.image_urls.length > 3 && (
                <button className="text-link small" onClick={() => setViewer(s.image_urls[3])}>
                  +{s.image_urls.length - 3} more photos
                </button>
              )}
            </div>
          </article>
        ))}
      </div>

      {viewer && (
        <div className="viewer" onClick={() => setViewer(null)}>
          <img src={viewer} alt="" />
        </div>
      )}
    </div>
  )
}

function AddSection({ onDone, onError }: { onDone(): void; onError(msg: string): void }) {
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)

  return (
    <section className="card">
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!title.trim()) return
          setSaving(true)
          try {
            await api.addSection({ title: title.trim(), notes: notes.trim(), files })
            onDone()
          } catch (err) {
            onError(errorMessage(err))
            setSaving(false)
          }
        }}
      >
        <div className="field">
          <label htmlFor="gtitle">Title</label>
          <input
            id="gtitle"
            placeholder="e.g. Stove & oven"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={80}
          />
        </div>
        <div className="field">
          <label htmlFor="gnotes">Steps (one per line)</label>
          <textarea
            id="gnotes"
            rows={4}
            placeholder={'Wipe the hob\nClean the knobs\nEmpty the crumb tray'}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>
        <label className="file-drop">
          <input type="file" accept="image/*" multiple onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
          <Icon.Camera />
          <span>{files.length ? `${files.length} photo${files.length > 1 ? 's' : ''} selected` : 'Add photos'}</span>
        </label>
        <div className="form-actions">
          <button type="button" className="btn btn-outline-grey btn-md" onClick={onDone} disabled={saving}>
            Cancel
          </button>
          <button className="btn btn-primary btn-md" disabled={saving}>
            {saving ? 'Saving…' : 'Save section'}
          </button>
        </div>
      </form>
    </section>
  )
}
