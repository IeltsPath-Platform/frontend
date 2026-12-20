import { useState } from 'react'
import { Coins } from 'lucide-react'
import { useToast } from '@/components/toast/toastContext'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminDrawer } from '@/features/admin/components/AdminLayer'
import { AdminRowMenu } from '@/features/admin/components/AdminRowMenu'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { pointSearch, type Learner } from '../api/pointApi'
import { CursorListState } from '../shared/CursorListState'
import { usePointCursor } from '../shared/usePointCursor'
import { AdjustPointsForm } from './AdjustPointsForm'

/** The sales manager finds a learner with the search box, then adds or removes their points. */
export function AdjustPointsPage() {
  const q = useDebouncedAdminSearch()
  const learners = usePointCursor(`point-learners:${q}`, (cursor, signal) => pointSearch.learners(q, cursor, signal))
  const [chosen, setChosen] = useState<Learner | null>(null)
  const { toast } = useToast()

  return (
    <AdminPage title="Điều chỉnh điểm">
      <CursorListState label="Đang tải học viên" list={learners} noun="học viên" resetKey={q}>
        {(rows) => (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <caption className="adm-sr-only">Danh sách học viên</caption>
              <thead>
                <tr>
                  <th className="adm-stt" scope="col">STT</th>
                  <th scope="col">Email</th>
                  <th scope="col">Họ tên</th>
                  <th className="adm-col-actions" scope="col">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((learner, index) => (
                  <tr key={learner.id}>
                    <td className="adm-stt">{index + 1}</td>
                    <td>{learner.email}</td>
                    <td>{learner.fullName || '—'}</td>
                    <td className="adm-col-actions">
                      {/* A deleted account is an anonymous record: its points are left as they are. */}
                      {learner.status === 'DELETED' ? <span className="adm-badge adm-badge--muted">Đã xóa</span> : (
                        <AdminRowMenu
                          items={[{ key: 'adjust', label: 'Điều chỉnh điểm', icon: <Coins aria-hidden="true" size={16} />, onSelect: () => setChosen(learner) }]}
                          label={`Hành động của ${learner.email}`}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CursorListState>

      {chosen ? (
        <AdminDrawer description={chosen.email} onClose={() => setChosen(null)} title="Điều chỉnh điểm">
          {(close) => <AdjustPointsForm onCancel={close} onDone={(message) => { toast({ title: 'Thành công', description: message, tone: 'success' }); close() }} user={chosen} />}
        </AdminDrawer>
      ) : null}
    </AdminPage>
  )
}
