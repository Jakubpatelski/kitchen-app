import { useEffect, useState } from 'react'
import { api, errorMessage, type Profile, type Section } from '../lib/data'
import { ask } from './ConfirmDialog'
import { colorsAt, objectAt } from '../lib/posters'
import { Poster, Tile } from './Poster'
import { ErrorBanner, Icon, useAction, useLive } from './ui'

export default function Guides({ me }: { me: Profile }) {
  const { data, error, setError, reload } = useLive(() => api.listSections(), [])
  const run = useAction(reload, setError)
  const [adding, setAdding] = useState(false)
  const [viewer, setViewer] = useState<string | null>(null)
  const sections = data ?? []

  useEffect(() => {
    if (!viewer) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setViewer(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewer])

  const remove = async (s: Section) => {
    const ok = await ask({
      title: `Delete “${s.title}”?`,
      text: 'The steps and photos disappear from the guide for everyone. This can’t be undone.',
      confirmLabel: 'Delete',
      danger: true,
    })
    if (ok) run(api.deleteSection(s.id))
  }

  return (
    <>
      <Poster object="sponge" colors={colorsAt(3)} word="spotless">
        <div>
          <h2>How clean looks</h2>
          <p>What to do in your week, with photos of how it should look.</p>
        </div>
        {!adding && (
          <div className="acts">
            <button className="big" onClick={() => setAdding(true)}>
              Add section
            </button>
          </div>
        )}
      </Poster>

      <div className="body">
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
          <section>
            <div className="hd">
              <h2>No sections yet</h2>
            </div>
            <p>Add one for the stove, fridge, floor or sink, with a photo of how it should look.</p>
          </section>
        )}

        <div className="secs">
          {sections.map((s, n) => (
            <article key={s.id} className="sec">
              {s.image_urls.length === 0 && (
                <ul className="wall solo" aria-hidden="true">
                  <Tile object={objectAt(n + 6)} colors={colorsAt(n + 6)} word="" label="" />
                </ul>
              )}
              {s.image_urls.length > 0 && (
                <div className={`photos n${Math.min(s.image_urls.length, 3)}`}>
                  {s.image_urls.slice(0, 3).map((u, i) => (
                    <button key={u} onClick={() => setViewer(u)} aria-label={`Open photo ${i + 1} of ${s.title}`}>
                      <img src={u} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
              <div className="hd">
                <h2>{s.title}</h2>
                {(s.created_by === me.id || me.is_admin) && (
                  <button className="act bad calm" onClick={() => remove(s)} aria-label={`Delete ${s.title}`}>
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
                      <li key={i}>
                        <span>{l.replace(/^[-•*]\s*/, '')}</span>
                      </li>
                    ))}
                </ul>
              )}
              {s.image_urls.length > 3 && (
                <div className="acts">
                  {s.image_urls.slice(3).map((u, i) => (
                    <button key={u} className="link" onClick={() => setViewer(u)}>
                      Photo {i + 4}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>

        {viewer && (
          <button className="viewer" onClick={() => setViewer(null)} aria-label="Close photo" autoFocus>
            <img src={viewer} alt="" />
          </button>
        )}
      </div>
    </>
  )
}

function AddSection({ onDone, onError }: { onDone(): void; onError(msg: string): void }) {
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [saving, setSaving] = useState(false)

  return (
    <section>
      <div className="hd">
        <h2>New section</h2>
      </div>
      <form
        className="fm"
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
        <div className="acts">
          <button type="button" className="act quiet" onClick={onDone} disabled={saving}>
            Cancel
          </button>
          <button className="act pri" disabled={saving}>
            {saving ? 'Saving…' : 'Save section'}
          </button>
        </div>
      </form>
    </section>
  )
}
