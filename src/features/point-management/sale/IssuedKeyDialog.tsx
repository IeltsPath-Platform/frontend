import { useState } from 'react'
import { Copy } from 'lucide-react'
import { AdminModal } from '@/features/admin/components/AdminLayer'
import { copyText } from '../shared/copy-text'

/** The code of the key just handed out, with the pack it belongs to. */
export interface IssuedCode {
  code: string
  productName: string
}

/** Shows the full code the moment a key is issued, so the sale can copy it straight to the student. */
export function IssuedKeyDialog({ issued, onClose }: { issued: IssuedCode; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  return (
    <AdminModal description={issued.productName} onClose={onClose} title="Đã phát hành key">
      {(close) => (
        <>
          <div className="pm-keybox">{issued.code}</div>
          <div className="adm-form-footer">
            <button className="adm-btn" onClick={close} type="button">Đóng</button>
            <button className="adm-btn adm-btn--primary adm-btn--noicon" onClick={() => void copyText(issued.code).then(setCopied)} type="button">
              <Copy aria-hidden="true" size={16} />{copied ? 'Đã sao chép' : 'Sao chép mã'}
            </button>
          </div>
        </>
      )}
    </AdminModal>
  )
}
