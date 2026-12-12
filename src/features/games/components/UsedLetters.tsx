import { letterStatusLabel } from '../lib/letterStatusLabel'
import type { LetterStatus } from '../types/game'

const ORDER: LetterStatus[] = ['CORRECT', 'PRESENT', 'ABSENT']

/** The letters tried so far, grouped by result. To look at only; shows nothing before the first guess. */
export function UsedLetters({
  statuses,
}: {
  statuses: Record<string, LetterStatus>
}) {
  const used = Object.entries(statuses).sort(
    ([a, aStatus], [b, bStatus]) =>
      ORDER.indexOf(aStatus) - ORDER.indexOf(bStatus) || a.localeCompare(b),
  )
  if (!used.length) return null
  return (
    <div className="wordly-used">
      <p className="games-muted" id="wordly-used-label">
        Chữ đã thử
      </p>
      <ul aria-labelledby="wordly-used-label">
        {used.map(([letter, status]) => (
          <li key={letter} className={status}>
            {letter}
            <span className="sr-only">: {letterStatusLabel[status]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
