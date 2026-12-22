import { createContext, useContext, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { KITCHEN_NAME } from '../config'
import { loadObject, print, type PrintOptions } from '../lib/halftone'
import type { Colors, ObjectName } from '../lib/posters'

/** The menu, so every poster can show it on its own colour. */
export const MenuContext = createContext<ReactNode>(null)

export function TopBar({ title = KITCHEN_NAME, note }: { title?: string; note?: ReactNode }) {
  return (
    <header className="topbar">
      <span className="fat">{title}</span>
      {useContext(MenuContext)}
      <p>{note}</p>
    </header>
  )
}

const bg = (colors: Colors) => ({ '--bg': colors[0] }) as CSSProperties

function Halftone({ object, ink, animate = false, ...o }: { object: ObjectName; ink: string; animate?: boolean } & PrintOptions) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { step, pad, single, band, bandAt, side } = o

  useEffect(() => {
    const canvas = ref.current!
    let frame = 0
    let timer = 0
    let stopped = false
    let finished = false
    let observer: ResizeObserver | undefined
    loadObject(object).then(
      (pic) => {
        if (stopped) return
        // Bigger dots on big screens, where the text is bigger too
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
        const draw = (grow = 1) => print(canvas, pic, ink, { step: step * rem, pad, single, band, bandAt, side }, grow)
        observer = new ResizeObserver(() => finished && draw())
        observer.observe(canvas)
        if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          finished = true
          draw()
          return
        }
        // Browsers can pause animations, so the finished picture never depends on one
        timer = window.setTimeout(() => {
          if (finished) return
          cancelAnimationFrame(frame)
          finished = true
          draw()
        }, 800)
        const start = performance.now()
        const tick = (now: number) => {
          const t = Math.min(1, Math.max(0, now - start) / 520)
          draw(1 - (1 - t) ** 3)
          if (t < 1) frame = requestAnimationFrame(tick)
          else finished = true
        }
        frame = requestAnimationFrame(tick)
      },
      () => {}, // The word and buttons still work without the picture
    )
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      clearTimeout(timer)
      observer?.disconnect()
    }
  }, [object, ink, animate, step, pad, single, band, bandAt, side])

  return <canvas ref={ref} aria-hidden="true" />
}

/** One word, as big as the space allows. */
function BigWord({ children }: { children: string }) {
  const box = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const el = box.current!
    const word = el.firstElementChild as HTMLElement
    const fit = () => {
      word.style.fontSize = '100px'
      const scale = Math.min((el.clientWidth * 0.97) / word.offsetWidth, (el.clientHeight * 0.74) / 100)
      word.style.fontSize = `${100 * scale}px`
    }
    fit()
    let on = true
    document.fonts.load('40px "Bagel Fat One"', children).then(() => on && fit(), () => {})
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => {
      on = false
      observer.disconnect()
    }
  }, [children])
  return (
    <h1 ref={box} className="fat">
      <span>{children}</span>
    </h1>
  )
}

/** The phone's status bar gets the page's colour. */
function useStatusBar(colors: Colors) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colors[0])
  }, [colors])
}

/** A slim coloured header, for pages where the content is the picture. */
export function Banner({ colors, title, children }: { colors: Colors; title: string; children?: ReactNode }) {
  useStatusBar(colors)
  return (
    <div className="slim" style={bg(colors)}>
      <TopBar />
      <div className="info">
        <h1 className="fat">{title}</h1>
        {children}
      </div>
    </div>
  )
}

interface PosterProps {
  object: ObjectName
  colors: Colors
  word: string
  title?: string
  note?: ReactNode
  className?: string
  /** A low poster, with finer dots. */
  small?: boolean
  /** One object at the right edge and no big word, the text goes next to it. The number is where the text starts, 0 to 1 from the top. */
  side?: number
  /** Swipe left (1) or right (-1). */
  onSwipe?(direction: 1 | -1): void
  children?: ReactNode
}

export function Poster({ object, colors, word, title, note, className = '', small = false, side = 0, onSwipe, children }: PosterProps) {
  const from = useRef<number | null>(null)

  useStatusBar(colors)

  return (
    <div className={`poster ${small ? 'small' : ''} ${className}`} style={bg(colors)}>
      <TopBar title={title} note={note} />
      <div
        className="stage"
        onPointerDown={(e) => (from.current = e.clientX)}
        onPointerUp={(e) => {
          const moved = from.current === null ? 0 : e.clientX - from.current
          from.current = null
          if (Math.abs(moved) > 45) onSwipe?.(moved < 0 ? 1 : -1)
        }}
      >
        <Halftone object={object} ink={colors[1]} step={small ? 4.5 : window.innerWidth < 760 ? 6.5 : 9} pad={side ? 0 : 0.01} band={side ? 0 : 0.34} side={side} single={side > 0} animate />
        {!side && <BigWord>{word}</BigWord>}
      </div>
      {children && <div className="info">{children}</div>}
    </div>
  )
}

/** A small poster for the walls: weeks, rooms and who has paid. */
export function Tile({ object, colors, word, label, badge, onClick }: { object: ObjectName; colors: Colors; word: string; label: string; badge?: string; onClick?(): void }) {
  const content = (
    <>
      <Halftone object={object} ink={colors[1]} step={5} pad={0.13} single band={0.5} bandAt={0.85} />
      <span className="tile-label">{label}</span>
      {badge && <span className="badge fat">{badge}</span>}
      {/* Long names shrink to fit */}
      <span className="tile-word fat" style={{ '--len': Math.max(6, word.length) } as CSSProperties}>
        {word}
      </span>
    </>
  )
  return (
    <li className="tile" style={bg(colors)}>
      {onClick ? <button onClick={onClick}>{content}</button> : <div>{content}</div>}
    </li>
  )
}

/** A room on the Kitchen page: the number, one object and who lives there. */
export function RoomTile({ object, colors, room, name, you }: { object: ObjectName; colors: Colors; room: string; name?: string; you: boolean }) {
  return (
    <li className="room" style={bg(colors)}>
      <div className="room-top">
        <span className="fat">{room}</span>
        {you && <span className="you">You</span>}
      </div>
      <div className="room-pic">
        <Halftone object={object} ink={colors[1]} step={name ? 2.6 : 4} single />
      </div>
      {name ? (
        <b className="fat" style={{ color: colors[1], '--len': Math.max(3, name.length) } as CSSProperties}>
          {name}
        </b>
      ) : (
        <p>Empty</p>
      )}
    </li>
  )
}

/** One week in the strip under the schedule. `now` is this week, `current` is the one on the poster. */
export function Thumb({ object, colors, number, label, now, past, current, onClick }: { object: ObjectName; colors: Colors; number: number; label: string; now: boolean; past: boolean; current: boolean; onClick(): void }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => {
    const li = ref.current
    if (current && li?.parentElement) li.parentElement.scrollLeft = li.offsetLeft - li.clientWidth - 28 // The week before stays in view
  }, [current])
  return (
    <li ref={ref} className={past ? 'past' : ''} style={bg(colors)}>
      <button className="thumb" onClick={onClick} aria-label={label} title={label} aria-current={current || undefined}>
        <span className={`fat ${now ? 'now' : ''}`}>{number}</span>
        <span className="thumb-pic">
          <Halftone object={object} ink={colors[1]} step={2.3} single />
        </span>
      </button>
    </li>
  )
}
