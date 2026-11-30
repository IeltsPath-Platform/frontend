import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import './AiReferenceNote.css'

type Action = { label: string; onClick: () => void }

type Props = {
  /** A sentence about this result only, such as a recording that was hard to hear. */
  detail?: ReactNode
  /** Where a more exact mark can be had: a teacher's marking, or the plans that include one. */
  action?: Action
  /** How this learner can get a teacher's marking, where there is a way; a test essay has none, so it is left out. */
  advice?: ReactNode
  compact?: boolean
}

/**
 * The one sentence every AI-marked result carries: the band is a reference, and a teacher's marking is the exact one.
 * Shown once per result, under its band, and never on a result an examiner marked.
 */
export function AiReferenceNote({ detail, action, advice, compact = false }: Props) {
  return (
    <aside className={compact ? 'ai-reference ai-reference--compact' : 'ai-reference'} role="note">
      <span className="ai-reference__icon" aria-hidden="true"><Info size={compact ? 14 : 16} /></span>
      <p>
        <b>Kết quả do AI chấm, chỉ mang tính tham khảo.</b>
        {' '}AI có thể chấm lệch so với giám khảo IELTS.
        {detail ? <> {detail}</> : null}
        {advice ? <> {advice}</> : null}
      </p>
      {action ? <button type="button" className="ai-reference__cta" onClick={action.onClick}>{action.label}</button> : null}
    </aside>
  )
}
