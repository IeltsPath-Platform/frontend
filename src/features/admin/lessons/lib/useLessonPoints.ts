import { useContentList } from '../../course-drafts/lib/useContentList'
import { treeNodeSchema } from '../../knowledge-graph/types'
import type { LessonEditor } from '../types'

/**
 * The saved knowledge points of the lesson in its own order, each with the words that name it. The lesson only carries
 * their ids, so the names are looked up; until they are in, a point is shown by its id.
 */
export function useLessonPoints(lesson: Pick<LessonEditor, 'knowledgePointIds' | 'knowledgePoints'>): { id: string; label: string }[] {
  const ids = lesson.knowledgePointIds
  const points = useContentList('knowledge-points', treeNodeSchema, { ids, includeInactive: true }, { enabled: ids.length > 0, size: 50 })
  return ids.map((id) => {
    const point = points.items.find((item) => item.id === id) ?? lesson.knowledgePoints.find((item) => item.id === id)
    return { id, label: point?.code && point.name ? `${point.code} · ${point.name}` : point?.name ?? point?.code ?? id }
  })
}
