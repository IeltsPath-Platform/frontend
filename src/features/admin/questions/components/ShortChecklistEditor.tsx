import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { AdminField } from '../../components/AdminField'
import { AdminSwitch } from '../../components/AdminSwitch'
import type { FieldState } from '@/lib/validation/useFormErrors'
import type { ChecklistItemState } from '../lib/versionForm'

export interface ChecklistKnowledgePoint { code: string; name: string }

/**
 * The checklist a short writing answer is judged by: items the author adds, removes and moves up or down. Each item
 * has the criterion in words and the knowledge point it proves, chosen among the points linked to the question, and
 * whether it is required to pass. Its code is not shown; it is filled in when the version is saved.
 * The fields are named `c<i>_criterion` and `c<i>_kp`; the message about the whole list sits on `checklist`.
 */
export function ShortChecklistEditor({ items, onChange, knowledgePoints, knowledgePointsStatus, knowledgePointsError, field }: {
  items: ChecklistItemState[]
  onChange: (next: ChecklistItemState[]) => void
  /** The knowledge points linked to the question; the only ones an item may use. */
  knowledgePoints: ChecklistKnowledgePoint[]
  knowledgePointsStatus: 'loading' | 'success' | 'error'
  knowledgePointsError?: string | null
  field: (name: string) => FieldState
}) {
  const patchItem = (index: number, changes: Partial<ChecklistItemState>) =>
    onChange(items.map((item, position) => (position === index ? { ...item, ...changes } : item)))
  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset
    if (target < 0 || target >= items.length) return
    const next = [...items]
    const moved = next[index]!
    next[index] = next[target]!
    next[target] = moved
    onChange(next)
  }
  const listError = field('checklist').error

  return (
    <fieldset className="qb-checklist">
      <legend>Checklist chấm bài</legend>
      {knowledgePointsStatus === 'loading' ? <p className="adm-muted" role="status">Đang tải các KP của câu hỏi…</p> : null}
      {knowledgePointsStatus === 'error' ? <p className="adm-field__error" role="alert">{knowledgePointsError ?? 'Không tải được danh sách KP.'}</p> : null}
      {knowledgePointsStatus === 'success' && knowledgePoints.length === 0 ? (
        <p className="adm-muted">Câu hỏi chưa gắn KP nào.</p>
      ) : null}
      {items.map((item, index) => {
        const known = knowledgePoints.some((kp) => kp.code === item.knowledgePointCode)
        return (
          <div aria-label={`Mục checklist ${index + 1}`} className="qb-checklist__item" key={index} role="group">
            <AdminField label={`KP của mục ${index + 1}`} {...field(`c${index}_kp`)}>
              <select className="adm-select" onChange={(event) => patchItem(index, { knowledgePointCode: event.target.value })} value={item.knowledgePointCode}>
                <option value="">Chọn KP</option>
                {knowledgePoints.map((kp) => <option key={kp.code} value={kp.code}>{kp.code} – {kp.name}</option>)}
                {item.knowledgePointCode !== '' && !known ? <option value={item.knowledgePointCode}>{item.knowledgePointCode} (không thuộc câu hỏi)</option> : null}
              </select>
            </AdminField>
            <AdminField className="qb-checklist__criterion" label={`Tiêu chí mục ${index + 1}`} {...field(`c${index}_criterion`)}>
              <textarea className="adm-textarea" onChange={(event) => patchItem(index, { criterion: event.target.value })} value={item.criterion} />
            </AdminField>
            <div className="qb-checklist__required">
              <AdminSwitch checked={item.required !== false} onChange={(required) => patchItem(index, { required })}>Bắt buộc</AdminSwitch>
            </div>
            <div className="qb-checklist__actions">
              <button aria-label={`Chuyển mục checklist ${index + 1} lên`} className="adm-btn adm-btn--small" disabled={index === 0} onClick={() => move(index, -1)} type="button">
                <ArrowUp aria-hidden="true" size={14} />
              </button>
              <button aria-label={`Chuyển mục checklist ${index + 1} xuống`} className="adm-btn adm-btn--small" disabled={index === items.length - 1} onClick={() => move(index, 1)} type="button">
                <ArrowDown aria-hidden="true" size={14} />
              </button>
              <button aria-label={`Xóa mục checklist ${index + 1}`} className="adm-btn adm-btn--small" onClick={() => onChange(items.filter((_, position) => position !== index))} type="button">
                <Trash2 aria-hidden="true" size={14} />
              </button>
            </div>
          </div>
        )
      })}
      <button className="adm-btn adm-btn--small" onClick={() => onChange([...items, { code: '', knowledgePointCode: '', criterion: '' }])} type="button">
        <Plus aria-hidden="true" size={14} /> Thêm mục checklist
      </button>
      {listError ? <p className="adm-field__error" role="alert">{listError}</p> : null}
    </fieldset>
  )
}
