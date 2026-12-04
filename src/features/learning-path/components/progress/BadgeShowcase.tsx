import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { BadgeMedal } from '@/features/community/components/BadgeMedal'
import { badgeLook, FAMILY_TITLES, TIER_NAMES, type BadgeTier } from '@/features/community/lib/badgeTiers'
import { celebrateTier } from '@/lib/sakuga/sakugaEffects'
import type { Badge } from '~types/learningPath'
import './badge-showcase.css'

/** Stage colour behind the centre badge, one per tier; a new colour grows out from behind the badge on every change. */
const STAGE: Record<BadgeTier, string> = { 1: '#f4b48c', 2: '#c3cde2', 3: '#f5d46f', 4: '#94d9cd', 5: '#bba6f3' }

/** Arc slots by distance from the centre: offset (px at full width), drop, scale, lean and turn toward the centre. */
const SLOTS = [
  { dx: 0, dy: 0, s: 1, rz: 0, ry: 0 },
  { dx: 190, dy: 22, s: 0.72, rz: 5, ry: 18 },
  { dx: 345, dy: 50, s: 0.58, rz: 9, ry: 28 },
  { dx: 480, dy: 86, s: 0.48, rz: 13, ry: 36 },
]
const AUTOPLAY_MS = 3200
const DRAG_START_PX = 6

const Medal = memo(BadgeMedal)

function slotAt(distance: number) {
  const a = Math.min(distance, 3)
  const i = Math.min(Math.floor(a), 2)
  const f = a - i
  const from = SLOTS[i]
  const to = SLOTS[i + 1]
  const mix = (key: keyof typeof from) => from[key] + (to[key] - from[key]) * f
  return { dx: mix('dx'), dy: mix('dy'), s: mix('s'), rz: mix('rz'), ry: mix('ry') }
}

/** Fast start, long soft glide: about half the distance in the first fifth of the time. */
const glide = (t: number) => 1 - Math.pow(1 - t, 3.4)
const wrap = (j: number, n: number) => ((j % n) + n) % n
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Held badges first by tier, then the newest, so the best one opens in the middle. */
function showcaseOrder(badges: Badge[]): Badge[] {
  return badges
    .filter((badge) => badge.awarded)
    .sort((a, b) => badgeLook(b.code).tier - badgeLook(a.code).tier || (b.awardedAt ?? '').localeCompare(a.awardedAt ?? ''))
}

function RisingTitle({ text, back }: { text: string; back: boolean }) {
  let index = 0
  return (
    <span className={`bsc__title-text${back ? ' is-back' : ''}`}>
      {text.split(' ').map((word, w) => (
        <Fragment key={w}>
          {w > 0 ? ' ' : null}
          <span className="bsc__word">
            {[...word].map((letter) => {
              const style = { '--i': index++ } as CSSProperties
              return <span key={index} className="bsc__letter" style={style}>{letter}</span>
            })}
          </span>
        </Fragment>
      ))}
    </span>
  )
}

/**
 * The held badges on an arc: drag or flick it, press the arrows (or ← →), or tap a side badge to bring it to the middle.
 * The middle badge flips to show its details. Only transforms and opacity move, and at most seven badges are drawn.
 */
export function BadgeShowcase({ badges }: { badges: Badge[] }) {
  const items = useMemo(() => showcaseOrder(badges), [badges])
  const n = items.length
  const [reduced] = useState(prefersReducedMotion)
  const [pos, setPos] = useState(0)
  const [target, setTarget] = useState(0)
  const [back, setBack] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const auto = !reduced
  const [inView, setInView] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [touched, setTouched] = useState(0)
  const [width, setWidth] = useState(1000)
  const firstLook = items[0] ? badgeLook(items[0].code) : null
  const [stage, setStage] = useState(firstLook ? STAGE[firstLook.tier] : STAGE[1])
  const [reveal, setReveal] = useState<{ colour: string; key: number } | null>(null)

  const rootRef = useRef<HTMLElement>(null)
  const posRef = useRef(0)
  const tweenRef = useRef(0)
  const revealRef = useRef<string | null>(null)
  const suppressClick = useRef(false)
  const drag = useRef<{ x: number; pos0: number; active: boolean; lastX: number; lastT: number; v: number } | null>(null)

  const unit = clamp(width / 1000, 0.58, 1)
  const medalSize = width < 560 ? 140 : 180

  const setPosNow = useCallback((value: number) => {
    posRef.current = value
    setPos(value)
  }, [])

  const growColour = useCallback((colour: string) => {
    if (reduced) {
      setStage(colour)
      return
    }
    // A change during a running reveal finishes the old one at once.
    if (revealRef.current) setStage(revealRef.current)
    revealRef.current = colour
    setReveal({ colour, key: performance.now() })
  }, [reduced])

  const goTo = useCallback((to: number) => {
    if (n === 0) return
    const from = posRef.current
    cancelAnimationFrame(tweenRef.current)
    setTarget(to)
    setBack(to < Math.round(from))
    setFlipped(false)
    setTouched((t) => t + 1)
    if (wrap(to, n) !== wrap(Math.round(from), n)) growColour(STAGE[badgeLook(items[wrap(to, n)].code).tier])
    if (reduced || Math.abs(to - from) < 0.001) {
      setPosNow(to)
      return
    }
    const duration = 650 + 160 * Math.max(0, Math.abs(to - from) - 1)
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setPosNow(from + (to - from) * glide(t))
      if (t < 1) tweenRef.current = requestAnimationFrame(step)
    }
    tweenRef.current = requestAnimationFrame(step)
  }, [growColour, items, n, reduced, setPosNow])

  useEffect(() => () => cancelAnimationFrame(tweenRef.current), [])

  // Autoplay only while the learner is not touching it, the stage is mostly on screen and the tab is visible.
  useEffect(() => {
    if (!auto || !inView || flipped || dragging || n < 2) return
    const id = window.setTimeout(() => {
      if (!document.hidden) goTo(target + 1)
    }, AUTOPLAY_MS)
    return () => window.clearTimeout(id)
  }, [auto, inView, flipped, dragging, n, target, touched, goTo])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const observers: { disconnect: () => void }[] = []
    if (typeof IntersectionObserver !== 'undefined') {
      const io = new IntersectionObserver(([entry]) => setInView(entry.intersectionRatio >= 0.6), { threshold: [0, 0.6] })
      io.observe(root)
      observers.push(io)
    }
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
      ro.observe(root)
      observers.push(ro)
    }
    return () => observers.forEach((observer) => observer.disconnect())
  }, [])

  if (n === 0) return null

  const selected = items[wrap(target, n)]
  const look = badgeLook(selected.code)
  const slotPx = SLOTS[1].dx * unit
  const limit = Math.min(3.2, n / 2)

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || n < 2) return
    suppressClick.current = false
    drag.current = { x: event.clientX, pos0: posRef.current, active: false, lastX: event.clientX, lastT: performance.now(), v: 0 }
  }
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = event.clientX - d.x
    if (!d.active) {
      if (Math.abs(dx) <= DRAG_START_PX) return
      d.active = true
      cancelAnimationFrame(tweenRef.current)
      event.currentTarget.setPointerCapture?.(event.pointerId)
      setDragging(true)
    }
    const now = performance.now()
    const sample = -(event.clientX - d.lastX) / slotPx / Math.max(1, now - d.lastT)
    d.v += (sample - d.v) * 0.4
    d.lastX = event.clientX
    d.lastT = now
    setPosNow(d.pos0 - dx / slotPx)
  }
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (d.active) {
      suppressClick.current = true
      setDragging(false)
      goTo(Math.round(posRef.current + clamp(d.v * 220, -2, 2)))
      return
    }
    const side = (event.target as Element).closest<HTMLElement>('[data-j]')
    const j = side ? Number(side.dataset.j) : target
    if (j !== target) goTo(j)
  }
  const onPointerCancel = () => {
    const d = drag.current
    drag.current = null
    setDragging(false)
    if (d?.active && Math.abs(posRef.current - Math.round(posRef.current)) > 0.02) goTo(Math.round(posRef.current))
  }

  const flip = (anchor: Element | null) => {
    if (suppressClick.current) {
      suppressClick.current = false
      return
    }
    setTouched((t) => t + 1)
    if (!flipped) celebrateTier(anchor, look.tier)
    setFlipped(!flipped)
  }

  const slots: number[] = []
  for (let j = Math.floor(pos) - 4; j <= Math.floor(pos) + 4; j++) {
    const k = j - pos
    if (k > -limit && k <= limit) slots.push(j)
  }

  const rootStyle = { '--bsc-stage': stage, '--bsc-medal': `${medalSize}px` } as CSSProperties
  const shown = String(wrap(target, n) + 1).padStart(2, '0')

  return (
    <section
      ref={rootRef}
      className={`bsc${dragging ? ' is-dragging' : ''}`}
      style={rootStyle}
      aria-roledescription="carousel"
      aria-label="Huy hiệu đã nhận"
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') { event.preventDefault(); goTo(target + 1) }
        if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(target - 1) }
      }}
    >
      {reveal ? (
        <div
          key={reveal.key}
          className="bsc__reveal"
          style={{ '--bsc-next': reveal.colour } as CSSProperties}
          onAnimationEnd={() => {
            setStage(reveal.colour)
            revealRef.current = null
            setReveal(null)
          }}
          aria-hidden="true"
        />
      ) : null}
      <div className="bsc__rings" aria-hidden="true" />
      <p className="bsc__count" aria-hidden="true"><span key={shown}>{shown}</span></p>

      <div
        className="bsc__arc"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {slots.map((j) => {
          const badge = items[wrap(j, n)]
          const k = j - pos
          const distance = Math.abs(k)
          const sign = Math.sign(k)
          const s = slotAt(distance)
          const opacity = limit >= 3 ? clamp((3.3 - distance) / 0.6, 0, 1) : 1
          const centre = j === target
          const style = {
            transform: `translate(-50%, -50%) translate3d(${sign * s.dx * unit}px, ${s.dy * unit}px, ${-distance * 60}px) rotate(${sign * s.rz}deg) rotateY(${-sign * s.ry}deg) scale(${s.s})`,
            opacity,
            zIndex: 20 - Math.round(distance * 4),
            '--bsc-bob': `${(wrap(j, 7) * 0.37).toFixed(2)}s`,
          } as CSSProperties
          return (
            <div key={j} className={`bsc__item${centre ? ' is-centre' : ''}`} style={style} data-j={j} aria-hidden={centre ? undefined : true}>
              <div className="bsc__float">
                {centre ? (
                  <button
                    type="button"
                    className={`bsc__card${flipped ? ' is-flipped' : ''}`}
                    aria-pressed={flipped}
                    aria-label={flipped ? `Lật lại mặt trước huy hiệu ${badge.name}` : `Lật huy hiệu ${badge.name} để xem chi tiết`}
                    onClick={(event) => flip(event.currentTarget.querySelector('.bdg-medal'))}
                  >
                    <span className="bsc__face"><Medal code={badge.code} size={medalSize} /></span>
                    <span className={`bsc__back is-tier-${look.tier}`}>
                      <span className="bsc__back-tier">{TIER_NAMES[look.tier]}</span>
                      <span className="bsc__back-name">{badge.name}</span>
                      <span className="bsc__back-desc">{badge.description}</span>
                      {badge.awardedAt ? <span className="bsc__back-date">Nhận ngày {new Date(badge.awardedAt).toLocaleDateString('vi-VN')}</span> : null}
                    </span>
                  </button>
                ) : (
                  <span className="bsc__face"><Medal code={badge.code} size={medalSize} /></span>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="bsc__caption">
        <span className={`bsc__chip is-tier-${look.tier}`}>{TIER_NAMES[look.tier]} · {FAMILY_TITLES[look.family]}</span>
        <p className="bsc__title" aria-live="polite">
          <RisingTitle key={`${target}`} text={selected.name} back={back} />
        </p>
        <div className="bsc__nav">
          {n > 1 ? (
            <button type="button" className="bsc__arrow" aria-label="Huy hiệu trước" onClick={() => goTo(target - 1)}><ArrowLeft aria-hidden="true" /></button>
          ) : null}
          <span className="bsc__hint">{n > 1 ? `${shown}/${String(n).padStart(2, '0')} · kéo hoặc chạm huy hiệu giữa để lật` : 'Chạm huy hiệu để lật xem chi tiết'}</span>
          {n > 1 ? (
            <button type="button" className="bsc__arrow" aria-label="Huy hiệu tiếp theo" onClick={() => goTo(target + 1)}><ArrowRight aria-hidden="true" /></button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
