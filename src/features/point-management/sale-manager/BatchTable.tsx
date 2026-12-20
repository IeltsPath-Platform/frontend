import { Eye } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { AdminRowMenu } from '@/features/admin/components/AdminRowMenu'
import type { BatchDto } from '../data/types'
import { MANAGER_CHART_SERIES, batchStages } from '../data/selectors'
import { formatDate, formatNumber } from '../shared/format'
import { MANAGER_BASE } from '../shared/point-menu'

/** One batch as a bar: the same three stages and colours as the chart. Revoked and expired keys are not stock, so they are left out. */
function BatchBar({ batch }: { batch: BatchDto }) {
  const values = batchStages(batch)
  const summary = MANAGER_CHART_SERIES.map((name, index) => `${name} ${formatNumber(values[index])}`).join(', ')
  return (
    <div aria-label={summary} className="pm-minibar" role="img">
      {values.map((value, index) => value > 0 ? (
        <span
          className={`pm-minibar__seg pm-minibar__seg--${index + 1}`}
          key={MANAGER_CHART_SERIES[index]}
          style={{ flex: `${value} 1 0` }}
          title={`${MANAGER_CHART_SERIES[index]}: ${formatNumber(value)} key`}
        />
      ) : null)}
    </div>
  )
}

/** Batches with their size, expiry and a bar showing how far each batch's keys have travelled. */
export function BatchTable({ batches }: { batches: readonly BatchDto[] }) {
  const navigate = useNavigate()
  return (
    <>
      <ul aria-label="Chú giải" className="pm-chart__legend pm-chart__legend--table">
        {MANAGER_CHART_SERIES.map((name, index) => (
          <li key={name}><i className={`pm-chart__key pm-chart__seg--${index + 1}`} />{name}</li>
        ))}
      </ul>
      <div className="adm-table-wrap">
        <table className="adm-table pm-table">
          <caption className="adm-sr-only">Danh sách đợt key</caption>
          <thead>
            <tr>
              <th className="adm-stt" scope="col">STT</th>
              <th scope="col">Mã đợt</th>
              <th scope="col">Sản phẩm</th>
              <th scope="col">Số key</th>
              <th scope="col">Tiến độ</th>
              <th scope="col">Hạn dùng</th>
              <th className="adm-col-actions" scope="col">Hành động</th>
            </tr>
          </thead>
          <tbody>
            {batches.map((batch, index) => {
              const address = `${MANAGER_BASE}/batches/${batch.code}`
              return (
                <tr key={batch.code}>
                  <td className="adm-stt">{index + 1}</td>
                  <td><Link to={address}>{batch.code}</Link></td>
                  <td>{batch.productName}</td>
                  <td>{formatNumber(batch.quantity)}</td>
                  <td className="pm-col-bar"><BatchBar batch={batch} /></td>
                  <td>{formatDate(batch.expiresOn)}</td>
                  <td className="adm-col-actions">
                    <AdminRowMenu
                      items={[{ key: 'view', label: 'Xem chi tiết', icon: <Eye aria-hidden="true" size={16} />, onSelect: () => navigate(address) }]}
                      label={`Hành động của đợt ${batch.code}`}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </>
  )
}
