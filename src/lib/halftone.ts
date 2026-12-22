// Prints a grey picture of an object as a halftone: a white shape with ink dots that grow with the shadow.
import type { ObjectName } from './posters'

const urls = import.meta.glob<string>('../assets/objects/*.png', { eager: true, query: '?url', import: 'default' })

interface Picture {
  img: HTMLImageElement
  w: number
  h: number
  data: Uint8ClampedArray
}

const cache = new Map<ObjectName, Promise<Picture>>()

export function loadObject(name: ObjectName): Promise<Picture> {
  let p = cache.get(name)
  if (!p) {
    p = (async () => {
      const img = new Image()
      img.src = urls[`../assets/objects/${name}.png`]
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(img, 0, 0)
      return { img, w: img.width, h: img.height, data: ctx.getImageData(0, 0, img.width, img.height).data }
    })()
    p.catch(() => cache.delete(name))
    cache.set(name, p)
  }
  return p
}

export interface PrintOptions {
  /** Distance between dots, in pixels. */
  step: number
  /** Empty edge, as a part of the size. */
  pad?: number
  /** Always one object, instead of repeating it on wide screens. */
  single?: boolean
  /** Extra ink behind the word, and how far down the word is (0 to 1). */
  band?: number
  bandAt?: number
  /** One mirrored object at the top. The number (0 to 1) is how far down the ink gets lighter on the left, so text there stays readable. */
  side?: number
}

const ANGLE = 0.38

/** 0 up to zero, then rises to 1. */
const ramp = (v: number) => Math.min(1, Math.max(0, v / 0.12))

/** `grow` goes from 0 (no ink) to 1 (finished). */
export function print(canvas: HTMLCanvasElement, pic: Picture, ink: string, o: PrintOptions, grow = 1) {
  const cw = canvas.clientWidth
  const ch = canvas.clientHeight
  if (!cw || !ch) return
  const { step, side = 0, pad = 0, single = false, band = 0, bandAt = 0.5 } = o
  const ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = cw * ratio
  canvas.height = ch * ratio
  const ctx = canvas.getContext('2d')!
  ctx.scale(ratio, ratio)
  ctx.imageSmoothingQuality = 'high'

  const inner = 1 - pad * 2
  const n = single ? 1 : Math.max(1, Math.min(3, Math.round((cw / (ch * inner * (pic.w / pic.h))) * 0.92)))
  const scale = Math.min((ch * inner) / pic.h, (cw * inner) / (pic.w * n * 0.94))
  const w = pic.w * scale
  const h = pic.h * scale
  const gap = w * 0.94
  const x0 = (cw - (gap * (n - 1) + w)) / 2
  const y0 = side ? 0 : (ch - h) / 2

  ctx.save()
  if (side) ctx.transform(-1, 0, 0, 1, cw, 0)
  for (let i = 0; i < n; i++) ctx.drawImage(pic.img, x0 + gap * i, y0, w, h)
  ctx.restore()
  ctx.globalCompositeOperation = 'source-in'
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, cw, ch)
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillStyle = ink
  ctx.beginPath()

  const dx = Math.cos(ANGLE) * step
  const dy = Math.sin(ANGLE) * step
  const reach = Math.ceil(Math.hypot(cw, ch) / step / 2) + 1
  for (let i = -reach; i <= reach; i++) {
    for (let j = -reach; j <= reach; j++) {
      const x = cw / 2 + i * dx - j * dy
      const y = ch / 2 + i * dy + j * dx
      if (y < y0 - step || y > y0 + h + step) continue
      let light = -1
      for (let t = n - 1; t >= 0 && light < 0; t--) {
        const u = Math.round(((side ? cw - x : x) - x0 - gap * t) / scale)
        const v = Math.round((y - y0) / scale)
        if (u < 0 || v < 0 || u >= pic.w || v >= pic.h) continue
        const at = (v * pic.w + u) * 4
        if (pic.data[at + 3] > 90) light = pic.data[at] / 255
      }
      if (light < 0) continue
      const behindWord = band * Math.max(0, 1 - Math.abs(y / ch - bandAt) / 0.3)
      let dark = Math.min(1, Math.max(0, (1 - light) * 1.25 - 0.06) + behindWord)
      if (side) dark *= 1 - 0.88 * ramp(0.68 - x / cw) * ramp(y / ch - side)
      const r = step * 0.74 * Math.sqrt(dark) * grow
      if (r > 0.35) {
        ctx.moveTo(x + r, y)
        ctx.arc(x, y, r, 0, Math.PI * 2)
      }
    }
  }
  ctx.fill()
}
