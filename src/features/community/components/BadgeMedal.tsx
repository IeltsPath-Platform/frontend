import { useId } from 'react'
import { badgeLook, TIER_NAMES, type BadgeTier } from '../lib/badgeTiers'
import { CommunityIcon } from './CommunityIcon'
import './BadgeMedal.css'

/**
 * A badge drawn as a struck metal medal: an ink outline, a coin edge under the rim so it has thickness, a rim lit from
 * the top left and a domed face with a soft highlight. Each tier adds one physical detail, so a higher badge reads as
 * richer at a glance: bronze is a plain disc, silver gets a notched rim and a ribbon, gold a laurel, platinum a
 * hexagon with a gem, and a legend a star frame with turning rays behind it.
 */

const INK = '#1b2559'
const CX = 40
const CY = 40

interface Palette { rim: string; face: string; light: string; ribbon?: [string, string]; laurel?: string; gem?: string }

const PALETTE: Record<BadgeTier, Palette> = {
  1: { rim: '#b8692f', face: '#e39a5c', light: '#f6c38f' },
  2: { rim: '#8e9bb3', face: '#d3dbe8', light: '#f3f6fb', ribbon: ['#4f7cff', '#2f5bd9'] },
  3: { rim: '#d48a00', face: '#ffcf3f', light: '#ffe98f', ribbon: ['#ff5a5f', '#d93a40'], laurel: '#6aa84f' },
  4: { rim: '#2b8f8a', face: '#8fe3d8', light: '#d4f7f2', ribbon: ['#1e3a8a', '#14286b'], laurel: '#9fb7c9', gem: '#5eead4' },
  5: { rim: '#5b21b6', face: '#a78bfa', light: '#e4dbff', ribbon: ['#7c3aed', '#ffc83d'], laurel: '#f5b700', gem: '#ff4d6d' },
}

const round = (value: number) => Math.round(value * 100) / 100

/** Mixes a #rrggbb colour toward white (amount > 0) or black (amount < 0), for the lit and shaded sides of the metal. */
function shade(hex: string, amount: number): string {
  const value = Number.parseInt(hex.slice(1), 16)
  const target = amount < 0 ? 0 : 255
  const mix = (channel: number) => Math.round(channel + (target - channel) * Math.abs(amount))
  const [r, g, b] = [mix(value >> 16), mix((value >> 8) & 255), mix(value & 255)]
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`
}

/** Thickness of the coin edge drawn under the rim, in view-box units. */
const EDGE = 3.2

/** Points of a regular star or polygon around the medal's centre; {@code inner} equal to {@code outer} gives a polygon. */
function ring(points: number, outer: number, inner: number, turn = -Math.PI / 2): string {
  const corners: string[] = []
  const steps = inner === outer ? points : points * 2
  for (let index = 0; index < steps; index += 1) {
    const radius = inner === outer || index % 2 === 0 ? outer : inner
    const angle = turn + (index / steps) * Math.PI * 2
    corners.push(`${round(CX + Math.cos(angle) * radius)},${round(CY + Math.sin(angle) * radius)}`)
  }
  return corners.join(' ')
}

/** Five leaves on each side, following the rim from the bottom up. */
function laurelLeaves(): { x: number; y: number; angle: number }[] {
  const leaves: { x: number; y: number; angle: number }[] = []
  for (const side of [-1, 1]) {
    for (let index = 0; index < 5; index += 1) {
      const angle = (Math.PI / 2) + side * (0.45 + index * 0.32)
      leaves.push({
        x: round(CX + Math.cos(angle) * 31),
        y: round(CY + Math.sin(angle) * 31),
        angle: round((angle * 180) / Math.PI + side * 70),
      })
    }
  }
  return leaves
}

const LEAVES = laurelLeaves()
const RAYS = Array.from({ length: 12 }, (_, index) => {
  const angle = (index / 12) * Math.PI * 2
  const tip = (offset: number) => `${round(CX + Math.cos(angle + offset) * 46)},${round(CY + Math.sin(angle + offset) * 46)}`
  return `${CX},${CY} ${tip(-0.08)} ${tip(0.08)}`
})

export interface BadgeMedalProps {
  code: string
  /** A badge not held yet is drawn as a pale silhouette. */
  locked?: boolean
  size?: number
  className?: string
  /** The number plate under the medal; off where the number is already shown large beside it. */
  plate?: boolean
}

export function BadgeMedal({ code, locked = false, size = 80, className, plate = true }: BadgeMedalProps) {
  const id = useId().replace(/:/g, '')
  const look = badgeLook(code)
  const tier = look.tier
  const colour = PALETTE[tier]
  const hexagon = tier === 4
  const face = hexagon ? <polygon points={ring(6, 24, 24)} /> : <circle cx={CX} cy={CY} r={22} />
  const label = plate && look.target !== null ? String(look.target) : null
  const plateWidth = label ? 12 + label.length * 6.5 : 0
  const rimPoints = tier === 2 ? ring(18, 28, 25.5) : hexagon ? ring(6, 29, 29) : null
  const rimRadius = tier === 5 ? 25 : 27
  const rimShape = (fill: string, dy = 0) => rimPoints
    ? <polygon points={rimPoints} fill={fill} stroke={INK} strokeWidth={2} transform={dy ? `translate(0 ${dy})` : undefined} />
    : <circle cx={CX} cy={CY + dy} r={rimRadius} fill={fill} stroke={INK} strokeWidth={2} />

  return (
    <svg
      className={['bdg-medal', `is-tier-${tier}`, locked ? 'is-locked' : '', className ?? ''].filter(Boolean).join(' ')}
      width={size}
      height={size * 1.2}
      viewBox="0 0 80 96"
      role="img"
      aria-label={`Huy hiệu bậc ${TIER_NAMES[tier]}${locked ? ', chưa đạt' : ''}`}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <clipPath id={`face-${id}`}>{face}</clipPath>
        <linearGradient id={`rim-${id}`} x1="0.15" y1="0.05" x2="0.85" y2="0.95">
          <stop offset="0" stopColor={shade(colour.rim, 0.45)} />
          <stop offset="0.45" stopColor={colour.rim} />
          <stop offset="1" stopColor={shade(colour.rim, -0.35)} />
        </linearGradient>
        <radialGradient id={`face-fill-${id}`} cx="0.36" cy="0.3" r="0.8">
          <stop offset="0" stopColor={colour.light} />
          <stop offset="0.55" stopColor={colour.face} />
          <stop offset="1" stopColor={shade(colour.face, -0.28)} />
        </radialGradient>
        <linearGradient id={`ribbon-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#000000" stopOpacity="0.3" />
          <stop offset="0.35" stopColor="#000000" stopOpacity="0" />
        </linearGradient>
      </defs>

      {tier === 5 ? <g className="bdg-medal__rays" fill="#fff1b8">{RAYS.map((points) => <polygon key={points} points={points} />)}</g> : null}

      {colour.ribbon ? (
        <g stroke={INK} strokeWidth={2}>
          <polygon points="30,56 21,90 29,84 35,91 41,62" fill={colour.ribbon[0]} />
          <polygon points="50,56 59,90 51,84 45,91 39,62" fill={colour.ribbon[1]} />
          <polygon points="30,56 21,90 29,84 35,91 41,62" fill={`url(#ribbon-${id})`} stroke="none" />
          <polygon points="50,56 59,90 51,84 45,91 39,62" fill={`url(#ribbon-${id})`} stroke="none" />
        </g>
      ) : null}

      {colour.laurel ? (
        <g fill={colour.laurel} stroke={INK} strokeWidth={1.4}>
          {LEAVES.map((leaf) => <ellipse key={`${leaf.x}-${leaf.y}`} cx={leaf.x} cy={leaf.y} rx={5.2} ry={2.6} transform={`rotate(${leaf.angle} ${leaf.x} ${leaf.y})`} />)}
        </g>
      ) : null}

      {tier === 5 ? <polygon points={ring(10, 33, 26)} fill="#ffcf3f" stroke={INK} strokeWidth={2} /> : null}

      {/* The coin edge first, a little lower, then the lit rim on top of it. */}
      {rimShape(shade(colour.rim, -0.5), EDGE)}
      {rimShape(`url(#rim-${id})`)}

      <g clipPath={`url(#face-${id})`}>
        <rect x={0} y={0} width={80} height={80} fill={`url(#face-fill-${id})`} />
        {/* The face sits sunk in the rim: a shadow along its top edge. */}
        <circle cx={CX} cy={CY + 3} r={23} fill="none" stroke="#000000" strokeOpacity={0.16} strokeWidth={4} />
        <ellipse cx={CX - 8} cy={CY - 10} rx={11} ry={5.5} fill="#ffffff" opacity={0.55} transform={`rotate(-28 ${CX - 8} ${CY - 10})`} />
        <rect className="bdg-medal__glint" x={0} y={0} width={9} height={80} fill="#ffffff" opacity={0.7} />
      </g>
      {hexagon ? <polygon points={ring(6, 24, 24)} fill="none" stroke={INK} strokeWidth={1.6} /> : <circle cx={CX} cy={CY} r={22} fill="none" stroke={INK} strokeWidth={1.6} />}

      <circle cx={CX} cy={CY + 1.6} r={13} fill={shade(colour.face, -0.45)} stroke={INK} strokeWidth={1.6} />
      <circle cx={CX} cy={CY} r={13} fill="#ffffff" stroke={INK} strokeWidth={1.6} />
      <CommunityIcon name={look.motif} size={18} x={CX - 9} y={CY - 9} />

      {colour.gem ? <polygon className="bdg-medal__gem" points={`${CX},4 ${CX + 6},11 ${CX},18 ${CX - 6},11`} fill={colour.gem} stroke={INK} strokeWidth={1.6} /> : null}

      {tier >= 4 ? (
        <g className="bdg-medal__sparks" fill="#ffffff" stroke={INK} strokeWidth={1.2}>
          <polygon points="66,14 68,19 73,21 68,23 66,28 64,23 59,21 64,19" />
          <polygon points="13,52 14.5,55.5 18,57 14.5,58.5 13,62 11.5,58.5 8,57 11.5,55.5" />
        </g>
      ) : null}

      {label ? (
        <g>
          <rect x={CX - plateWidth / 2} y={60} width={plateWidth} height={15} rx={4} fill="#ffffff" stroke={INK} strokeWidth={1.8} />
          <text x={CX} y={71.5} textAnchor="middle" fontSize={11} fontWeight={800} fill={INK}>{label}</text>
        </g>
      ) : null}
    </svg>
  )
}
