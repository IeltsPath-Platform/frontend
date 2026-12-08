import { Eye, MailWarning, RotateCcw } from 'lucide-react'
import { AdminError } from '../../components/AdminState'
import type { DeadLetterCount, DeadLetterService } from '../api/deadLetterApi'
import { shortQueueName } from '../lib/deadLetterLabels'

export interface ServiceQueues {
  service: DeadLetterService
  rows: DeadLetterCount[] | null
  error: string | null
}

/** One service on the board: its dead-letter queues as cards, the column header carrying how many messages wait in all of them. */
export function DeadLetterColumn({ queues, showEmpty, running, onReplay, onOpen, onRetry }: {
  queues: ServiceQueues
  /** Also list the queues that are empty, to show everything the service watches. */
  showEmpty: boolean
  running: string | null
  onReplay: (queue: DeadLetterCount) => void
  onOpen: (queue: DeadLetterCount) => void
  onRetry: () => void
}) {
  const { service, rows, error } = queues
  const total = rows?.reduce((sum, row) => sum + row.messages, 0) ?? 0
  const shown = rows?.filter((row) => showEmpty || row.messages > 0) ?? []
  return (
    <section aria-label={service.name} className={`dlq-column dlq-column--${service.key}`}>
      <header className="dlq-column__head">
        <span aria-hidden="true" className="dlq-dot" />
        <h2>{service.name}</h2>
        <span className="dlq-column__scope">{service.scope}</span>
        <span aria-label={`${total} tin lỗi`} className={`dlq-count${total > 0 ? ' is-waiting' : ''}`}>{total}</span>
      </header>
      {error ? <AdminError message={error} onRetry={onRetry} /> : null}
      {rows && shown.length === 0 ? <p className="dlq-column__empty">Không có tin lỗi trong {rows.length} hàng đợi.</p> : null}
      <ul className="dlq-cards">
        {shown.map((row) => (
          <li className={`dlq-card${row.messages > 0 ? ' is-waiting' : ''}`} key={row.deadLetterQueue}>
            <span aria-hidden="true" className="dlq-card__icon"><MailWarning size={16} /></span>
            <div className="dlq-card__text">
              <strong title={row.deadLetterQueue}>{shortQueueName(row.queue, service.key)}</strong>
              <small>{row.messages > 0 ? `${row.messages} tin đang chờ` : 'Trống'} · {row.deadLetterQueue}</small>
            </div>
            {row.messages > 0 ? (
              <div className="dlq-card__actions">
                <button aria-label={`Xem tin lỗi ${row.deadLetterQueue}`} className="adm-btn adm-btn--small" onClick={() => onOpen(row)} type="button">
                  <Eye aria-hidden="true" size={14} /> Xem tin
                </button>
                <button aria-label={`Chạy lại ${row.deadLetterQueue}`} className="adm-btn adm-btn--small adm-btn--primary" disabled={running !== null} onClick={() => onReplay(row)} type="button">
                  <RotateCcw aria-hidden="true" size={14} /> {running === row.deadLetterQueue ? 'Đang chạy…' : 'Chạy lại'}
                </button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
