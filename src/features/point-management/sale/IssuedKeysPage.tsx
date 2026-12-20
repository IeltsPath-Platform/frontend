import { useState } from 'react'
import { Eye } from 'lucide-react'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminField } from '@/features/admin/components/AdminField'
import { AdminRowMenu } from '@/features/admin/components/AdminRowMenu'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { pointSearch, saleApi } from '../api/pointApi'
import { SALE_STATUS_LABEL } from '../data/selectors'
import type { KeyDto, KeyState, Product } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatDateTime } from '../shared/format'
import { KeyDetailDialog } from '../shared/KeyDetailDialog'
import { ProductSelect } from '../shared/ProductSelect'
import { SaleStatusBadge } from '../shared/StatusBadge'
import { usePointCursor } from '../shared/usePointCursor'

/** A key on this page has left the sale's stock, so "not yet issued" is not one of the choices. */
const STATES: readonly KeyState[] = ['ISSUED', 'ACTIVATED', 'REVOKED', 'EXPIRED']

export function IssuedKeysPage() {
  const q = useDebouncedAdminSearch()
  const [product, setProduct] = useState<Product | null>(null)
  const [state, setState] = useState<KeyState | ''>('')
  const [detail, setDetail] = useState<KeyDto | null>(null)
  const filterKey = `issued:${product?.id ?? ''}:${state}:${q}`
  const keys = usePointCursor(filterKey, (cursor, signal) => pointSearch.issued({ productId: product?.id, state: state || undefined, q }, cursor, signal))

  return (
    <AdminPage title="Key đã phát hành">
      <div className="adm-filters">
        <AdminField className="pm-filter-product" label="Sản phẩm">
          <ProductSelect emptyLabel="Tất cả sản phẩm" onChange={setProduct} value={product} />
        </AdminField>
        <label className="adm-field">
          <span>Trạng thái</span>
          <select className="adm-select" onChange={(event) => setState(event.target.value as KeyState | '')} value={state}>
            <option value="">Tất cả trạng thái</option>
            {STATES.map((value) => <option key={value} value={value}>{SALE_STATUS_LABEL[value]}</option>)}
          </select>
        </label>
      </div>

      <CursorListState label="Đang tải key" list={keys} noun="key" resetKey={filterKey}>
        {(rows) => (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <caption className="adm-sr-only">Danh sách key đã phát hành</caption>
              <thead>
                <tr>
                  <th className="adm-stt" scope="col">STT</th>
                  <th scope="col">Mã key</th>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col">Trạng thái</th>
                  <th scope="col">Ngày cấp</th>
                  <th className="adm-col-actions" scope="col">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row.id}>
                    <td className="adm-stt">{index + 1}</td>
                    <td><code>{row.maskedCode}</code></td>
                    <td>{row.productName}</td>
                    <td><SaleStatusBadge status={row.state} /></td>
                    <td>{formatDateTime(row.issuedAt)}</td>
                    <td className="adm-col-actions">
                      <AdminRowMenu
                        items={[{ key: 'view', label: 'Xem chi tiết', icon: <Eye aria-hidden="true" size={16} />, onSelect: () => setDetail(row) }]}
                        label={`Hành động của key ${row.maskedCode}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CursorListState>

      {detail ? <KeyDetailDialog keyRecord={detail} onClose={() => setDetail(null)} reveal={async (id) => (await saleApi.reveal(id)).code} saleName={null} /> : null}
    </AdminPage>
  )
}
