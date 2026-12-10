import { useState } from 'react'
import { useToast } from '@/components/toast/toastContext'
import { useAdminSearch } from '@/features/admin/adminSearch'
import { AdminModal } from '@/features/admin/components/AdminLayer'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { managerApi, type Learner } from '../api/pointApi'
import { AsyncBlock } from '../shared/AsyncBlock'
import { Pager } from '../shared/Pager'
import { usePage } from '../shared/paging'
import { AdjustPointsForm } from './AdjustPointsForm'

const PAGE_SIZE = 10

/** The sales manager finds a learner with the search box, then adds or removes their points. */
export function AdjustPointsPage() {
  const search = useAdminSearch().query.trim()
  const [pageNumber, setPageNumber] = usePage(search)
  const learners = useAdminResource(`point-learners:${search}:${pageNumber}`, (signal) => managerApi.learners(
    { search, page: pageNumber - 1, size: PAGE_SIZE }, signal))
  const [chosen, setChosen] = useState<Learner | null>(null)
  const { toast } = useToast()

  return (
    <>
      <section className="adm-titlebar">
        <div>
          <h1>Điều chỉnh điểm</h1>
          <p>Tìm học viên theo email hoặc họ tên bằng ô tìm kiếm phía trên.</p>
        </div>
      </section>

      <section aria-label="Học viên" className="adm-card">
        <AsyncBlock label="Đang tải học viên" resource={learners}>
          {(page) => (
            page.content.length === 0 ? (
              <div className="adm-state"><p>Không tìm thấy học viên nào.</p></div>
            ) : (
              <>
                <div className="adm-table-wrap">
                  <table className="adm-table">
                    <caption className="adm-sr-only">Danh sách học viên</caption>
                    <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Email</th><th scope="col">Họ tên</th><th className="adm-col-actions" scope="col">Hành động</th></tr></thead>
                    <tbody>{page.content.map((learner, index) => (
                      <tr key={learner.id}>
                        <td className="adm-stt">{(pageNumber - 1) * PAGE_SIZE + index + 1}</td>
                        <td>{learner.email}</td>
                        <td>{learner.fullName || '—'}</td>
                        <td className="adm-col-actions">
                          {/* A deleted account is an anonymous record: its points are left as they are. */}
                          {learner.status === 'DELETED' ? <span className="adm-muted">Đã xóa</span> : (
                            <button aria-label={`Điều chỉnh điểm của ${learner.email}`} className="adm-btn adm-btn--small" onClick={() => setChosen(learner)} type="button">Điều chỉnh điểm</button>
                          )}
                        </td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
                <Pager
                  onPage={setPageNumber}
                  page={pageNumber}
                  pageCount={Math.max(1, page.totalPages)}
                  shown={page.content.length}
                  total={page.totalElements}
                />
              </>
            )
          )}
        </AsyncBlock>
      </section>

      {chosen ? (
        <AdminModal description={chosen.email} onClose={() => setChosen(null)} title="Điều chỉnh điểm">
          {(close) => <AdjustPointsForm onCancel={close} onDone={(message) => { toast({ title: 'Thành công', description: message, tone: 'success' }); close() }} user={chosen} />}
        </AdminModal>
      ) : null}
    </>
  )
}
