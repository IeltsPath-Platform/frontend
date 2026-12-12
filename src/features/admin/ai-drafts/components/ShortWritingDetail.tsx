import { shortWritingSummary } from '../lib/aiDraftLabels'
import type { ChecklistKnowledgePoint } from '../../questions/components/ShortChecklistEditor'
import type { QuestionDraftItem } from '../types'

/** Everything of a generated writing task besides its stem: limits, chart data, checklist, hint and model answer. */
export function ShortWritingDetail({ item, points }: { item: QuestionDraftItem; points: readonly ChecklistKnowledgePoint[] }) {
  if (item.answerSpec.type !== 'ESSAY') return null
  const { chartFacts, checklist } = item.answerSpec
  const names = new Map(points.map((point) => [point.code, point.name]))
  return <div className="sw">
    <p className="sw-meta"><span className="adm-badge">{shortWritingSummary(item.answerSpec)}</span></p>
    <div className="adm-table-wrap">
      <table aria-label="Checklist chấm bài" className="adm-table sw-checklist">
        <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Tiêu chí chấm</th><th scope="col">Điểm kiến thức</th><th scope="col">Bắt buộc</th></tr></thead>
        <tbody>
          {checklist.map((entry, index) => <tr key={entry.code}>
            <td className="adm-stt">{index + 1}</td>
            <td>{entry.criterion}</td>
            <td title={entry.knowledgePointCode}>{names.get(entry.knowledgePointCode) ?? entry.knowledgePointCode}</td>
            <td>{entry.required === false ? <span className="adm-badge adm-badge--muted">Không</span> : <span className="adm-badge adm-badge--ok">Có</span>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <div className="rv-proof">
      {chartFacts ? <Part label="Số liệu biểu đồ" text={chartFacts} /> : null}
      {item.hint ? <Part label="Gợi ý" text={item.hint} /> : null}
      <Part label="Bài mẫu" text={item.explanation} />
    </div>
  </div>
}

function Part({ label, text }: { label: string; text: string }) {
  return <div className="rv-proof__part">
    <span className="rv-proof__label">{label}</span>
    <p>{text}</p>
  </div>
}
