import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useToast } from '@/components/toast/toastContext'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminField } from '@/features/admin/components/AdminField'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { pointSearch } from '../api/pointApi'
import type { BatchDto, Product } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatNumber } from '../shared/format'
import { MANAGER_BASE } from '../shared/point-menu'
import { ProductSelect } from '../shared/ProductSelect'
import { usePointCursor } from '../shared/usePointCursor'
import { BatchTable } from './BatchTable'
import { CreateBatchDrawer } from './CreateBatchDrawer'

export function BatchListPage() {
  const q = useDebouncedAdminSearch()
  const navigate = useNavigate()
  const { toast } = useToast()
  // The open form sits in the address (?create=1), so the overview can link straight to it.
  const [params, setParams] = useSearchParams()
  const creating = params.has('create')
  const [product, setProduct] = useState<Product | null>(null)
  const [month, setMonth] = useState('')
  const filterKey = `batches:${product?.id ?? ''}:${month}:${q}`
  const batches = usePointCursor(filterKey, (cursor, signal) => pointSearch.batches({ productId: product?.id, month: month || undefined, q }, cursor, signal), { getId: (row) => row.code })

  function setCreating(open: boolean) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      if (open) next.set('create', '1')
      else next.delete('create')
      return next
    }, { replace: true })
  }

  /** The new batch opens at once: handing its keys to the sales is the next step. */
  function created(batch: BatchDto) {
    toast({ title: 'Thành công', description: `Đã tạo ${formatNumber(batch.quantity)} key trong đợt ${batch.code}.`, tone: 'success' })
    navigate(`${MANAGER_BASE}/batches/${batch.code}`)
  }

  return (
    <AdminPage
      actions={<button className="adm-btn adm-btn--primary" onClick={() => setCreating(true)} type="button"><Plus aria-hidden="true" size={16} /> Đợt key mới</button>}
      title="Đợt key"
    >
      <div className="adm-filters">
        <AdminField className="pm-filter-product" label="Sản phẩm">
          <ProductSelect emptyLabel="Tất cả sản phẩm" onChange={setProduct} value={product} />
        </AdminField>
        <label className="adm-field">
          <span>Tháng tạo</span>
          <input className="adm-input" onChange={(event) => setMonth(event.target.value)} type="month" value={month} />
        </label>
      </div>

      <CursorListState label="Đang tải đợt key" list={batches} noun="đợt key" resetKey={filterKey}>
        {(rows) => <BatchTable batches={rows} />}
      </CursorListState>

      {creating ? <CreateBatchDrawer onClose={() => setCreating(false)} onCreated={created} /> : null}
    </AdminPage>
  )
}
