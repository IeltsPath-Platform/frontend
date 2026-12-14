import { JUDGMENT_VIEW, type ChecklistRow } from '@/features/learning-path/lib/lessonWriting'
import { allItemsPassed } from './examinerChecklist'
import '@/features/learning-path/lesson-writing.css'

/**
 * A short answer as a teacher judged it: each thing it was checked for with its verdict, in the same look as the AI's result and
 * with no band. A teacher quotes nothing per item; the errors they marked are in the essay above, and what to study is below.
 */
export function ExaminerChecklistResult({ rows, taskPoints = false }: { rows: readonly ChecklistRow[]; taskPoints?: boolean }) {
  const passed = allItemsPassed(rows)
  return (
    <section className={`lp-short-result${!taskPoints && passed ? ' is-passed' : ''}`} aria-label={taskPoints ? 'KP của đề' : 'Kết quả chấm bài viết ngắn'}>
      {taskPoints ? <h3>KP của đề</h3> : <p className="lp-short-result__verdict" role="status">
        {passed
          ? 'Đạt: giáo viên đánh giá mọi mục bắt buộc đều đạt.'
          : 'Chưa đạt: còn mục cần sửa. Xem các lỗi giáo viên đã đánh dấu và phần cần ôn bên dưới.'}
      </p>}
      <ul className="lp-short-result__items" aria-label={taskPoints ? 'Kết quả theo từng KP của đề' : 'Kết quả theo từng mục kiểm tra'}>
        {rows.map((row) => {
          const view = JUDGMENT_VIEW[row.judgment]
          return (
            <li className={`lp-short-item is-${view.tone}`} key={row.code}>
              <span aria-hidden="true" className="lp-short-item__mark"><view.icon size={14} strokeWidth={3} /></span>
              <div className="lp-short-item__body">
                <p className="lp-short-item__criterion">{row.text}</p>
                <p className="lp-short-item__verdict">{row.required === false ? `${view.label} · Mục phụ` : view.label}</p>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
