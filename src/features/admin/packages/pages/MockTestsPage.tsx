import { ContentListFooter } from '../../course-drafts/components/ContentListFooter'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { useState } from 'react'
import { AdminDrawer } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { AdminPage } from '../../pages/AdminPage'
import { PackageCreateForm } from '../components/PackageCreateForm'
import { PackageInfoDrawer } from '../components/PackageInfoDrawer'
import { PackageTestTable } from '../components/PackageTestTable'
import { PACKAGE_STATUS_LABEL } from '../lib/packageLabels'
import { useTestCatalog } from '../lib/useTestCatalog'
import { PackageEditorDrawer } from './PackageEditorPage'
import type { PackageListItem } from '../types'
import '../packages.css'
import '../test-catalog.css'

/** The full exam in the order learners sit it, with the usual clock of each skill; the clock itself is set on each skill's first section. */
const EXAM_PLAN = [
  { skill: 'Nghe', minutes: 30 },
  { skill: 'Đọc', minutes: 60 },
  { skill: 'Viết', minutes: 60 },
  { skill: 'Nói', minutes: 14 },
] as const

/** The mock tests: four skills in exam order, one clock per skill. Premium-tagged tests are open to Premium learners only. */
export function MockTestsPage() {
  const query = useDebouncedAdminSearch()

  const [status, setStatus] = useState('')
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState<PackageListItem | null>(null)
  const catalog = useTestCatalog('MOCK_TEST', {
    title: 'Ẩn đề thi thử?',
    confirmLabel: 'Ẩn',
    message: (pkg) => `Học viên sẽ không còn được chọn “${pkg.title}” để thi thử. Lượt đã thi vẫn được giữ.`,
  }, { q: query, status })
  const visible = catalog.rows

  return <AdminPage title="Thư viện đề thi thử" subtitle="Đề thi thử đủ bốn kỹ năng, thi liền mạch theo thứ tự Nghe, Đọc, Viết, Nói. Gắn nhãn Premium để chỉ Premium được thi." actions={<button className="adm-btn adm-btn--primary" type="button" onClick={() => setCreating(true)}>Tạo đề thi thử</button>}>
    <div className="adm-package-workspace">
      {catalog.confirmDialog}
      {catalog.summary.status === 'error' ? <AdminError message={catalog.summary.error!} onRetry={catalog.summary.reload} /> : null}
      <p className="adm-muted">Thời gian làm bài thường dùng: {EXAM_PLAN.map((item) => `${item.skill} ${item.minutes} phút`).join(', ')}. Đặt thời gian ở phần đầu tiên của mỗi kỹ năng; các phần sau của cùng kỹ năng dùng chung thời gian đó.</p>
      {catalog.tests.status === 'loading' && catalog.tests.data == null ? <AdminLoading label="Đang tải đề thi thử…" /> : null}
      {catalog.tests.status === 'error' ? <AdminError message={catalog.tests.error ?? 'Không tải được đề thi thử.'} onRetry={catalog.tests.reload} /> : null}
      {catalog.tests.data != null ? (
        <section aria-label="Bộ lọc đề thi thử" className="adm-filters">
          <label className="adm-field"><span>Trạng thái</span><select className="adm-select" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả</option>{Object.entries(PACKAGE_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        </section>
      ) : null}
      {catalog.tests.status === 'success' && catalog.rows.length === 0 ? <AdminEmpty title="Chưa có đề thi thử nào">Bấm “Tạo đề thi thử” để bắt đầu.</AdminEmpty> : null}
      {catalog.rows.length > 0 ? (
        <PackageTestTable kind="mock" rows={visible} sourceNames={new Map()} busy={catalog.busy} actions={{
          onOpen: (pkg) => catalog.openEditor(pkg.id),
          onEdit: setEditing,
          onToggleVisibility: (pkg) => void catalog.toggleVisibility(pkg),
        }} />
      ) : null}
      <ContentListFooter list={catalog.tests} noun="đề" />
      {creating ? <AdminDrawer title="Tạo đề thi thử" onClose={() => setCreating(false)}>
        {(close) => <PackageCreateForm fixedType="MOCK_TEST" onCancel={close} onCreated={(packageId) => { setCreating(false); catalog.openEditor(packageId) }} />}
      </AdminDrawer> : null}
      {catalog.editingId ? <PackageEditorDrawer packageId={catalog.editingId} onClose={catalog.closeEditor} /> : null}
      {editing ? <AdminDrawer title="Sửa thông tin đề" description={editing.code} onClose={() => setEditing(null)}>
        {(close) => <PackageInfoDrawer pkg={editing} sources={[]} onSaved={catalog.tests.reload} onClose={close} />}
      </AdminDrawer> : null}
    </div>
  </AdminPage>
}
