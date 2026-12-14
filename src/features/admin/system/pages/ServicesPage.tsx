import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { AdminEmpty, AdminError, AdminLoading } from '../../components/AdminState'
import { useDebouncedAdminSearch } from '../../adminSearch'
import { useCursorList } from '../../lib/useCursorList'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { AdminPage } from '../../pages/AdminPage'
import { searchServices } from '../api/systemAdminApi'
import type { ServiceSnapshot } from '../types'
import '../system.css'

const REFRESH_INTERVAL_MS = 30_000

function serviceLabel(serviceId: string) {
  const label = serviceId.replace(/-SERVICE$/, '').replace(/-/g, ' ').toLowerCase()
  return label.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())
}

function fastestResponse(snapshot: ServiceSnapshot['services'][number]) {
  const durations = snapshot.instances.map((instance) => instance.responseMs).filter((value): value is number => value != null)
  return durations.length ? `${Math.min(...durations)} ms` : '—'
}

function checkedTime(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

const serviceId = (row: ServiceSnapshot['services'][number]) => row.serviceId

export function ServicesPage() {
  const query = useDebouncedAdminSearch()
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('NAME_ASC')
  const key = `services:${query}:${status}:${sort}`
  const [metadata, setMetadata] = useState<{ key: string; checkedAt: string; errors: Record<string, string> } | null>(null)
  const list = useCursorList(key, async (cursor, signal) => {
    const result = await searchServices(query, status, sort, cursor, signal)
    if (cursor === null && !signal.aborted) setMetadata({ key, checkedAt: result.checkedAt, errors: result.unavailableServices })
    return result
  }, { getId: serviceId })
  const current = list.status === 'success' && metadata?.key === key ? metadata : null
  const { refresh } = list
  useEffect(() => {
    const refreshIfVisible = () => { if (document.visibilityState === 'visible') refresh() }
    const timer = window.setInterval(refreshIfVisible, REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', refreshIfVisible)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refreshIfVisible) }
  }, [refresh])

  return (
    <AdminPage
      actions={<button className="adm-btn" disabled={list.status === 'loading'} onClick={list.refresh} type="button"><RefreshCw aria-hidden="true" size={16} /> Kiểm tra lại</button>}
      subtitle={current ? `Kiểm tra lúc ${checkedTime(current.checkedAt)}` : 'Trạng thái các dịch vụ của nền tảng.'}
      title="Dịch vụ"
    >
      {list.status === 'loading' ? <AdminLoading label="Đang kiểm tra dịch vụ…" /> : null}
      {list.status === 'error' ? <AdminError message={list.error!} onRetry={list.reload} /> : null}
      {current && Object.entries(current.errors).map(([service, error]) => <AdminError key={service} message={`${service}: ${error}`} onRetry={list.refresh} />)}
      <div className="adm-filters">
        <label className="adm-field"><span>Trạng thái</span><select className="adm-select" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả</option><option value="UP">Đang hoạt động</option><option value="DOWN">Ngừng hoạt động</option><option value="UNKNOWN">Chưa xác định</option><option value="OUT_OF_SERVICE">Tạm dừng</option>
        </select></label>
        <label className="adm-field"><span>Sắp xếp</span><select className="adm-select" value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="NAME_ASC">Tên dịch vụ</option><option value="STATUS_ASC">Trạng thái</option><option value="INSTANCES_DESC">Số instance</option>
        </select></label>
      </div>
      <InfiniteCount items={list.items.length} total={list.total} noun="dịch vụ" />
      {list.status === 'success' && list.items.length === 0 ? <AdminEmpty title={current && Object.keys(current.errors).length > 0 ? 'Chưa đủ dữ liệu để xác định dịch vụ phù hợp' : 'Không có dịch vụ phù hợp'} /> : null}
      {list.status === 'success' || list.items.length > 0 ? (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <caption className="adm-sr-only">Trạng thái dịch vụ và các instance</caption>
            <thead><tr><th className="adm-stt" scope="col">STT</th><th scope="col">Dịch vụ</th><th scope="col">Trạng thái</th><th scope="col">Số bản chạy</th><th scope="col">Phản hồi nhanh nhất</th><th scope="col">URI instance</th></tr></thead>
            <tbody>{list.items.map((service, index) => (
              <tr key={service.serviceId}>
                <td className="adm-stt">{index + 1}</td>
                <th scope="row">{serviceLabel(service.serviceId)}</th>
                <td><span className={`adm-badge ${service.status === 'UP' ? 'adm-badge--ok' : 'adm-badge--danger'}`}>{service.status}</span></td>
                <td>{service.instances.length}</td>
                <td>{fastestResponse(service)}</td>
                <td><ul className="sys-instance-list">{service.instances.length
                  ? service.instances.map((instance) => <li className="adm-muted" key={instance.instanceId}>{instance.uri}</li>)
                  : <li className="adm-muted">Không có instance</li>}</ul></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : null}
      <InfiniteSentinel hasMore={list.hasMore} itemCount={list.items.length} loadingMore={list.loadingMore} moreError={list.moreError} noun="dịch vụ" onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={key} />
    </AdminPage>
  )
}
