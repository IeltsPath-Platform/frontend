import { Check, ChevronDown, Pencil, Trash2 } from 'lucide-react'
import type { ChecklistKnowledgePoint } from '../../questions/components/ShortChecklistEditor'
import type { QuestionDraftItem } from '../types'
import { optionBadge, shortWritingSummary } from '../lib/aiDraftLabels'
import { KnowledgePointSelect } from './KnowledgePointSelect'
import { ShortWritingDetail } from './ShortWritingDetail'

/** Options this short sit side by side, as on an exam paper; longer ones take a line each. */
const SHORT_OPTION_CHARS = 28

/** One generated question to check: what it asks, its answer, and the words of the source that prove it. */
export function ReviewQuestion({ item, number, expanded, selected, disabled, locked, evidenceMissing, errorNames, pointOptions, checklistPoints = [], onToggle, onSelect, onEdit, onRemove, onPoint }: {
  item: QuestionDraftItem
  /** Whether the answer and its proof are shown; a folded question keeps only its stem and the answer in brief. */
  expanded: boolean
  onToggle: () => void
  number: number
  selected: boolean
  disabled: boolean
  /** The place the questions go to has changed: nothing can be chosen any more. */
  locked: boolean
  /** The quote is not in the source shown beside the questions. */
  evidenceMissing: boolean
  /** The name of each error code; a code without one is shown as it is. */
  errorNames: ReadonlyMap<string, string>
  pointOptions: readonly { id: string; code?: string; name: string }[]
  /** The names of the points a writing checklist proves. */
  checklistPoints?: readonly ChecklistKnowledgePoint[]
  onSelect: (selected: boolean) => void
  onEdit: () => void
  onRemove: () => void
  onPoint: (knowledgePointId: string | null) => void
}) {
  const correct = item.answerSpec.type === 'CHOICE' ? item.answerSpec.correct : null
  const codes = item.answerSpec.type === 'CHOICE' ? item.answerSpec.distractors ?? {} : {}
  const short = item.options.every((option) => option.content.length <= SHORT_OPTION_CHARS)
  const bodyId = `rv-body-${item.itemId}`
  const correctOption = item.options.find((option) => option.optionKey === correct)
  const answer = correctOption ? (optionBadge(correctOption.optionKey) === correctOption.optionKey ? `${correctOption.optionKey} · ${correctOption.content}` : correctOption.content)
    : item.answerSpec.type === 'FILL' ? item.answerSpec.accepted.join(' / ') : null
  // A writing task has no key: folded, it shows what it asks of the learner instead.
  const summary = item.answerSpec.type === 'ESSAY' ? shortWritingSummary(item.answerSpec) : answer ? `Đáp án: ${answer}` : null
  return <>
    <header className="rv-item__head">
      <label className="rv-pick">
        <input aria-label={`Chọn câu ${number}`} checked={selected} disabled={disabled || locked} onChange={(event) => onSelect(event.target.checked)} type="checkbox" />
        <span aria-hidden="true" className="rv-num">{number}</span>
      </label>
      <h4 className="rv-stem">
        <button aria-controls={bodyId} aria-expanded={expanded} className="rv-toggle" onClick={onToggle} type="button">
          <span className="rv-toggle__text">{item.stem}</span>
          {!expanded && summary ? <span className="rv-toggle__answer">{summary}</span> : null}
          <ChevronDown aria-hidden="true" className="rv-toggle__icon" size={18} />
        </button>
      </h4>
      <div className="rv-item__actions">
        <button aria-label={`Sửa câu ${number}`} className="adm-icon-btn" disabled={disabled} onClick={onEdit} title="Sửa" type="button"><Pencil aria-hidden="true" size={16} /></button>
        <button aria-label={`Bỏ câu ${number}`} className="adm-icon-btn adm-icon-btn--danger" disabled={disabled} onClick={onRemove} title="Bỏ" type="button"><Trash2 aria-hidden="true" size={16} /></button>
      </div>
    </header>
    <div className="rv-item__body" hidden={!expanded} id={bodyId}>
      {item.options.length ? <ul className={short ? 'rv-options rv-options--short' : 'rv-options'}>
        {item.options.map((option) => <li className={option.optionKey === correct ? 'rv-option is-correct' : 'rv-option'} key={option.optionKey}>
          <span className="rv-option__key">{optionBadge(option.optionKey)}</span>
          <span className="rv-option__text">{option.content}</span>
          {option.optionKey === correct
            ? <span className="rv-option__tag rv-option__tag--ok"><Check aria-hidden="true" size={13} strokeWidth={3} />Đáp án đúng</span>
            : codes[option.optionKey]
              ? <span className="rv-option__tag" title={codes[option.optionKey]}>{errorNames.get(codes[option.optionKey]!) ?? codes[option.optionKey]}</span>
              : null}
        </li>)}
      </ul> : null}
      {item.answerSpec.type === 'FILL' ? <ul aria-label="Đáp án" className="rv-options rv-options--short">
        {item.answerSpec.accepted.map((answer) => <li className="rv-option is-correct" key={answer}><span className="rv-option__text">{answer}</span>
          <span className="rv-option__tag rv-option__tag--ok"><Check aria-hidden="true" size={13} strokeWidth={3} />Đáp án đúng</span></li>)}
      </ul> : null}
      {item.answerSpec.type === 'ESSAY' ? <ShortWritingDetail item={item} points={checklistPoints} /> : <div className="rv-proof">
        {item.evidence ? <div className="rv-proof__part">
          <span className="rv-proof__label">Trích từ nguồn{evidenceMissing ? <span className="adm-badge adm-badge--warn">Không thấy trong nguồn</span> : null}</span>
          <blockquote>“{item.evidence}”</blockquote>
        </div> : null}
        {item.explanation ? <div className="rv-proof__part">
          <span className="rv-proof__label">Giải thích</span>
          <p>{item.explanation}</p>
        </div> : null}
      </div>}
      {pointOptions.length ? <div className="rv-point"><span>Điểm kiến thức</span>
        <KnowledgePointSelect description={`Câu ${number}`} disabled={disabled || locked} onChange={onPoint} points={pointOptions} value={item.knowledgePointId ?? null} />
      </div> : null}
    </div>
  </>
}
