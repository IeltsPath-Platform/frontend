import { useId } from 'react'
import { JUDGMENT_CHOICES, judgedCount, type Judgments } from '../lib/shortChecklist'
import type { ChecklistItem, Judgment } from '../types'

/**
 * The checklist of a short answer, one row per item with Đạt or Chưa đạt to choose. Nothing is chosen at first, so a row left
 * alone is visibly not judged yet: every item has to be judged before the review can be completed.
 */
export function ChecklistJudging({ items, judgments, onJudge, title = 'Danh sách kiểm tra', error, required = false }: {
  items: readonly ChecklistItem[]
  judgments: Judgments
  onJudge: (code: string, judgment: Judgment) => void
  title?: string
  error?: string
  required?: boolean
}) {
  const errorId = useId()
  return (
    <section aria-label={title} className={`adm-card${error ? ' adm-field is-invalid' : ''}`}>
      <h2>{title}{required ? <span aria-hidden="true" className="adm-required" /> : null}</h2>
      <p className="adm-muted">Với mỗi mục, chọn Đạt hoặc Chưa đạt. Phải chấm đủ mọi mục mới hoàn tất được.</p>
      <p aria-live="polite" className="eg-judge__count" role="status">Đã chấm {judgedCount(items, judgments)} / {items.length} mục</p>
      <ol className="eg-judge">
        {items.map((item) => {
          const chosen = judgments[item.code] ?? null
          return (
            <li className={`eg-judge__item${chosen === null ? '' : ` is-${chosen.toLowerCase()}`}`} key={item.code}>
              <fieldset className="eg-judge__field">
                <legend className="eg-judge__criterion">{item.criterion}</legend>
                <div className="eg-judge__choices">
                  {JUDGMENT_CHOICES.map((choice) => (
                    <label className="eg-judge__choice" key={choice.value}>
                      <input
                        aria-invalid={error && chosen === null ? true : undefined}
                        aria-describedby={error && chosen === null ? errorId : undefined}
                        checked={chosen === choice.value}
                        name={`judgment-${item.code}`}
                        onChange={() => onJudge(item.code, choice.value)}
                        type="radio"
                        value={choice.value} />
                      <span>{choice.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          )
        })}
      </ol>
      {error ? <p className="adm-field__error" id={errorId} role="alert">{error}</p> : null}
    </section>
  )
}
