import { useState, type ReactNode } from 'react'
import { Copy, Eye, EyeOff } from 'lucide-react'
import { AdminDetails, AdminModal } from '@/features/admin/components/AdminLayer'
import { adminErrorMessage } from '@/features/admin/lib/adminErrors'
import { useAdminErrorToast } from '@/features/admin/lib/useAdminError'
import type { KeyDto } from '../data/types'
import { copyText } from './copy-text'
import { formatDate, formatDateTime } from './format'
import { SaleStatusBadge } from './StatusBadge'

/** A key's details. The full code is fetched only when someone asks for it, and each fetch is logged on the server. */
export function KeyDetailDialog({ keyRecord, saleName, reveal, onClose, badge }: {
  keyRecord: KeyDto
  /** The status in the words of the screen that opened the key; a sale's words when left out. */
  badge?: ReactNode
  saleName: string | null
  reveal: (keyId: string) => Promise<string>
  onClose: () => void
}) {
  const [code, setCode] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [pending, setPending] = useState(false)
  const notifyError = useAdminErrorToast()
  const rows: [string, string | null][] = [
    ['Sản phẩm', keyRecord.productName],
    ['Đợt', keyRecord.batchCode],
    ['Nhân viên sale', saleName],
    ['Cấp lúc', keyRecord.issuedAt ? formatDateTime(keyRecord.issuedAt) : null],
    ['Kích hoạt lúc', keyRecord.activatedAt ? formatDateTime(keyRecord.activatedAt) : null],
    ['Thu hồi lúc', keyRecord.revokedAt ? formatDateTime(keyRecord.revokedAt) : null],
    ['Hạn dùng', keyRecord.expiresAt ? formatDate(keyRecord.expiresAt) : null],
    ['Ghi chú', keyRecord.note],
  ]

  async function showCode() {
    setPending(true)
    try {
      setCode(await reveal(keyRecord.id))
    } catch (cause) {
      notifyError(adminErrorMessage(cause))
    } finally {
      setPending(false)
    }
  }

  return (
    <AdminModal badge={badge ?? <SaleStatusBadge status={keyRecord.state} />} onClose={onClose} title="Chi tiết key">
      <div className="pm-keybox pm-keybox--small">{code ?? keyRecord.maskedCode}</div>
      <div className="pm-keyactions">
        {code !== null ? (
          <>
            <button className="adm-btn adm-btn--small" onClick={() => setCode(null)} type="button"><EyeOff aria-hidden="true" size={14} />Ẩn mã</button>
            <button className="adm-btn adm-btn--small" onClick={() => void copyText(code).then(setCopied)} type="button">
              <Copy aria-hidden="true" size={14} />{copied ? 'Đã sao chép' : 'Sao chép mã'}
            </button>
          </>
        ) : keyRecord.codeStored ? (
          <button className="adm-btn adm-btn--small" disabled={pending} onClick={() => void showCode()} title="Mỗi lần xem mã đầy đủ được ghi vào nhật ký." type="button">
            <Eye aria-hidden="true" size={14} />{pending ? 'Đang tải…' : 'Hiện mã đầy đủ'}
          </button>
        ) : null}
      </div>
      <AdminDetails items={rows.flatMap(([label, value]) => (value ? [{ label, value }] : []))} />
    </AdminModal>
  )
}
