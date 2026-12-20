import { ChevronDown } from 'lucide-react'
import type { Ref } from 'react'
import type { WritingCorrection, WritingRevision } from './writingApi'
import { correctedEssay } from './writingResultModel'

/** How an essay sent again compares with the version before: kinds of error fixed, still repeated, and new. */
export function RevisionSummary({ revision, names }: { revision: WritingRevision; names: Map<string, string> }) {
  const label = (code: string) => names.get(code) ?? code
  const { fixedCodes, repeatedCodes, newCodes } = revision
  if (fixedCodes.length + repeatedCodes.length + newCodes.length === 0) return null
  return (
    <section className="wr-revision" aria-label="So với bài trước">
      <h2>So với bài trước</h2>
      <ul>
        {fixedCodes.length > 0 && <li className="is-ok">Đã sửa {fixedCodes.length} dạng lỗi.</li>}
        {repeatedCodes.length > 0 && <li className="is-miss">Còn lặp lại: {repeatedCodes.map(label).join(', ')}.</li>}
        {newCodes.length > 0 && <li>Lỗi mới: {newCodes.map(label).join(', ')}.</li>}
      </ul>
    </section>
  )
}

/**
 * The essay with the grader's suggestions in place: what was replaced is coloured, what should go is struck through. It sits
 * beside the original, never instead of it. `incomplete` says the list of mistakes stopped early, so the rest is as written.
 */
export function CorrectedEssay({ essay, corrections, incomplete = false, ref }: { essay: string; corrections: WritingCorrection[]; incomplete?: boolean; ref?: Ref<HTMLDetailsElement> }) {
  const segments = correctedEssay(essay, corrections)
  if (!segments.some((segment) => segment.changed)) return null
  return (
    <details className="wr-corrected" ref={ref}>
      <summary>Đọc bản đã sửa<ChevronDown aria-hidden="true" className="wr-chevron" size={18} /></summary>
      <p className="wr-corrected__note">
        AI sửa trực tiếp trên bài của bạn: nền xanh là phần đã thay{segments.some((segment) => segment.removed) ? ', gạch ngang là phần nên bỏ' : ''}.
        {incomplete ? ' Bài có nhiều lỗi nên AI chưa sửa hết: những câu không có màu vẫn có thể còn sai.' : ''}
      </p>
      <p className="wr-corrected__text">
        {segments.map((segment, index) => segment.removed
          ? <del key={index}>{segment.text}</del>
          : segment.changed
          ? <ins key={index}>{segment.text}</ins>
          : <span key={index}>{segment.text}</span>)}
      </p>
    </details>
  )
}
