import type { BadgeTier } from '@/features/community/lib/badgeTiers'
import './streak-flame.css'

/**
 * The streak flame, dressed by the longest streak badge the learner holds: the flame stays earned even after a
 * streak breaks. It burns hotter in colour as the tier rises (orange, blue, gold, teal, violet) and gains sparks from
 * gold up and turning rays for a legend. Flat fills with an ink outline, like the badge medals.
 */
const COLOURS: Record<0 | BadgeTier, { outer: string; inner: string }> = {
  0: { outer: '#ff8a3d', inner: '#ffd166' },
  1: { outer: '#f97316', inner: '#fde68a' },
  2: { outer: '#3b82f6', inner: '#bfdbfe' },
  3: { outer: '#f5b700', inner: '#fff7c2' },
  4: { outer: '#14b8a6', inner: '#ccfbf1' },
  5: { outer: '#7c3aed', inner: '#f5d0fe' },
}

const RAYS = Array.from({ length: 10 }, (_, index) => {
  const angle = (index / 10) * Math.PI * 2
  const point = (offset: number, radius: number) => `${(24 + Math.cos(angle + offset) * radius).toFixed(1)},${(26 + Math.sin(angle + offset) * radius).toFixed(1)}`
  return `24,26 ${point(-0.12, 26)} ${point(0.12, 26)}`
})

export function StreakFlame({ tier, lit }: { tier: 0 | BadgeTier; lit: boolean }) {
  const colour = COLOURS[tier]
  return (
    <svg className={`lp-flame is-flame-${tier}${lit ? ' is-lit' : ''}`} width={48} height={52} viewBox="0 0 48 52" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      {tier === 5 ? <g className="lp-flame__rays" fill="#efe7ff">{RAYS.map((points) => <polygon key={points} points={points} />)}</g> : null}
      <g className="lp-flame__body">
        <path
          d="M24 48c-9.4 0-15.6-6.3-15.6-14.8 0-8.7 7.3-13.4 8.5-22.1 5.6 3.5 8 8.5 8.2 13.2 2.1-1.9 3.5-4.9 3.8-8 5.9 4.5 10.6 10.6 10.6 17.2C39.5 41.6 33.4 48 24 48z"
          fill={colour.outer}
          stroke="#1b2559"
          strokeWidth={2.2}
        />
        <path d="M24 48c-4.2 0-7-2.8-7-6.8 0-4.2 3.8-6.6 5.2-10.8 4 2.8 8.9 5.9 8.9 10.8 0 4-2.8 6.8-7.1 6.8z" fill={colour.inner} />
      </g>
      {tier >= 3 ? (
        <g className="lp-flame__sparks" fill="#ffffff" stroke="#1b2559" strokeWidth={1.2}>
          <polygon points="40,8 41.4,11.6 45,13 41.4,14.4 40,18 38.6,14.4 35,13 38.6,11.6" />
          <polygon points="7,16 8,18.5 10.5,19.5 8,20.5 7,23 6,20.5 3.5,19.5 6,18.5" />
        </g>
      ) : null}
    </svg>
  )
}
