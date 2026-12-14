import { Sparkles } from 'lucide-react'
import '../drafts.css'

/** The wait while the AI writes the questions of a draft: a pulsing mark and placeholder question cards. */
export function DraftGenerating() {
  return <div className="dr-gen" role="status" aria-live="polite">
    <div className="dr-gen__head">
      <span className="dr-gen__orb" aria-hidden="true"><Sparkles size={20} /></span>
      <div>
        <strong className="dr-gen__title">Đang sinh câu hỏi…</strong>
        <p className="dr-gen__hint">AI đang soạn câu hỏi, thường mất dưới một phút. Bạn có thể đóng cửa sổ này, AI vẫn tiếp tục soạn.</p>
      </div>
    </div>
    <ul className="dr-gen__cards" aria-hidden="true">
      {[0, 1, 2].map((card) => <li className="dr-gen__card" key={card}>
        <span className="dr-gen__line dr-gen__line--title" />
        <span className="dr-gen__line" />
        <span className="dr-gen__line dr-gen__line--short" />
      </li>)}
    </ul>
  </div>
}
