import type { FormEvent, ReactNode } from 'react'
import { KITCHEN_SUBTITLE } from '../config'
import { colorsAt, type ObjectName } from '../lib/posters'
import { Poster } from './Poster'

interface Props {
  word: string
  object: ObjectName
  color: number
  heading: string
  text?: ReactNode
  /** Links on the right, above the form. */
  links?: ReactNode
  error?: string | null
  info?: string | null
  submit: string
  busy: boolean
  onSubmit(): void
  /** The form's fields. */
  children: ReactNode
}

/** Log in, join and new password: one full-screen poster with the form as the bar at the bottom. */
export default function EntryScreen({ word, object, color, heading, text, links, error, info, submit, busy, onSubmit, children }: Props) {
  return (
    <main className="app entry">
      <Poster object={object} colors={colorsAt(color)} word={word} title={KITCHEN_SUBTITLE}>
        <div>
          <h2>{heading}</h2>
          {text && <p>{text}</p>}
        </div>
        {links && <div className="acts">{links}</div>}
      </Poster>
      {error && (
        <div className="banner banner-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {info && (
        <div className="banner banner-success" role="status">
          <span>{info}</span>
        </div>
      )}
      <form
        className="entry-bar"
        onSubmit={(e: FormEvent) => {
          e.preventDefault()
          onSubmit()
        }}
      >
        {children}
        <button className="fat" disabled={busy}>
          {busy ? 'One moment…' : submit}
        </button>
      </form>
    </main>
  )
}
