import { ContentSelect } from '../../course-drafts/components/ContentSelect'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { Archive, ArchiveRestore, Eye, Pencil } from 'lucide-react'
import { AdminDrawer } from '../../components/AdminLayer'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { AdminRowMenu } from '../../components/AdminRowMenu'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useCursorList } from '../../lib/useCursorList'
import { useAdminConfirm } from '../../lib/useAdminConfirm'
import { useAdminErrorToast } from '../../lib/useAdminError'
import { AdminPage } from '../../pages/AdminPage'
import { archivePackage, restorePackage, searchPackages } from '../api/packageApi'
import { PackageCreateForm } from '../components/PackageCreateForm'
import { PackageEditorDrawer } from './PackageEditorPage'
import { PackagePreviewDialog } from '../components/PackagePreviewDialog'
import { PACKAGE_STATUS_LABEL, PACKAGE_TYPE_LABEL, packageError } from '../lib/packageLabels'
import { PACKAGE_TYPES, type PackageFilters, type PackageListItem, type PackageType } from '../types'
import '../packages.css'

/** Practice, placement and mock tests are managed on their own screens; the server leaves them out of this list. */
const MANAGED_ELSEWHERE: readonly PackageType[] = ['PRACTICE_TEST', 'PLACEMENT_TEST', 'MOCK_TEST']
const CREATABLE_TYPES = PACKAGE_TYPES.filter((type) => !MANAGED_ELSEWHERE.includes(type))
const PAGE_SIZE = 25

export function PackagesPage() {
  const [search, setSearch] = useSearchParams()
  const [type, setType] = useState('')
  const [status, setStatus] = useState('')
  const [courseId, setCourseId] = useState('')
  const [topicId, setTopicId] = useState('')
  const [lessonId, setLessonId] = useState('')
  const [previewing, setPreviewing] = useState<{ id: string; title: string } | null>(null)
  const query = useDebouncedAdminSearch()
  const filters: PackageFilters = { type: type as PackageFilters['type'] || undefined, status: status as PackageFilters['status'] || undefined, courseId: courseId || undefined, topicId: topicId || undefined, lessonId: lessonId || undefined, q: query || undefined, excludeTypes: [...MANAGED_ELSEWHERE] }
  const filterKey = JSON.stringify(filters)
  const packages = useCursorList(`packages:${filterKey}`, (cursor, signal) => searchPackages({ ...filters, size: PAGE_SIZE }, cursor, signal))
  const rows = packages.items
  const creating = search.has('create')
  // The package being edited sits in the address (?package=…), so a refresh or a shared link reopens the same drawer.
  const editingId = z.guid().safeParse(search.get('package')).data
  const { confirm, confirmDialog } = useAdminConfirm()
  const fail = useAdminErrorToast()
  const [busy, setBusy] = useState(false)
  // A hidden package is no longer offered to learners; attempts they already started stay as they are.
  async function toggleArchived(pkg: PackageListItem) {
    if (busy) return
    const restoring = pkg.status === 'ARCHIVED'
    if (!restoring && !(await confirm({ title: 'Lưu trữ gói này?', message: `Học viên sẽ không còn thấy gói “${pkg.title}”. Bài đã bắt đầu vẫn làm tiếp được, và bạn có thể khôi phục sau.`, confirmLabel: 'Lưu trữ', tone: 'danger' }))) return
    setBusy(true)
    try {
      if (restoring) await restorePackage(pkg.id)
      else await archivePackage(pkg.id)
      packages.refresh()
    } catch (reason) {
      fail(packageError(reason))
    } finally {
      setBusy(false)
    }
  }
  function closeEditor() { packages.refresh(); setSearch((previous) => { const next = new URLSearchParams(previous); next.delete('package'); next.delete('version'); return next }) }
  return <AdminPage title="Đề & gói câu hỏi" subtitle="Tạo gói đề, soạn các phiên bản và xuất bản khi nội dung đã sẵn sàng." actions={<button className="adm-btn adm-btn--primary" type="button" disabled={creating} onClick={() => setSearch((previous) => { const next = new URLSearchParams(previous); next.set('create', 'PRACTICE_SET'); return next })}>Gói mới</button>}>
    <div className="adm-package-workspace">
      {creating ? <AdminDrawer title="Gói mới" onClose={() => setSearch((previous) => { const next = new URLSearchParams(previous); next.delete('create'); return next })}>
        {(close) => <PackageCreateForm initialType={search.get('create') ?? undefined} onCancel={close} onCreated={(packageId) => setSearch((previous) => { const next = new URLSearchParams(previous); next.delete('create'); next.set('package', packageId); return next })} />}
      </AdminDrawer> : null}
      <p>Đề luyện tập nằm ở <Link to="/content-author/practice-tests">Thư viện luyện đề</Link>; đề đầu vào nằm ở <Link to="/content-author/placement-tests">Đề đầu vào</Link>; đề thi thử nằm ở <Link to="/content-author/mock-tests">Đề thi thử</Link>; gói ôn Writing xem theo KP ở <Link to="/content-author/writing-review-sets">Đề ôn Writing theo KP</Link>.</p>
      <section aria-label="Bộ lọc gói" className="adm-package-form-grid">
        <label className="adm-field"><span>Loại gói</span><select className="adm-select" value={type} onChange={(event) => setType(event.target.value)}><option value="">Tất cả loại</option>{CREATABLE_TYPES.map((item) => <option key={item} value={item}>{PACKAGE_TYPE_LABEL[item]}</option>)}</select></label>
        <label className="adm-field"><span>Trạng thái gói</span><select className="adm-select" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option>{Object.entries(PACKAGE_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <ContentSelect resource="courses" label="Lọc khóa học" value={courseId} onChange={(id) => { setCourseId(id); setTopicId(''); setLessonId('') }} filters={{}} disabled={false} />
        <ContentSelect resource="topics" label="Lọc chủ đề" value={topicId} onChange={(id) => { setTopicId(id); setLessonId('') }} filters={{ courseId }} disabled={false} />
        <ContentSelect resource={'topics/' + topicId + '/lessons'} label="Lọc bài học" value={lessonId} onChange={(id) => { setLessonId(id) }} filters={{}} disabled={!topicId} />
      </section>
      {packages.status === 'loading' && rows.length === 0 ? <AdminLoading label="Đang tải gói đề…" /> : null}
      {packages.status === 'error' ? <AdminError message={packages.error!} onRetry={packages.reload} /> : null}
      {packages.status === 'success' && !rows.length ? <AdminEmpty title="Chưa có gói phù hợp">Đổi bộ lọc hoặc tạo gói mới.</AdminEmpty> : null}
      {rows.length ? <><InfiniteCount items={rows.length} noun="gói" total={packages.total} /><div className="adm-table-wrap"><table className="adm-table"><thead><tr><th className="adm-stt" scope="col">STT</th><th>Mã và tiêu đề</th><th>Loại</th><th>Truy cập</th><th>Trạng thái</th><th>Phiên bản</th><th>Cập nhật</th><th className="adm-col-actions" scope="col">Hành động</th></tr></thead><tbody>{rows.map((pkg, index) => <tr key={pkg.id}>
        <td className="adm-stt">{index + 1}</td><td><Link to={{ search: `?package=${pkg.id}` }}>{pkg.code} · {pkg.title}</Link></td><td>{PACKAGE_TYPE_LABEL[pkg.packageType]}</td><td>{pkg.accessLevel === 'FREE' ? 'Miễn phí' : 'Premium'}</td><td><span className="adm-badge">{PACKAGE_STATUS_LABEL[pkg.status]}</span></td><td>{pkg.latestVersionNumber ?? 'Chưa có'} {pkg.hasDraft ? <span className="adm-badge adm-badge--warn">Có bản nháp</span> : null}</td><td>{new Date(pkg.updatedAt).toLocaleString('vi-VN')}</td>
        <td className="adm-col-actions"><AdminRowMenu label={`Hành động của gói ${pkg.code}`} items={[
          { key: 'edit', label: 'Chỉnh sửa', ariaLabel: `Chỉnh sửa gói ${pkg.code}`, icon: <Pencil aria-hidden="true" size={16} />, onSelect: () => setSearch((previous) => { const next = new URLSearchParams(previous); next.set('package', pkg.id); return next }) },
          { key: 'detail', label: 'Chi tiết', ariaLabel: `Chi tiết gói ${pkg.code}`, icon: <Eye aria-hidden="true" size={16} />, onSelect: () => setPreviewing({ id: pkg.id, title: `${pkg.code} · ${pkg.title}` }) },
          ...(pkg.status === 'PUBLISHED' ? [{ key: 'archive', label: 'Lưu trữ', ariaLabel: `Lưu trữ gói ${pkg.code}`, icon: <Archive aria-hidden="true" size={16} />, onSelect: () => void toggleArchived(pkg) }] : []),
          ...(pkg.status === 'ARCHIVED' ? [{ key: 'restore', label: 'Khôi phục', ariaLabel: `Khôi phục gói ${pkg.code}`, icon: <ArchiveRestore aria-hidden="true" size={16} />, onSelect: () => void toggleArchived(pkg) }] : []),
        ]} /></td>
      </tr>)}</tbody></table></div></> : null}
      <InfiniteSentinel hasMore={packages.hasMore} itemCount={rows.length} loadingMore={packages.loadingMore} moreError={packages.moreError} noun="gói" onReachEnd={packages.loadMore} onRetry={packages.retryMore} resetKey={filterKey} />
      {editingId ? <PackageEditorDrawer packageId={editingId} onClose={closeEditor} /> : null}
      {confirmDialog}
      {previewing ? <PackagePreviewDialog packageId={previewing.id} title={previewing.title} onClose={() => setPreviewing(null)} /> : null}
    </div>
  </AdminPage>
}
