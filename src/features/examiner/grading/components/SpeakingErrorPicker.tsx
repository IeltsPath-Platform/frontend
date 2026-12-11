import { useState } from 'react'
import type { ErrorType } from '@/features/admin/error-types/types'
import { ErrorCatalogPicker } from './ErrorCatalogPicker'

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
  const [pickedTypes, setPickedTypes] = useState<ErrorType[]>([])
  const nameOf = (code: string) => pickedTypes.find((type) => type.code === code)?.name ?? errorTypes.find((type) => type.code === code)?.name ?? code
  const toggle = (code: string) => onChange(selected.includes(code) ? selected.filter((item) => item !== code) : [...selected, code])

  return (
    <section aria-label="Lỗi nghe thấy trong bài nói" className="adm-card eg-errors">
      <h2>Lỗi nghe thấy trong bài nói</h2>
      <p className="adm-muted">
        Không bắt buộc. Mỗi lỗi bạn chọn được ghi vào hồ sơ học tập của học viên để gợi ý ôn đúng điểm yếu, nên chỉ chọn lỗi bạn thật sự nghe thấy.
      </p>
      <ErrorCatalogPicker skill="SPEAKING" multiple selected={selected} onChoose={(type) => {
        setPickedTypes((current) => [...current.filter((item) => item.code !== type.code), type]); toggle(type.code)
      }} />
      {selected.length > 0 ? <ul aria-label="Các lỗi đã chọn">
        {selected.map((code) => <li key={code}>{nameOf(code)} <button type="button" className="adm-btn adm-btn--small"
          aria-label={`Bỏ chọn ${nameOf(code)}`} onClick={() => toggle(code)}>Bỏ chọn</button></li>)}
      </ul> : null}
      <p className="adm-muted" role="status">{selected.length === 0 ? 'Chưa chọn lỗi nào.' : `Đã chọn ${selected.length} lỗi.`}</p>
    </section>
  )
}
