import type { KeyState } from '../data/types'
import { MANAGER_STATUS_LABEL, SALE_STATUS_LABEL, type ManagerStatus } from '../data/selectors'

type Tone = 'ready' | 'held' | 'given' | 'activated' | 'revoked' | 'expired'

const TONE: Record<ManagerStatus, Tone> = {
  READY: 'ready',
  HELD: 'held',
  ISSUED: 'given',
  ACTIVATED: 'activated',
  REVOKED: 'revoked',
  EXPIRED: 'expired',
}

export function ManagerStatusBadge({ status }: { status: ManagerStatus }) {
  return <span className={`adm-badge pm-badge--${TONE[status]}`}>{MANAGER_STATUS_LABEL[status]}</span>
}

export function SaleStatusBadge({ status }: { status: KeyState }) {
  return <span className={`adm-badge pm-badge--${TONE[status]}`}>{SALE_STATUS_LABEL[status]}</span>
}
