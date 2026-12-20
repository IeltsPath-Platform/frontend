import { useRef, useState } from 'react'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { AdminEmpty } from '@/features/admin/components/AdminState'
import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useAdminResource } from '@/features/admin/lib/useAdminResource'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { HttpError } from '@/lib/httpClient'
import { pointSearch, saleApi, searchProducts } from '../api/pointApi'
import { SALE_CHART_SERIES } from '../data/selectors'
import type { CountsDto } from '../data/types'
import { CursorListState } from '../shared/CursorListState'
import { formatNumber } from '../shared/format'
import { productGrant } from '../shared/product-text'
import { StackedBarChart } from '../shared/StackedBarChart'
import { usePointCursor } from '../shared/usePointCursor'
import { IssuedKeyDialog, type IssuedCode } from './IssuedKeyDialog'

/** The sale picks a product, not a key: the key is taken from their own stock, so there is no key list to search. */
export function IssuePage() {
  const q = useDebouncedAdminSearch()
  const stock = usePointCursor(`sale-products:${q}`, (cursor, signal) => pointSearch.counts('sale', 'products', { q }, cursor, signal), { getId: (row) => row.key })
  const batches = usePointCursor(`sale-batches:${q}`, (cursor, signal) => pointSearch.counts('sale', 'batches', { q }, cursor, signal), { getId: (row) => row.key })
  const [issued, setIssued] = useState<IssuedCode | null>(null)
  const notifyError = useAdminErrorToast()
  const inFlight = useRef(false)
  const [sending, setSending] = useState(false)
  const { confirm, confirmDialog } = useAdminConfirm()
  // Only to say what each pack gives; a row still works when this cannot be read.
  const catalog = useAdminResource('sale-product-catalog', (signal) => searchProducts({}, null, signal))
  const grantOf = (productId: string) => {
    const product = catalog.data?.content.find((item) => item.id === productId)
    return product ? productGrant(product) : '—'
  }
  const unanswered = useRef<{ productId: string; key: string } | null>(null)

  async function issue(product: CountsDto) {
    if (inFlight.current) return
    inFlight.current = true
    const answer = await confirm({ title: 'Phát hành key?', message: `Phát một key ${product.label} cho học viên. Kho của bạn còn ${formatNumber(product.byState.READY)} key.`, confirmLabel: 'Phát hành' })
    if (!answer) { inFlight.current = false; return }
    setSending(true)
    // A press whose answer was lost is sent again with the same key, so it cannot hand out two.
    const key = unanswered.current?.productId === product.key ? unanswered.current.key : crypto.randomUUID()
    unanswered.current = { productId: product.key, key }
    try {
      const result = await saleApi.issue(product.key, key)
      unanswered.current = null
      setIssued({ code: result.code, productName: product.label })
      stock.refresh()
      batches.refresh()
    } catch (cause) {
      if (cause instanceof HttpError && !cause.isNetworkError) unanswered.current = null
      notifyError(cause instanceof Error ? cause.message : 'Chưa phát hành được key. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <AdminPage plain title="Phát hành key">
      <section aria-label="Kho của bạn" className="adm-block">
        <CursorListState
          empty={q
            ? <AdminEmpty title="Không có sản phẩm nào phù hợp" />
            : <AdminEmpty title="Bạn chưa được phân bổ key nào">Hãy nhờ Quản lý bán hàng phân bổ.</AdminEmpty>}
          label="Đang tải kho của bạn"
          list={stock}
          noun="sản phẩm"
          resetKey={`stock:${q}`}
        >
          {(rows) => (
            <div className="adm-table-wrap">
              <table className="adm-table pm-table">
                <caption className="adm-sr-only">Sản phẩm trong kho của bạn</caption>
                <thead>
                  <tr>
                    <th className="adm-stt" scope="col">STT</th>
                    <th scope="col">Sản phẩm</th>
                    <th scope="col">Mỗi key cấp</th>
                    <th scope="col">Chưa cấp</th>
                    <th className="adm-col-actions" scope="col">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row.key}>
                      <td className="adm-stt">{index + 1}</td>
                      <td>{row.label}</td>
                      <td>{grantOf(row.key)}</td>
                      <td>{row.byState.READY > 0 ? `${formatNumber(row.byState.READY)} key` : <span className="adm-badge adm-badge--danger">Hết key</span>}</td>
                      <td className="adm-col-actions">
                        <button className="adm-btn adm-btn--primary adm-btn--small" disabled={row.byState.READY === 0 || sending} onClick={() => void issue(row)} type="button">Phát hành key</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CursorListState>
      </section>

      {batches.status === 'success' && batches.items.length === 0 ? null : (
        <section aria-label="Key của tôi theo từng đợt" className="adm-block">
          <header className="pm-head"><h2>Key của tôi theo từng đợt</h2></header>
          <CursorListState label="Đang tải tồn theo đợt" list={batches} noun="đợt" quiet resetKey={`batches:${q}`}>
            {(rows) => (
              <StackedBarChart
                rows={rows.map((row) => ({ id: row.key, label: row.key, caption: row.label, group: '', values: [row.byState.READY, row.byState.ISSUED, row.byState.ACTIVATED] }))}
                series={SALE_CHART_SERIES}
                title="Key của tôi theo từng đợt"
              />
            )}
          </CursorListState>
        </section>
      )}

      {confirmDialog}
      {issued ? <IssuedKeyDialog issued={issued} key={issued.code} onClose={() => setIssued(null)} /> : null}
    </AdminPage>
  )
}
