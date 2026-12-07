import { useMemo, useState } from 'react'
import { AdminSwitch } from '../../components/AdminSwitch'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { fetchKnowledgeTree } from '../../knowledge-graph/api/knowledgeGraphApi'
import { useAdminResource } from '../../lib/useAdminResource'
import { AdminPage } from '../../pages/AdminPage'
import {
  MIN_PROMPTS_PER_KNOWLEDGE_POINT,
  coverageByKnowledgePoint,
  loadWritingReviewCoverage,
} from '../lib/writingReviewCoverage'
import '../packages.css'

/**
 * The standalone Writing review packages (practice sets that belong to no lesson) by knowledge point: how many short
 * writing prompts each point has, and a warning on the points that have fewer than the minimum.
 */
export function WritingReviewSetsPage() {
  const coverage = useAdminResource('writing-review-coverage', loadWritingReviewCoverage)
  const knowledge = useAdminResource('writing-review-knowledge', (signal) => fetchKnowledgeTree({}, signal))
  const [onlyShort, setOnlyShort] = useState(false)

  const known = useMemo(() => new Map(
    (knowledge.data?.nodes ?? []).filter((node) => node.skill === 'WRITING' && node.status === 'ACTIVE').map((node) => [node.code, node.name] as const),
  ), [knowledge.data])
  const rows = useMemo(() => coverageByKnowledgePoint(coverage.data?.prompts ?? [], known), [coverage.data, known])
  const shortCount = rows.filter((row) => row.short).length
  const visible = onlyShort ? rows.filter((row) => row.short) : rows

  return <AdminPage title="Đề ôn Writing theo KP">
    <div className="adm-package-workspace">
      {coverage.status === 'loading' ? <AdminLoading label="Đang tải đề ôn Writing…" /> : null}
      {coverage.status === 'error' ? <AdminError message={coverage.error ?? 'Không tải được đề ôn Writing.'} onRetry={coverage.reload} /> : null}
      {knowledge.status === 'error' ? <p className="adm-muted" role="status">Không tải được tên knowledge point, chỉ hiện mã.</p> : null}
      {coverage.status === 'success' && coverage.data ? <>
        <p className="adm-pkg-counts" aria-live="polite">
          {coverage.data.packageCount} gói ôn · {coverage.data.prompts.length} đề viết ngắn · {shortCount} KP dưới {MIN_PROMPTS_PER_KNOWLEDGE_POINT} đề
          {coverage.data.unpublishedCount > 0 ? ` · ${coverage.data.unpublishedCount} gói chưa xuất bản (chưa tính)` : ''}
        </p>
        <AdminSwitch checked={onlyShort} onChange={setOnlyShort}>{`Chỉ hiện KP dưới ${MIN_PROMPTS_PER_KNOWLEDGE_POINT} đề`}</AdminSwitch>
        <div className="adm-table-wrap">
          <table aria-label="Đề ôn Writing theo KP" className="adm-table adm-table--sticky">
            <thead><tr>
              <th className="adm-stt" scope="col">STT</th><th scope="col">Knowledge point</th><th scope="col">Số đề</th><th scope="col">Gói</th><th scope="col">Cảnh báo</th>
            </tr></thead>
            <tbody>
              {visible.map((row, index) => <tr key={row.code}>
                <td className="adm-stt">{index + 1}</td>
                <td>{row.code}{row.name ? ` · ${row.name}` : ''}</td>
                <td>{row.promptCount}</td>
                <td>{row.packageCodes.length > 0 ? row.packageCodes.join(', ') : '—'}</td>
                <td>{row.short ? <span className="adm-badge adm-badge--warn">{`Dưới ${MIN_PROMPTS_PER_KNOWLEDGE_POINT} đề`}</span> : '—'}</td>
              </tr>)}
              {visible.length === 0 ? <tr><td className="adm-kp-table__empty" colSpan={5}>Chưa có knowledge point nào.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </> : null}
    </div>
  </AdminPage>
}
