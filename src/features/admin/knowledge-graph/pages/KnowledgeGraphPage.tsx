import { useMemo, useState } from 'react'
import { Network } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useAuthSession } from '@/features/auth/authSession'
import { useToast } from '@/components/toast/toastContext'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { AdminSwitch } from '../../components/AdminSwitch'
import { AdminPage } from '../../pages/AdminPage'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useAdminResource } from '../../lib/useAdminResource'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { ContentSelect } from '../../course-drafts/components/ContentSelect'
import { fetchKnowledgeTree } from '../api/knowledgeGraphApi'
import { activateKnowledgePoint, deactivateKnowledgePoint } from '../api/knowledgePointApi'
import { treeNodeSchema, type TreeNode } from '../types'
import { KnowledgeTable } from '../components/KnowledgeTable'
import { KnowledgePointDrawer } from '../components/KnowledgePointDrawer'
import { NodeDetailDialog } from '../components/NodeDetailDialog'
import { ChartDialog } from '../components/ChartDialog'
import { buildChartModel } from '../lib/chartModel'
import '../knowledge-graph.css'

/** What the list can be narrowed to: any warning at all, or one kind of it. The overview links here with `?issue=`. */
const WARNINGS = [
  { value: 'ANY', label: 'Có cảnh báo' },
  { value: 'MISSING_METADATA', label: 'Thiếu CEFR hoặc khả năng đạt được' },
  { value: 'ISOLATED', label: 'Chưa nối với KP nào' },
  { value: 'LEVEL_VIOLATION', label: 'Tiên quyết vượt cấp' },
  { value: 'NO_QUESTION', label: 'Chưa có câu hỏi' },
] as const

export function KnowledgeGraphPage() {
  const { roles } = useAuthSession()
  const canWrite = roles.includes('CONTENT_AUTHOR')
  const q = useDebouncedAdminSearch()
  const [params] = useSearchParams()
  const [skill, setSkill] = useState(params.get('skill') ?? '')
  const [courseId, setCourseId] = useState('')
  const [includeInactive, setIncludeInactive] = useState(false)
  const [warning, setWarning] = useState<string>(() => {
    const issue = params.get('issue')
    return WARNINGS.some((item) => item.value === issue) ? issue! : params.get('flagged') === '1' ? 'ANY' : ''
  })
  const [selectedId, setSelectedId] = useState<string | null>(params.get('kp'))
  const [editing, setEditing] = useState<TreeNode | 'new' | null>(null)
  const [chart, setChart] = useState<string | null>(null)
  const list = useContentList('knowledge-points', treeNodeSchema, { q, skill, courseId, includeInactive: canWrite && includeInactive, flagged: warning === 'ANY', issue: warning === 'ANY' ? '' : warning })
  const selected = useContentList('knowledge-points', treeNodeSchema, { ids: selectedId, includeInactive: canWrite && includeInactive }, { enabled: !!selectedId, size: 1 })
  // The charts draw the whole tree, not only the rows scrolled into view: a goal needs every point beneath it.
  const withInactive = canWrite && includeInactive
  const tree = useAdminResource(`knowledge-tree|${courseId}|${withInactive}`, (signal) => fetchKnowledgeTree({ courseId, includeInactive: withInactive }, signal))
  const { toast } = useToast()
  const fail = useAdminErrorToast()
  const { confirm, confirmDialog } = useAdminConfirm()
  const refresh = () => { list.reload(); selected.reload(); tree.refresh() }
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
  const charts = useMemo(() => (tree.data ? buildChartModel(tree.data.nodes, tree.data.edges).sections : [])
    .filter((item) => !skill || item.skill === skill), [tree.data, skill])
  const section = charts.find((item) => item.skill === chart)
  const node = selected.items[0]
  return <AdminPage plain title="Cây tri thức" actions={<><button className="adm-btn" onClick={refresh}>Tải lại</button>{canWrite ? <button className="adm-btn adm-btn--primary" onClick={() => setEditing('new')}>Tạo điểm kiến thức</button> : null}</>}>
    <section className="adm-block"><div className="adm-filters">
      <label className="adm-field"><span>Kỹ năng</span><select className="adm-select" value={skill} onChange={(event) => setSkill(event.target.value)}><option value="">Tất cả kỹ năng</option>{['LISTENING','READING','WRITING','SPEAKING','ALL'].map((value) => <option key={value}>{value}</option>)}</select></label>
      <ContentSelect resource="courses" label="Khóa học" value={courseId} onChange={setCourseId} />
      <label className="adm-field"><span>Cảnh báo</span><select className="adm-select" value={warning} onChange={(event) => setWarning(event.target.value)}><option value="">Tất cả KP</option>{WARNINGS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      {canWrite ? <AdminSwitch checked={includeInactive} onChange={setIncludeInactive}>Hiện KP chưa kích hoạt</AdminSwitch> : null}
    </div>
      {tree.status === 'error' ? <AdminError message={tree.error!} onRetry={tree.reload} /> : null}
      {charts.length > 0 ? <div className="kg-open-charts">
        {charts.map((item) => <button key={item.skill} className="adm-btn" onClick={() => setChart(item.skill)} type="button"><Network aria-hidden="true" size={16} />Sơ đồ {item.label}</button>)}
      </div> : null}
    </section>
    {list.status === 'loading' ? <AdminLoading label="Đang tải cây tri thức…" /> : null}
    {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
    {list.status === 'success' && list.items.length === 0 ? <AdminEmpty title="Không có điểm kiến thức phù hợp" /> : null}
    <section className="adm-block"><KnowledgeTable nodes={list.items} selectedId={selectedId} isolated={isolated} missing={missing} actions={actions} />
      <ContentListFooter list={list} noun="điểm kiến thức" />
    </section>
    {selected.status === 'error' ? <AdminError message={selected.error!} onRetry={selected.reload} /> : null}
    {selectedId && node ? <NodeDetailDialog node={node} courseLabel={node.courseName ?? null} isolated={node.relationCount === 0} missingMetadata={node.missingMetadata ?? false} stacked={!!section} onSelect={setSelectedId} onClose={() => setSelectedId(null)} /> : null}
    {editing ? <KnowledgePointDrawer node={editing === 'new' ? null : editing} topics={[]} onClose={() => setEditing(null)} onSaved={refresh} /> : null}
    {section ? <ChartDialog section={section} selectedId={selectedId} onSelect={setSelectedId} onClose={() => setChart(null)} isDimmed={() => false} warnings={new Map()} /> : null}
    {confirmDialog}
  </AdminPage>
}
