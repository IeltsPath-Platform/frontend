import { useMemo, useState, type FormEvent } from 'react'
import { z } from 'zod'
import { AdminField } from '@/features/admin/components/AdminField'
import { AdminDetails, AdminDrawer, AdminModal } from '@/features/admin/components/AdminLayer'
import { AdminSwitch } from '@/features/admin/components/AdminSwitch'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import { requiredChoice } from '@/lib/validation/fields'
import { useFormErrors } from '@/lib/validation/useFormErrors'
import { managerApi } from '../api/pointApi'
import type { BatchDto, Product } from '../data/types'
import { formatDate, formatNumber } from '../shared/format'
import { productGrant } from '../shared/product-text'
import { ProductSelect } from '../shared/ProductSelect'

/** The most keys one batch may hold; the same limit the server enforces. */
const MAX_KEYS = 1000
const QUICK_QUANTITIES = [100, 500, 1000]
/** Keys made without a chosen date expire this many days from today, unless the switch below it is on. */
const DEFAULT_EXPIRY_DAYS = 90

/** The number of keys must be 1 to the limit; the expiry date is needed unless the keys never expire. */
function batchSchema(noExpiry: boolean) {
  return z.object({
    productId: requiredChoice('sản phẩm'),
    quantity: z.string({ error: 'Số lượng key không được để trống.' }).refine((value) => value.trim() !== '', 'Số lượng key không được để trống.')
      .refine((value) => value.trim() === '' || (parseQuantity(value) >= 1 && parseQuantity(value) <= MAX_KEYS), `Số lượng key phải từ 1 đến ${formatNumber(MAX_KEYS)}.`),
    expiresAt: noExpiry ? z.string() : z.string({ error: 'Hạn dùng của key không được để trống.' }).min(1, 'Hạn dùng của key không được để trống.'),
  })
}

function parseQuantity(text: string): number {
  return Number(text.replace(/\D/g, ''))
}

function defaultExpiry(): string {
  const date = new Date()
  date.setDate(date.getDate() + DEFAULT_EXPIRY_DAYS)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function CreateBatchForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: (batch: BatchDto) => void }) {
  const [product, setProduct] = useState<Product | null>(null)
  const [quantityText, setQuantityText] = useState('1.000')
  const [expiresAt, setExpiresAt] = useState(defaultExpiry)
  const [noExpiry, setNoExpiry] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [checked, setChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const notifyError = useAdminErrorToast()

  const quantity = parseQuantity(quantityText)
  const schema = useMemo(() => batchSchema(noExpiry), [noExpiry])
  const form = useFormErrors(schema, { productId: product?.id ?? '', quantity: quantityText, expiresAt })

  function review(event: FormEvent) {
    event.preventDefault()
    if (submitting || !form.validate()) return
    setChecked(false)
    setReviewing(true)
  }

  async function create() {
    if (!product) return
    setSubmitting(true)
    try {
      onCreated(await managerApi.createBatch({ productId: product.id, quantity, expiresOn: noExpiry ? null : expiresAt }))
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form aria-label="Đợt key mới" noValidate onSubmit={review}>
      <AdminField label="Sản phẩm" {...form.field('productId')}>
        <ProductSelect emptyLabel="Chọn sản phẩm" onChange={setProduct} required value={product} />
      </AdminField>

      <AdminField label="Số lượng key" {...form.field('quantity')}>
        <input
          className="adm-input"
          inputMode="numeric"
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '')
            setQuantityText(digits ? formatNumber(Number(digits)) : '')
          }}
          value={quantityText}
        />
      </AdminField>
      <div aria-label="Chọn nhanh số lượng" className="pm-quickrow" role="group">
        {QUICK_QUANTITIES.map((value) => (
          <button aria-pressed={quantity === value} className="pm-quick" key={value} onClick={() => setQuantityText(formatNumber(value))} type="button">
            {formatNumber(value)}
          </button>
        ))}
      </div>

      <AdminField label="Hạn dùng của key" {...form.field('expiresAt')}>
        <input className="adm-input" disabled={noExpiry} onChange={(event) => setExpiresAt(event.target.value)} type="date" value={expiresAt} />
      </AdminField>
      <AdminSwitch checked={noExpiry} onChange={setNoExpiry}>Không giới hạn hạn dùng</AdminSwitch>

      <div className="adm-form-footer">
        <button className="adm-btn" disabled={submitting} onClick={onCancel} type="button">Hủy</button>
        <button className="adm-btn adm-btn--primary adm-btn--noicon" disabled={submitting} type="submit">Xem lại &amp; tạo</button>
      </div>

      {reviewing && product ? (
        <AdminModal onClose={() => setReviewing(false)} stacked title={`Tạo ${formatNumber(quantity)} key?`}>
          {(close) => (
            <>
              <AdminDetails items={[
                { label: 'Sản phẩm', value: product.name },
                { label: 'Mỗi key cấp', value: productGrant(product) },
                { label: 'Số lượng', value: `${formatNumber(quantity)} key` },
                { label: 'Hạn dùng', value: noExpiry ? 'Không giới hạn' : formatDate(expiresAt) },
              ]} />
              <label className="adm-check">
                <input checked={checked} onChange={(event) => setChecked(event.target.checked)} type="checkbox" />
                Tôi đã kiểm tra sản phẩm, số lượng và hạn dùng
              </label>
              <div className="adm-form-footer">
                <button className="adm-btn" disabled={submitting} onClick={close} type="button">Quay lại sửa</button>
                <button className="adm-btn adm-btn--primary" disabled={!checked || submitting} onClick={() => void create()} type="button">
                  {submitting ? 'Đang tạo…' : `Tạo ${formatNumber(quantity)} key`}
                </button>
              </div>
            </>
          )}
        </AdminModal>
      ) : null}
    </form>
  )
}

/** The form for a new batch. Nothing is created before its details are read back and ticked. */
export function CreateBatchDrawer({ onClose, onCreated }: { onClose: () => void; onCreated: (batch: BatchDto) => void }) {
  return (
    <AdminDrawer onClose={onClose} title="Đợt key mới">
      {(close) => <CreateBatchForm onCancel={close} onCreated={onCreated} />}
    </AdminDrawer>
  )
}
