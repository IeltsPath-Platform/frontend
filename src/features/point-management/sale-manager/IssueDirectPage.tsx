import { useRef, useState } from 'react'
import { useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { AdminPage } from '@/features/admin/pages/AdminPage'
import { HttpError } from '@/lib/httpClient'
import { managerApi, searchProducts } from '../api/pointApi'
import { IssuedKeyDialog, type IssuedCode } from '../sale/IssuedKeyDialog'
import { CursorListState } from '../shared/CursorListState'
import { productGrant } from '../shared/product-text'

/**
 * The manager hands out one key from the shared pool, for a student who has no sale to ask. Same rules as a sale: one key per
 * press, and a press whose answer was lost is retried with the same request key.
 */
export function IssueDirectPage() {
  const q = useDebouncedAdminSearch()
  const products = useCursorList(`direct-products:${q}`, (cursor, signal) => searchProducts({ q }, cursor, signal))
  const [issued, setIssued] = useState<IssuedCode | null>(null)
  const notifyError = useAdminErrorToast()
  const inFlight = useRef(false)
  const [sending, setSending] = useState(false)
  const { confirm, confirmDialog } = useAdminConfirm()
  const unanswered = useRef<{ productId: string; key: string } | null>(null)

  async function issue(productId: string, productName: string) {
    if (inFlight.current) return
    inFlight.current = true
    const answer = await confirm({ title: 'Phát một key?', message: `Phát một key ${productName} từ kho chung cho học viên.`, confirmLabel: 'Phát key' })
    if (!answer) { inFlight.current = false; return }
    setSending(true)
    const key = unanswered.current?.productId === productId ? unanswered.current.key : crypto.randomUUID()
    unanswered.current = { productId, key }
    try {
      const result = await managerApi.issueDirect(productId, key)
      unanswered.current = null
      setIssued({ code: result.code, productName })
    } catch (cause) {
      const unknown = !(cause instanceof HttpError) || cause.isNetworkError
      if (!unknown) unanswered.current = null
      notifyError(cause instanceof Error ? cause.message : 'Chưa phát được key. Vui lòng thử lại.')
    } finally {
      inFlight.current = false
      setSending(false)
    }
  }

  return (
    <AdminPage title="Phát key trực tiếp">
      <CursorListState label="Đang tải sản phẩm" list={products} noun="sản phẩm" resetKey={q}>
        {(rows) => (
          <div className="adm-table-wrap">
            <table className="adm-table pm-table">
              <caption className="adm-sr-only">Sản phẩm phát được từ kho chung</caption>
              <thead>
                <tr>
                  <th className="adm-stt" scope="col">STT</th>
                  <th scope="col">Sản phẩm</th>
                  <th scope="col">Mỗi key cấp</th>
                  <th className="adm-col-actions" scope="col">Hành động</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((product, index) => (
                  <tr key={product.id}>
                    <td className="adm-stt">{index + 1}</td>
                    <td>{product.name}</td>
                    <td>{productGrant(product)}</td>
                    <td className="adm-col-actions">
                      <button className="adm-btn adm-btn--primary adm-btn--small" disabled={sending} onClick={() => void issue(product.id, product.name)} type="button">Phát một key</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CursorListState>

      {confirmDialog}
      {issued ? <IssuedKeyDialog issued={issued} key={issued.code} onClose={() => setIssued(null)} /> : null}
    </AdminPage>
  )
}
