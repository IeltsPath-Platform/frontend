import { Plus, Trash2 } from 'lucide-react'
import { AdminField } from '../../components/AdminField'
import type { FieldState } from '@/lib/validation/useFormErrors'
import { requiredBands } from '../lib/rubricDraft'
import { RUBRIC_BANDS, type RubricCriterion, type WritingTask } from '../types'

/**
 * One criterion: its description, then its bands as buttons with the description of the chosen band under them. Its code
 * and name are fixed by the task. `field` gives the error and the star of a field of this form by its key; keys are
 * `c<index>_<part>`. `onRemove` is given only for a criterion that does not belong to the rubric.
 */
export function CriterionEditor({ criterion, index, task, band, field, onBand, onChange, onRemove }: {
  criterion: RubricCriterion; index: number; task: WritingTask; band: number
  field: (name: string) => FieldState; onBand: (band: number) => void; onChange: (next: RubricCriterion) => void
  onRemove?: () => void
}) {
  const label = index + 1
  const identityError = field(`c${index}_code`).error ?? field(`c${index}_name`).error
  const descriptors = criterion.bandDescriptors
  const chosen = descriptors.findIndex((item) => item.band === band)
  const required = requiredBands(task)
  const written = required.filter((value) => descriptors.some((item) => item.band === value && item.descriptor.trim())).length
  const bandsError = field(`c${index}_bandDescriptors`).error

  return <div className="rbe-criterion">
    <div className="rbe-criterion__head">
      <h3>{criterion.code} · {criterion.name}</h3>
      {onRemove ? <button className="adm-btn adm-btn--danger" type="button" onClick={onRemove}><Trash2 aria-hidden="true" size={16} />Xóa tiêu chí thừa</button> : null}
    </div>
    {identityError ? <p className="adm-field__error" role="alert">{identityError}</p> : null}
    <AdminField label={`Mô tả tiêu chí ${label}`} {...field(`c${index}_description`)}><textarea className="adm-textarea" maxLength={20000} rows={5} value={criterion.description} onChange={(event) => onChange({ ...criterion, description: event.target.value })} /></AdminField>

    <div className="rbe-bands__head"><h3>Mô tả theo band</h3><span className="rb-count">{written}/{required.length} band bắt buộc</span></div>
    <div aria-label={`Band của tiêu chí ${label}`} className="rbe-bands" role="group">
      {RUBRIC_BANDS.map((value) => {
        const at = descriptors.findIndex((item) => item.band === value)
        const filled = at >= 0 && !!descriptors[at]!.descriptor.trim()
        const invalid = at >= 0 && !!field(`c${index}_b${at}_descriptor`).error
        const state = invalid ? ' is-invalid' : filled ? ' is-filled' : required.includes(value) ? ' is-needed' : ''
        const name = `Band ${value.toFixed(1)}`
        return <button aria-label={`${name}${filled ? '' : ', chưa có mô tả'}${invalid ? ', có lỗi' : ''}`} aria-pressed={value === band}
          className={`rbe-band${state}`} key={value} onClick={() => onBand(value)} type="button">{value.toFixed(1)}</button>
      })}
    </div>
    {bandsError ? <p className="adm-field__error" role="alert">{bandsError}</p> : null}

    {chosen >= 0 ? <div className="rbe-band-text" key={band}>
      <AdminField label={`Mô tả band ${band.toFixed(1)} của tiêu chí ${label}`} {...field(`c${index}_b${chosen}_descriptor`)}><textarea className="adm-textarea" maxLength={20000} rows={6} value={descriptors[chosen]!.descriptor} onChange={(event) => onChange({ ...criterion, bandDescriptors: descriptors.map((item, position) => position === chosen ? { ...item, descriptor: event.target.value } : item) })} /></AdminField>
      <button className="adm-btn adm-btn--danger" type="button" onClick={() => onChange({ ...criterion, bandDescriptors: descriptors.filter((_, position) => position !== chosen) })}><Trash2 aria-hidden="true" size={16} />Xóa band {band.toFixed(1)}</button>
    </div> : <div className="rbe-band-empty">
      <p>Chưa có mô tả cho band {band.toFixed(1)}.</p>
      <button className="adm-btn" type="button" onClick={() => onChange({ ...criterion, bandDescriptors: [...descriptors, { band, descriptor: '' }] })}><Plus aria-hidden="true" size={16} />Thêm mô tả band {band.toFixed(1)}</button>
    </div>}
  </div>
}
