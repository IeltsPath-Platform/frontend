import { AlertTriangle, BookOpen, ChevronRight } from 'lucide-react'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { AdminError } from '../../components/AdminState'
import { AdminModal } from '../../components/AdminLayer'
import { KIND_OPTIONS } from '../lib/knowledgePointForm'
import { SKILL_LABEL, skillOf } from '../lib/skills'
import { CEFR_LEVELS, treeNodeSchema, type TreeNode } from '../types'

export interface NodeDetailDialogProps {
  node: TreeNode
  courseLabel: string | null
  isolated: boolean
  missingMetadata: boolean
  /** Opened from the org chart popup, so it sits above it. */
  stacked: boolean
  onSelect: (id: string) => void
  onClose: () => void
}

/**
 * Why a link is the wrong way round, or null when it is fine: what is taught first may not sit at a higher CEFR level than
 * what needs it. Points without a level, or no longer in use, are left alone, as the server's own check does.
 */
function levelProblem(node: TreeNode, other: TreeNode, direction: 'PREREQUISITES' | 'DEPENDENTS') {
  if (!node.cefrLevel || !other.cefrLevel || node.status !== 'ACTIVE' || other.status !== 'ACTIVE') return null
  const gap = CEFR_LEVELS.indexOf(other.cefrLevel) - CEFR_LEVELS.indexOf(node.cefrLevel)
  if (direction === 'PREREQUISITES') return gap > 0 ? `Vượt cấp: cao hơn ${node.cefrLevel}` : null
  return gap < 0 ? `Vượt cấp: thấp hơn ${node.cefrLevel}` : null
}

/** The points on one side of a link, each a card that opens its own details. A point has a handful of them, so there is nothing to search. */
function RelatedPoints({ title, empty, node, direction, onSelect }: {
  title: string
  empty: string
  node: TreeNode
  direction: 'PREREQUISITES' | 'DEPENDENTS'
  onSelect: (id: string) => void
}) {
  const list = useContentList(`knowledge-points/${node.id}/relations`, treeNodeSchema, { q: '', direction, includeInactive: true })
  return (
    <section className="kg-related">
      <h3>{title}{list.items.length > 0 ? <span className="kg-related__count">{list.total ?? list.items.length}</span> : null}</h3>
      {list.status === 'loading' ? <p className="kg-related__empty">Đang tải…</p> : null}
      {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
      {list.status === 'success' && list.items.length === 0 ? <p className="kg-related__empty">{empty}</p> : null}
      {list.items.length > 0 ? (
        <ul>
          {list.items.map((item) => {
            const problem = levelProblem(node, item, direction)
            return <li key={item.id}>
              <button className={`kg-point kg-point--${skillOf(item.skill).toLowerCase()}${problem ? ' is-wrong' : ''}`} onClick={() => onSelect(item.id)} type="button">
                <span className="kg-point__text">
                  <strong>{item.name}</strong>
                  <code>{item.code}</code>
                  {problem ? <span className="kg-point__problem"><AlertTriangle aria-hidden="true" size={13} />{problem}</span> : null}
                </span>
                {item.status === 'INACTIVE' ? <span className="adm-badge adm-badge--muted">Chưa kích hoạt</span> : null}
                {item.cefrLevel ? <span className={`adm-badge${problem ? ' adm-badge--danger' : ''}`}>{item.cefrLevel}</span> : null}
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </li>
          })}
        </ul>
      ) : null}
      {list.hasMore ? <button className="adm-btn adm-btn--small" disabled={list.loadingMore} onClick={list.loadMore} type="button">Xem thêm</button> : null}
    </section>
  )
}

/** The details of one knowledge point in a dialog: what it is, where it sits, and what comes before and after it. */
export function NodeDetailDialog({ node, courseLabel, isolated, missingMetadata, stacked, onSelect, onClose }: NodeDetailDialogProps) {
  const lessonCount = node.lessonCount ?? node.lessonIds?.length ?? 0
  const skill = skillOf(node.skill)
  return (
    <AdminModal
      badge={<span className={`adm-badge ${node.status === 'ACTIVE' ? 'adm-badge--ok' : 'adm-badge--muted'}`}>{node.status === 'ACTIVE' ? 'Đang dùng' : 'Chưa kích hoạt'}</span>}
      description={node.code}
      onClose={onClose}
      stacked={stacked}
      title={node.name}
    >
      <div className={`kg-detail kg-detail--${skill.toLowerCase()}`}>
        <ul aria-label="Phân loại" className="kg-detail__tags">
          <li className="kg-detail__skill">{SKILL_LABEL[skill]}</li>
          <li className="adm-badge">{node.cefrLevel ? `CEFR ${node.cefrLevel}` : 'Chưa có cấp CEFR'}</li>
          <li className="adm-badge">{KIND_OPTIONS.find((option) => option.value === node.kind)?.label ?? node.kind}</li>
          {isolated ? <li className="adm-badge adm-badge--warn">Chưa nối</li> : null}
          {node.levelViolation ? <li className="adm-badge adm-badge--danger">Tiên quyết vượt cấp</li> : null}
          {missingMetadata ? <li className="adm-badge adm-badge--danger">Thiếu CEFR hoặc khả năng đạt được</li> : null}
        </ul>

        <section className="kg-detail__goal">
          <h3>Khả năng đạt được</h3>
          <p>{node.canDo || 'Chưa có.'}</p>
        </section>

        {node.scopeIn || node.scopeOut ? (
          <dl className="adm-details">
            {node.scopeIn ? <div className="adm-details__row"><dt>Trong phạm vi</dt><dd>{node.scopeIn}</dd></div> : null}
            {node.scopeOut ? <div className="adm-details__row"><dt>Ngoài phạm vi</dt><dd>{node.scopeOut}</dd></div> : null}
          </dl>
        ) : null}

        <p className="kg-detail__place">
          <BookOpen aria-hidden="true" size={16} />
          <span>{courseLabel ?? 'Không thuộc khóa nào'}</span>
          <span aria-hidden="true">·</span>
          <span>{lessonCount > 0 ? `${lessonCount} bài học liên kết` : 'Chưa gắn bài học'}</span>
        </p>

        <div className="kg-detail__links">
          <RelatedPoints direction="PREREQUISITES" empty="Không cần học điểm nào trước." node={node} onSelect={onSelect} title="Cần học trước" />
          <RelatedPoints direction="DEPENDENTS" empty="Chưa có điểm nào học tiếp." node={node} onSelect={onSelect} title="Học tiếp sau đó" />
        </div>
      </div>
    </AdminModal>
  )
}
