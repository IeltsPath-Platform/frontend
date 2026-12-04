/**
 * Anime-style impact effects for small celebrations (a heart, a cheer, a shared badge), drawn by the Sakuga VFX core
 * (MIT, https://github.com/finktheartist/sakuga-vfx), which lives unchanged in public/vendor/sakuga-vfx/core.js.
 *
 * The core is a plain script that sets window.SakugaFX and draws on one canvas over the page. It is loaded on first
 * use, never in tests, and every call is best effort: if it is missing or fails, the click still works without the
 * effect. The core itself goes quiet when the learner asks for reduced motion.
 */

const CORE_SRC = '/vendor/sakuga-vfx/core.js'

interface Point { x: number; y: number }
interface SakugaFx {
  P: { fill: string; shade: string; line: string; accent: string; ink: string }
  at: (el: Element) => Point
  later: (ms: number, fn: () => void) => void
  puff: (x: number, y: number, o?: Record<string, number>) => void
  ticks: (x: number, y: number, o?: Record<string, number>) => void
  kira: (x: number, y: number, o?: Record<string, number | string>) => void
  shards: (x: number, y: number, o?: Record<string, number>) => void
  lines: (x: number, y: number, o?: Record<string, number>) => void
  ring: (x: number, y: number, o?: Record<string, number>) => void
}

declare global {
  interface Window { SakugaFX?: SakugaFx }
}

export type CelebrationKind = 'HEART' | 'CONGRATS' | 'CHEER' | 'FIRE' | 'SHARE'

let loading: Promise<SakugaFx | null> | null = null

function enabled(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && import.meta.env.MODE !== 'test'
}

/** The core's colours, matched to the app: white clouds with a navy outline, warm orange accents. */
function theme(fx: SakugaFx) {
  fx.P.fill = '#ffffff'
  fx.P.shade = '#c7d2fe'
  fx.P.line = '#1e3a8a'
  fx.P.ink = '#172554'
  fx.P.accent = '#ff8a1f'
}

function load(): Promise<SakugaFx | null> {
  if (!enabled()) return Promise.resolve(null)
  if (window.SakugaFX) return Promise.resolve(window.SakugaFX)
  loading ??= new Promise<SakugaFx | null>((resolve) => {
    const script = document.createElement('script')
    script.src = CORE_SRC
    script.async = true
    script.onload = () => {
      const fx = window.SakugaFX ?? null
      if (fx) theme(fx)
      resolve(fx)
    }
    script.onerror = () => {
      loading = null
      resolve(null)
    }
    document.head.appendChild(script)
  })
  return loading
}

/** Starts loading the core early, so the first click already has its effect. */
export function preloadSakuga(): void {
  void load()
}

const SPARK: Record<CelebrationKind, string> = {
  HEART: '#ff4d6d',
  CONGRATS: '#8b5cf6',
  CHEER: '#facc15',
  FIRE: '#ff7a1a',
  SHARE: '#22c55e',
}

/** Plays the celebration of {@code kind} around {@code el}. */
export function celebrate(el: Element | null, kind: CelebrationKind): void {
  if (!el) return
  void load().then((fx) => {
    if (!fx || !el.isConnected) return
    try {
      const c = fx.at(el)
      const col = SPARK[kind]
      if (kind === 'HEART') {
        fx.ticks(c.x, c.y - 6, { dir: -Math.PI / 2, n: 6, r: 20, len: 11, fan: 0.55, life: 0.45 })
        fx.kira(c.x + 18, c.y - 18, { r: 8, col })
        fx.later(90, () => fx.kira(c.x - 16, c.y - 14, { r: 6, col }))
      } else if (kind === 'CONGRATS') {
        fx.shards(c.x, c.y - 4, { n: 9, speed: 170, size: 4, life: 0.7 })
        fx.kira(c.x + 22, c.y - 16, { r: 9, col })
        fx.later(110, () => fx.kira(c.x - 20, c.y - 20, { r: 7, col: SPARK.HEART }))
      } else if (kind === 'CHEER') {
        fx.lines(c.x - 6, c.y, { n: 6, dir: Math.PI, len: 30, spread: 18, life: 0.3 })
        fx.ticks(c.x + 4, c.y - 4, { dir: -Math.PI / 2, n: 5, r: 18, len: 10, fan: 0.5, life: 0.4 })
      } else if (kind === 'FIRE') {
        fx.puff(c.x, c.y - 10, { size: 7, n: 4, vy: -26, life: 0.6 })
        fx.ticks(c.x, c.y - 6, { dir: -Math.PI / 2, n: 7, r: 18, len: 12, fan: 0.4, life: 0.45 })
        fx.kira(c.x + 16, c.y - 20, { r: 7, col })
      } else {
        fx.ring(c.x, c.y + 10, { rx: 46, ry: 12, life: 0.5 })
        fx.shards(c.x, c.y - 6, { n: 10, speed: 200, size: 5, life: 0.8 })
        fx.kira(c.x + 34, c.y - 18, { r: 10, col })
        fx.later(120, () => fx.kira(c.x - 30, c.y - 22, { r: 8, col: SPARK.CHEER }))
      }
    } catch {
      // An effect is decoration only; a failure must never break the click it decorates.
    }
  })
}

/** The quiet counterpart, for taking a reaction back: one small puff. */
export function settle(el: Element | null): void {
  if (!el) return
  void load().then((fx) => {
    if (!fx || !el.isConnected) return
    try {
      const c = fx.at(el)
      fx.puff(c.x, c.y, { size: 6, n: 3, life: 0.4 })
    } catch {
      // Decoration only.
    }
  })
}
