import { useLessonPoints } from '../lib/useLessonPoints'
import type { LessonEditor } from '../types'

/** Ticks the knowledge points of the lesson a passage or recording is meant for. None is fine: it then stays a source for all. */
export function LessonPointChecks({ lesson, value, onChange, disabled }: {
  lesson: LessonEditor; value: readonly string[]; onChange: (next: string[]) => void; disabled?: boolean
}) {
  const points = useLessonPoints(lesson)
  if (points.length === 0) return null
  return <div aria-label="Điểm kiến thức" className="adm-field" role="group">
    <span className="adm-field__label">Điểm kiến thức</span>
    <div className="ls-point-checks">
      {points.map((point) => <label key={point.id}>
        <input checked={value.includes(point.id)} disabled={disabled} type="checkbox"
          onChange={(event) => onChange(event.target.checked ? [...value, point.id] : value.filter((id) => id !== point.id))} />
        <span>{point.label}</span>
      </label>)}
    </div>
  </div>
}
