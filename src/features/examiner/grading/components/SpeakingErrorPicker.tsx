import { ERROR_CATEGORY_LABEL } from '@/features/admin/error-types/lib/errorTypeLabels'
import { ERROR_CATEGORIES, type ErrorType } from '@/features/admin/error-types/types'

/**
 * The Speaking error codes an examiner heard in the answers, chosen from the catalogue and grouped by kind of error. Each code
 * counts against the knowledge point it names in the learner's record, so choosing none is allowed and each choice is a claim
 * the examiner stands behind.
 */
export function SpeakingErrorPicker({ errorTypes, selected, onChange }: {
  errorTypes: readonly ErrorType[]
  selected: readonly string[]
  onChange: (codes: string[]) => void
}) {
  const categories = ERROR_CATEGORIES.filter((category) => errorTypes.some((type) => type.category === category))
  const toggle = (code: string) => onChange(selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code])

  return (
    <section aria-label="Lỗi nghe thấy trong bài nói" className="adm-card eg-errors">
      <h2>Lỗi nghe thấy trong bài nói</h2>
      <p className="adm-muted">
        Không bắt buộc. Mỗi lỗi bạn chọn được ghi vào hồ sơ học tập của học viên để gợi ý ôn đúng điểm yếu, nên chỉ chọn lỗi bạn thật sự nghe thấy.
      </p>
      {categories.length === 0 ? <p className="adm-muted">Chưa có mã lỗi Speaking nào đang dùng.</p> : null}
      {categories.map((category) => (
        <fieldset className="eg-errors__group" key={category}>
          <legend>{ERROR_CATEGORY_LABEL[category]}</legend>
          {errorTypes.filter((type) => type.category === category).map((type) => (
            <label className="eg-errors__item" key={type.code} title={type.fixHint}>
              <input checked={selected.includes(type.code)} onChange={() => toggle(type.code)} type="checkbox" />
              <span>{type.name}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <p className="adm-muted" role="status">{selected.length === 0 ? 'Chưa chọn lỗi nào.' : `Đã chọn ${selected.length} lỗi.`}</p>
    </section>
  )
}
