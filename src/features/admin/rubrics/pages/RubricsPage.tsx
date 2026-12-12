import { useDebouncedAdminSearch } from '../../adminSearch'
import { useContentList } from '../../course-drafts/lib/useContentList'
import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { rubricVersionSchema } from '../types'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { adminErrorMessage } from '../../lib/adminErrors'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Eye, Pencil } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { AdminDrawer, AdminModal } from '../../components/AdminLayer'
import { AdminRowMenu } from '../../components/AdminRowMenu'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { useAdminResource } from '../../lib/useAdminResource'
import { AdminPage } from '../../pages/AdminPage'
import { fetchAuthorRubric } from '../api/rubricApi'
import { RubricCriteriaGrid } from '../components/RubricCriteriaGrid'
import { RubricEditor } from '../components/RubricEditor'
import { RubricView } from '../components/RubricView'
import { RubricVersionDraftAction } from '../components/RubricVersionDraftAction'
import { rubricRequest } from '../lib/rubricDraft'
import { type Rubric, type RubricRequest, type WritingTask } from '../types'
import '../rubrics.css'


function ActiveRubric({ code, version, disabled, onView, onCreate }: {
  code: string; version: number; disabled: boolean; onView: (rubric: Rubric) => void; onCreate: (body: RubricRequest) => void
}) {
  // A task has one rubric in use, so its criteria are shown straight away.
  const detail = useAdminResource('active-rubric-detail|' + code + ':' + version,
    (signal) => fetchAuthorRubric(code, version, signal))
  const rubric = detail.data
  return <section className="adm-block" aria-label={'Rubric đang dùng ' + code}>
    <header className="rb-head">
      <div className="rb-head__text"><h2 className="rb-title">{code} · Phiên bản {version}</h2><span className="adm-badge adm-badge--ok">Đang dùng</span></div>
      {rubric ? <div className="rb-head__actions">
        <button className="adm-btn" type="button" onClick={() => onView(rubric)}><Eye aria-hidden="true" size={16} />Xem chi tiết</button>
        <RubricVersionDraftAction rubric={rubric} disabled={disabled} onCreate={onCreate} />
      </div> : null}
    </header>
    {detail.status === 'loading' ? <AdminLoading /> : null}
    {detail.status === 'error' ? <AdminError message={detail.error!} onRetry={detail.reload} /> : null}
    {rubric ? <RubricCriteriaGrid rubric={rubric} /> : null}
  </section>
}

function TaskRubrics({ task }: { task: WritingTask }) {
  const { toast } = useToast()
  const q = useDebouncedAdminSearch()
  const active = useContentList('rubrics/versions', rubricVersionSchema, { task, status: 'ACTIVE', q }, { getId: (row) => row.code + ':' + row.version })
  const fail = useAdminErrorToast()
  const drafts = useContentList('rubrics', rubricVersionSchema, { task, q }, { getId: (row) => row.code + ':' + row.version })

  const [editing, setEditing] = useState<{ body: RubricRequest; persisted: boolean } | null>(null)
  const [viewing, setViewing] = useState<Rubric | null>(null)
  function reload() { active.reload(); drafts.reload() }
  const activeRubrics = active.data ?? []

  return <>
    {active.status !== 'success' || activeRubrics.length === 0 ? (
      <section aria-label="Đang dùng" className="adm-block">
        <h2 className="rb-title">Đang dùng</h2>
        {active.status === 'loading' ? <AdminLoading label="Đang tải rubric đang dùng…" /> : null}
        {active.status === 'error' ? <AdminError message={active.error!} onRetry={active.reload} /> : null}
        {active.status === 'success' ? <p className="adm-muted">Chưa có rubric đang dùng cho Task này.</p> : null}
      </section>
    ) : null}

    {activeRubrics.map((rubric) => <ActiveRubric key={rubric.code + ':' + rubric.version}
      code={rubric.code} version={rubric.version} disabled={!!editing}
      onView={setViewing} onCreate={(body) => setEditing({ body, persisted: false })} />)}
    {active.hasMore || active.moreError ? <ContentListFooter list={active} noun="rubric đang dùng" /> : null}

    <section aria-label="Bản nháp" className="adm-block">
      <h2 className="rb-title">Bản nháp<span className="rb-count">{drafts.total ?? 0}</span></h2>
      {drafts.status === 'loading' ? <AdminLoading label="Đang tải bản nháp…" /> : null}
      {drafts.status === 'error' ? <AdminError message={drafts.error!} onRetry={drafts.reload} /> : null}
      {drafts.status === 'success' ? (
        <div className="adm-table-wrap rb-drafts">
          <table aria-label="Bản nháp" className="adm-table">
            <thead>
              <tr>
                <th className="adm-stt" scope="col">STT</th>
                <th scope="col">Rubric</th>
                <th scope="col">Phiên bản</th>
                <th scope="col">Tiêu chí</th>
                <th className="adm-col-actions" scope="col">Hành động</th>
              </tr>
            </thead>
            <tbody>
              {!drafts.data?.length ? <tr><td className="adm-muted rb-empty" colSpan={5}>Chưa có bản nháp nào.</td></tr> : drafts.data.map((rubric, index) => (
                <tr key={`${rubric.code}-${rubric.version}`}>
                  <td className="adm-stt">{index + 1}</td>
                  <td><code>{rubric.code}</code></td>
                  <td>Bản nháp {rubric.version}</td>
                  <td>{rubric.criterionCount ?? 0} tiêu chí · {rubric.exampleCount ?? 0} bài mẫu</td>
                  <td className="adm-col-actions">
                    <AdminRowMenu disabled={!!editing} label={`Hành động của bản nháp ${rubric.version}`} items={[
                      { key: 'edit', label: 'Sửa bản nháp', ariaLabel: `Sửa bản nháp ${rubric.version}`, icon: <Pencil aria-hidden="true" size={16} />, onSelect: () => { void fetchAuthorRubric(rubric.code, rubric.version).then((detail) => setEditing({ body: rubricRequest(detail), persisted: true })).catch((error) => fail(adminErrorMessage(error))) } },
                    ]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {drafts.hasMore || drafts.moreError ? <ContentListFooter list={drafts} noun="bản nháp" /> : null}
    </section>

    {viewing ? (
      <AdminModal badge={<span className="adm-badge adm-badge--ok">Đang dùng</span>} onClose={() => setViewing(null)} size="wide" title={`${viewing.code} · Phiên bản ${viewing.version}`}>
        {() => <RubricView rubric={viewing} />}
      </AdminModal>
    ) : null}
    {editing ? <AdminDrawer title={`${editing.body.code} · Bản nháp ${editing.body.version}`} size="lg" onClose={() => setEditing(null)}>
      {(close) => <RubricEditor key={`${editing.body.code}-${editing.body.version}`} initial={editing.body} persisted={editing.persisted} onSaved={reload} onCancel={close} onActivated={() => { toast({ title: 'Thành công', description: 'Đã kích hoạt rubric.', tone: 'success' }); reload(); close() }} />}
    </AdminDrawer> : null}
  </>
}

export function RubricsPage() {
  const [params, setParams] = useSearchParams()
  const task: WritingTask = params.get('task') === 'SPEAKING' ? 'SPEAKING' : params.get('task') === 'TASK_2' ? 'TASK_2' : 'TASK_1'
  return <AdminPage plain title="Rubric chấm bài">
    <nav aria-label="Chọn kỹ năng" className="rb-seg">
      {(['TASK_1', 'TASK_2', 'SPEAKING'] as const).map((value) => (
        <button aria-pressed={task === value} className={task === value ? 'is-active' : undefined} key={value} onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.set('task', value); return next })} type="button">
          {value === 'SPEAKING' ? 'Speaking' : `Writing Task ${value === 'TASK_1' ? '1' : '2'}`}
        </button>
      ))}
    </nav>
    <TaskRubrics key={task} task={task} />
  </AdminPage>
}
