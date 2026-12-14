import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { useAuthSession } from '@/features/auth/authSession'
import { useToast } from '@/components/toast/toastContext'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { AdminSwitch } from '../../components/AdminSwitch'
import { AdminPage } from '../../pages/AdminPage'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { ContentSelect } from '../../course-drafts/components/ContentSelect'
import { activateKnowledgePoint, deactivateKnowledgePoint } from '../api/knowledgePointApi'
import { treeNodeSchema, type TreeNode } from '../types'
import { KnowledgeTable } from '../components/KnowledgeTable'
import { KnowledgePointDrawer } from '../components/KnowledgePointDrawer'
import { NodeDetailDialog } from '../components/NodeDetailDialog'
import { ChartDialog } from '../components/ChartDialog'
import { buildChartModel } from '../lib/chartModel'
import '../knowledge-graph.css'

const contextSchema = z.object({ id: z.string(), from: z.string(), to: z.string(), fromNode: treeNodeSchema, toNode: treeNodeSchema })
export function KnowledgeGraphPage() {
  const { roles } = useAuthSession()
  const canWrite = roles.includes('CONTENT_AUTHOR')
  const q = useDebouncedAdminSearch()
  const [params] = useSearchParams()
  const [skill, setSkill] = useState(params.get('skill') ?? '')
  const [courseId, setCourseId] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [flagged, setFlagged] = useState(params.get('flagged') === '1')
  const [selectedId, setSelectedId] = useState<string | null>(params.get('kp'))
  const [editing, setEditing] = useState<TreeNode | 'new' | null>(null)
  const [chart, setChart] = useState<string | null>(null)
  const list = useContentList('knowledge-points', treeNodeSchema, { q, skill, courseId, includeInactive: canWrite && includeInactive, flagged })
  const selected = useContentList('knowledge-points', treeNodeSchema, { ids: selectedId, includeInactive: canWrite && includeInactive }, { enabled: !!selectedId, size: 1 })
  // Context follows a bounded visible group. Further relations are explicitly loaded in the detail dialog.
  const contextIds = list.items.slice(-50).map((row) => row.id)
  const context = useContentList('knowledge-points/context', contextSchema, { knowledgePointIds: contextIds, includeInactive: canWrite && includeInactive }, { enabled: contextIds.length > 0 })
  const { toast } = useToast()
  const fail = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const refresh = () => { list.reload(); context.reload(); selected.reload() }
  async function toggle(node: TreeNode) {
    if (node.status === 'ACTIVE' && !(await confirm({ title: 'Ngừng dùng điểm kiến thức?', message: `${node.code} sẽ không còn hiện cho học viên và khi soạn bài.`, confirmLabel: 'Ngừng dùng', tone: 'danger' }))) return
    try {
      await (node.status === 'ACTIVE' ? deactivateKnowledgePoint(node.id) : activateKnowledgePoint(node.id))
      toast({ title: 'Thành công', description: 'Đã cập nhật điểm kiến thức.', tone: 'success' }); refresh()
    } catch (error) { fail(adminErrorMessage(error)) }
  }
  const actions = { onView: setSelectedId, ...(canWrite ? { onEdit: setEditing, onToggleStatus: (node: TreeNode) => void toggle(node) } : {}) }
  const isolated = new Set(list.items.filter((node) => node.relationCount === 0).map((node) => node.id))
  const missing = new Set(list.items.filter((node) => node.missingMetadata).map((node) => node.id))
  const charts = useMemo(() => {
    const nodes = new Map(list.items.map((node) => [node.id, node]))
    for (const edge of context.items) { nodes.set(edge.from, nodes.get(edge.from) ?? edge.fromNode); nodes.set(edge.to, nodes.get(edge.to) ?? edge.toNode) }
    return buildChartModel([...nodes.values()], context.items)
  }, [list.items, context.items])
  const section = charts.sections.find((item) => item.skill === chart)
  const node = selected.items[0]
  return <AdminPage plain title="Cây tri thức" actions={<><button className="adm-btn" onClick={refresh}>Tải lại</button>{canWrite ? <button className="adm-btn adm-btn--primary" onClick={() => setEditing('new')}>Tạo điểm kiến thức</button> : null}</>}>
    <section className="adm-block"><div className="adm-filters">
      <label className="adm-field"><span>Kỹ năng</span><select className="adm-select" value={skill} onChange={(event) => setSkill(event.target.value)}><option value="">Tất cả kỹ năng</option>{['LISTENING','READING','WRITING','SPEAKING','ALL'].map((value) => <option key={value}>{value}</option>)}</select></label>
      <ContentSelect resource="courses" label="Khóa học" value={courseId} onChange={setCourseId} />
      {canWrite ? <AdminSwitch checked={includeInactive} onChange={setIncludeInactive}>Hiện KP chưa kích hoạt</AdminSwitch> : null}
      <AdminSwitch checked={flagged} onChange={setFlagged}>Chỉ KP có cảnh báo</AdminSwitch>
    </div></section>
    {list.status === 'loading' ? <AdminLoading label="Đang tải cây tri thức…" /> : null}
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
    {list.status === 'success' && list.items.length === 0 ? <AdminEmpty title="Không có điểm kiến thức phù hợp" /> : null}
    <section className="adm-block"><KnowledgeTable nodes={list.items} selectedId={selectedId} isolated={isolated} missing={missing} actions={actions} />
      <ContentListFooter list={list} noun="điểm kiến thức" />
    </section>
    <section className="adm-block"><h2>Quan hệ đã tải</h2>
      {charts.sections.map((item) => <button key={item.skill} className="adm-btn" onClick={() => setChart(item.skill)}>Sơ đồ {item.label}</button>)}
      {context.status === 'error' ? <AdminError message={context.error!} onRetry={context.reload} /> : null}
      <ul>{context.items.map((edge) => <li key={edge.id}><button className="kg-link" type="button" onClick={() => setSelectedId(edge.from)}>{edge.fromNode.code}</button>{' → '}<button className="kg-link" type="button" onClick={() => setSelectedId(edge.to)}>{edge.toNode.code}</button></li>)}</ul>
      <ContentListFooter list={context} noun="quan hệ" />
    </section>
    {selected.status === 'error' ? <AdminError message={selected.error!} onRetry={selected.reload} /> : null}
    {selectedId && node ? <NodeDetailDialog node={node} prerequisites={[]} dependents={[]} courseLabel={node.courseName ?? null} isolated={node.relationCount === 0} missingMetadata={node.missingMetadata ?? false} stacked={!!section} onSelect={setSelectedId} onClose={() => setSelectedId(null)} /> : null}
    {editing ? <KnowledgePointDrawer node={editing === 'new' ? null : editing} topics={[]} onClose={() => setEditing(null)} onSaved={refresh} /> : null}
    {section ? <ChartDialog section={section} selectedId={selectedId} onSelect={setSelectedId} onClose={() => setChart(null)} isDimmed={() => false} warnings={new Map()} /> : null}
    {confirmDialog}
  </AdminPage>
}
