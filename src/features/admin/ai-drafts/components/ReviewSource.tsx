import { Fragment, useMemo, type Ref } from 'react'
import { sourcePieces, type EvidenceRange } from '../lib/sourceMarks'

/**
 * The text the questions were written from, marked like an answer key: the evidence of every question is underlined with
 * the number of the question in front, and the one being checked is highlighted. A number leads to its question.
 */
export function ReviewSource({ text, transcript, ranges, active, onPick, boxRef }: {
  text: string
  transcript: boolean
  /** Where the evidence of each question sits, in question order; null when it has none or it is not in the text. */
  ranges: readonly (EvidenceRange | null)[]
  active: number
  onPick: (question: number) => void
  boxRef: Ref<HTMLDivElement>
}) {
  const pieces = useMemo(() => sourcePieces(text, ranges, transcript), [text, ranges, transcript])
  return <section aria-label="Nguồn dùng để tạo câu hỏi" className="rv-source">
    <h3 className="rv-title">{transcript ? 'Đoạn nghe' : 'Bài đọc'}</h3>
    <div className="rv-source__text" ref={boxRef}>
      {!text ? <p className="adm-muted">Nguồn không còn khả dụng.</p> : pieces.map((piece, index) => {
        const words = piece.speaker ? <b className="rv-speaker">{piece.text}</b> : piece.text
        return <Fragment key={index}>
          {piece.starts.map((question) => <button aria-label={`Xem câu ${question + 1}`} aria-pressed={question === active}
            className={`rv-num${question === active ? ' is-active' : ''}`} key={question} onClick={() => onPick(question)} type="button">{question + 1}</button>)}
          {piece.questions.length === 0 ? words
            : <mark className={piece.questions.includes(active) ? 'rv-mark is-active' : 'rv-mark'} data-questions={piece.questions.join(' ')}>{words}</mark>}
        </Fragment>
      })}
    </div>
  </section>
}
