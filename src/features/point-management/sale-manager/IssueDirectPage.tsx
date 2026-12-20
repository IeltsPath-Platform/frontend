import { useAdminConfirm } from '@/features/admin/lib/useAdminConfirm'
import { useRef, useState } from 'react'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { useCursorList } from '@/features/admin/lib/useCursorList'
import { useAdminSearch, useDebouncedAdminSearch } from '@/features/admin/adminSearch'
import { HttpError } from '@/lib/httpClient'
import { searchProducts, managerApi } from '../api/pointApi'
import { IssuedKeyDialog, type IssuedCode } from '../sale/IssuedKeyDialog'
import { productGrant } from '../shared/product-text'
import { CursorListState } from '../shared/CursorListState'

/**
 * The manager hands out one key from the shared pool, for a student who has no sale to ask. Same rules as a sale: one key per
 * press, and a press whose answer was lost is retried with the same request key.
 */
export function IssueDirectPage() {
  const { query, setQuery, submitQuery } = useAdminSearch()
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
    <>
      <section className="adm-titlebar">
        <div>
          <h1>Phát key trực tiếp</h1>
          <p>Phát một key từ kho chung cho học viên không qua nhân viên sale. Key được ghi nhật ký như khi sale phát.</p>
        </div>
      </section>

      <div className="pm-filterbar"><label className="adm-field"><span>Tìm sản phẩm</span>
        <input className="adm-input" type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') submitQuery?.() }} placeholder="Mã hoặc tên sản phẩm" />
      </label></div>
      <CursorListState quiet list={products} label="Đang tải sản phẩm" noun="sản phẩm" resetKey={q}>
        {(list) => (
          <section aria-label="Phát key trực tiếp" className="adm-card">
            <div className="pm-packs">
              {list.map((product) => (
                <div aria-label={product.name} className="pm-pack" key={product.id} role="group">
                  <div>
                    <strong>{product.name}</strong>
                    <small>{productGrant(product)}</small>
                  </div>
                  <button className="adm-btn adm-btn--primary" disabled={sending} onClick={() => void issue(product.id, product.name)} type="button">
                    Phát một key
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </CursorListState>

      {confirmDialog}
      <IssuedKeyDialog issued={issued} onClose={() => setIssued(null)} />
    </>
  )
}
