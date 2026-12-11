import { Check, Pencil, Trash2 } from 'lucide-react'
import type { QuestionDraftItem } from '../types'

/** Options this short sit side by side, as on an exam paper; longer ones take a line each. */
const SHORT_OPTION_CHARS = 28

/** One generated question to check: what it asks, its answer, and the words of the source that prove it. */
export function ReviewQuestion({ item, number, selected, disabled, locked, evidenceMissing, errorNames, pointOptions, onSelect, onEdit, onRemove, onPoint }: {
  item: QuestionDraftItem
  number: number
  selected: boolean
  disabled: boolean
  /** The place the questions go to has changed: nothing can be chosen any more. */
  locked: boolean
  /** The quote is not in the source shown beside the questions. */
  evidenceMissing: boolean
  /** The name of each error code; a code without one is shown as it is. */
  errorNames: ReadonlyMap<string, string>
  pointOptions: readonly { id: string; name: string }[]
  onSelect: (selected: boolean) => void
  onEdit: () => void
  onRemove: () => void
  onPoint: (knowledgePointId: string | null) => void
}) {
  const correct = item.answerSpec.type === 'CHOICE' ? item.answerSpec.correct : null
  const codes = item.answerSpec.type === 'CHOICE' ? item.answerSpec.distractors ?? {} : {}
  const short = item.options.every((option) => option.content.length <= SHORT_OPTION_CHARS)
  return <>
    <header className="rv-item__head">
      <label className="rv-pick">
        <input aria-label={`Chọn câu ${number}`} checked={selected} disabled={disabled || locked} onChange={(event) => onSelect(event.target.checked)} type="checkbox" />
        <span aria-hidden="true" className="rv-num">{number}</span>
      </label>
      <h4 className="rv-stem">{item.stem}</h4>
      <div className="rv-item__actions">
        <button aria-label={`Sửa câu ${number}`} className="adm-icon-btn" disabled={disabled} onClick={onEdit} title="Sửa" type="button"><Pencil aria-hidden="true" size={16} /></button>
        <button aria-label={`Bỏ câu ${number}`} className="adm-icon-btn adm-icon-btn--danger" disabled={disabled} onClick={onRemove} title="Bỏ" type="button"><Trash2 aria-hidden="true" size={16} /></button>
      </div>
    </header>
    <div className="rv-item__body">
      {item.options.length ? <ul className={short ? 'rv-options rv-options--short' : 'rv-options'}>
        {item.options.map((option) => <li className={option.optionKey === correct ? 'rv-option is-correct' : 'rv-option'} key={option.optionKey}>
          <span className="rv-option__key">{option.optionKey}</span>
          <span className="rv-option__text">{option.content}
            {codes[option.optionKey] ? <small className="rv-option__error" title={codes[option.optionKey]}>{errorNames.get(codes[option.optionKey]!) ?? codes[option.optionKey]}</small> : null}
          </span>
          {option.optionKey === correct ? <><Check aria-hidden="true" size={16} strokeWidth={3} /><span className="adm-sr-only">Đáp án đúng</span></> : null}
        </li>)}
      </ul> : null}
      {item.answerSpec.type === 'FILL' ? <ul aria-label="Đáp án" className="rv-options rv-options--short">
        {item.answerSpec.accepted.map((answer) => <li className="rv-option is-correct" key={answer}><span className="rv-option__text">{answer}</span><Check aria-hidden="true" size={16} strokeWidth={3} /></li>)}
      </ul> : null}
      <div className="rv-proof">
        {item.evidence ? <blockquote>“{item.evidence}”{evidenceMissing ? <> <span className="adm-badge adm-badge--warn">Không thấy trong nguồn</span></> : null}</blockquote> : null}
        <p>{item.explanation}</p>
      </div>
      {pointOptions.length ? <label className="rv-point"><span>Điểm kiến thức</span>
        <select className="adm-select" disabled={disabled || locked} onChange={(event) => onPoint(event.target.value || null)} value={item.knowledgePointId ?? ''}>
          <option value="">Không gắn</option>
          {pointOptions.map((point) => <option key={point.id} value={point.id}>{point.name}</option>)}
        </select>
      </label> : null}
    </div>
  </>
}
