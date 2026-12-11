import { useEffect } from 'react'
import { KnowledgeSelectField } from '../../components/KnowledgeSelectField'
import { z } from 'zod'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { treeNodeSchema } from '../../knowledge-graph/types'
import { CEFR_LEVELS, type CefrLevel } from '../../knowledge-graph/types'
import { missingPrerequisites, prerequisiteSelection } from '../lib/knowledge-prerequisites'

const rank = (level: CefrLevel | null | undefined) => (level ? CEFR_LEVELS.indexOf(level) : -1)
const contextSchema = z.object({ id: z.string(), from: z.string(), to: z.string(), fromNode: treeNodeSchema, toNode: treeNodeSchema })

/**
 * The knowledge points a lesson, or one of its blocks, teaches. Every active point is on offer, highest level first,
 * and a point without a level is listed apart so it can still be chosen.
 */
export function LessonKnowledgeField({ title, value, onChange, skill, disabled, limit = 50, warnMissingPrerequisites = false }: {
  title: string
  value: readonly string[]
  onChange: (next: string[]) => void
  /** The skill of the topic the lesson is in: the picker opens on its points. */
  skill?: string | null
  disabled?: boolean
  limit?: number
  /** Shows direct prerequisite points missing from lesson-level selection. */
  warnMissingPrerequisites?: boolean
}) {
  const selected = useContentList('knowledge-points', treeNodeSchema, { ids: value, includeInactive: true }, { enabled: value.length > 0, size: 50 })
  const context = useContentList('knowledge-points/context', contextSchema, { knowledgePointIds: value, includeInactive: true }, { enabled: warnMissingPrerequisites && value.length > 0, size: 50 })
  // The warning is only right once every relation is in, so the remaining pages are fetched without waiting for a click.
  const { hasMore, loadingMore, moreError, loadMore } = context
  useEffect(() => {
    if (warnMissingPrerequisites && hasMore && !loadingMore && !moreError) loadMore()
  }, [warnMissingPrerequisites, hasMore, loadingMore, moreError, loadMore])
  const nodes = [...new Map([...selected.items, ...context.items.flatMap((edge) => [edge.fromNode, edge.toNode])].map((point) => [point.id, point])).values()]
  const knowledge = { ...selected, data: selected.data ? { nodes, edges: context.items } : null }

  const offered = [...(knowledge.data?.nodes ?? [])].sort((left, right) => rank(right.cefrLevel) - rank(left.cefrLevel) || left.code.localeCompare(right.code))
  const groups = warnMissingPrerequisites && knowledge.status === 'success'
    ? missingPrerequisites(value, knowledge.data?.edges ?? [], offered)
    : []
  const shownGroups = groups.slice(0, 3)
  const shownPrerequisiteIds = new Set(shownGroups.flatMap((group) => group.missing.map((point) => point.id)))
  const otherPrerequisiteCount = new Set(groups.flatMap((group) => group.missing.map((point) => point.id)))
    .size - shownPrerequisiteIds.size

  return <>
    <KnowledgeSelectField disabled={disabled} knowledge={knowledge} offered={offered} onChange={onChange} skill={skill} scope="Tìm trong các điểm kiến thức đang hoạt động" title={title} value={value} limit={limit} />
    {warnMissingPrerequisites && value.length > 0 ? <>
      {context.status === 'loading' ? <AdminLoading label="Đang kiểm tra tiên quyết…" /> : null}
      {context.status === 'error' ? <AdminError message={context.error!} onRetry={context.reload} /> : null}
      {context.moreError ? <AdminError message={context.moreError} onRetry={context.retryMore} /> : null}
    </> : null}
    {groups.length > 0 ? <div className="adm-alert ls-kp-prerequisites" role="note">
      <p>Thiếu điểm kiến thức tiên quyết:</p>
      <ul>{shownGroups.map(({ point, missing }) => <li key={point.id}>
        <code title={point.name}>{point.code}</code> cần {missing.map((prerequisite, index) => <span key={prerequisite.id}>
          {index > 0 ? ', ' : ''}<code title={prerequisite.name}>{prerequisite.code}</code>
        </span>)}
      </li>)}</ul>
      {groups.length > shownGroups.length || otherPrerequisiteCount > 0 ? <span>và {otherPrerequisiteCount || groups.length - shownGroups.length} KP khác.</span> : null}
      <button className="adm-btn adm-btn--small" disabled={disabled || value.length >= 50} onClick={() => onChange(prerequisiteSelection(value, groups))} type="button">Thêm tiên quyết</button>
    </div> : null}
  </>
}
