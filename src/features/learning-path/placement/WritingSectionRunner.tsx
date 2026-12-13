import { useEffect, useEffectEvent, useState } from 'react'
import { Check, CloudOff, Loader2, PenLine } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import type { Passage } from '~types/learningPath'
import { learningApi, toApiError } from '../api'
import { reportApiError } from '../lib/reviewGate'
import { useExamClock } from './examClock'
import { PlacementExamShell, type SectionRunnerProps } from './PlacementExamShell'
import { partLabel } from './placementGroups'
import { TASK_1_PARTS, WRITING_PARTS, countWords, joinWritingParts, questionItems, readWritingParts, writingMinWords } from './placementSkills'
import { formatHoursMinutesSeconds, useSectionSeconds } from './sectionClock'
import { shortHash } from './shortHash'

const AUTOSAVE_PAUSE_MS = 3_000

/**
 * Writing as two panels like the real test, which has no dictionary: the task (and for Task 1 its data) on the left, the
 * essay in its usual paragraphs on the right. The paragraphs are saved as the item's response while drafting;
 * handing the section in sends the joined essay for grading.
 */
export function WritingSectionRunner(props: SectionRunnerProps) {
  const { attemptId, group, answers, saveStates, setAnswer, saveAnswer, onOpenPart, onExit, onComplete, timeUp, completedSectionIds } = props
  const countdown = useExamClock()
  // Every task is one section with its own item; the learner moves between tasks from the bottom bar.
  const entries = group.sections.flatMap((section, sectionIndex) =>
    questionItems(section).map((item) => ({ section, item, label: partLabel(section, sectionIndex) })))
  const seconds = useSectionSeconds()
  const [taskIndex, setTaskIndex] = useState(0)
  const [finishing, setFinishing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const essays = entries.map(({ item }) => joinWritingParts(readWritingParts(answers[item.id])))
  // A part the server already closed keeps its text read-only and is never saved or sent again.
  const isLocked = (sectionId: string) => completedSectionIds?.has(sectionId) ?? false
  const emptyEssays = essays.filter((essay, index) => essay === '' && !isLocked(entries[index]!.section.id)).length
  const task = entries[taskIndex]
  const openPart = useEffectEvent(onOpenPart)
  const taskSectionId = task?.section.id

  useEffect(() => {
    if (taskSectionId) openPart(taskSectionId)
  }, [taskSectionId])

  // A long paragraph can be typed without ever leaving its box, so the draft is also saved when the typing pauses.
  const draftItemId = task?.item.id
  const draft = draftItemId ? answers[draftItemId] : undefined
  const draftLocked = task ? isLocked(task.section.id) : false
  const autosave = useEffectEvent((itemId: string) => { void saveAnswer(itemId, answers[itemId] ?? '') })

  useEffect(() => {
    if (!draftItemId || finishing || draftLocked) return
    const timer = window.setTimeout(() => autosave(draftItemId), AUTOSAVE_PAUSE_MS)
    return () => window.clearTimeout(timer)
  }, [draftItemId, draft, finishing, draftLocked])

  function changePart(itemId: string, index: number, value: string) {
    const parts = readWritingParts(answers[itemId])
    parts[index] = value
    setAnswer(itemId, JSON.stringify({ parts }))
  }

  async function finish() {
    setFinishing(true)
    setError(null)
    const open = entries.filter(({ section }) => !isLocked(section.id))
    const saved = await Promise.all(open.map(({ item }) => saveAnswer(item.id, answers[item.id] ?? '')))
    if (saved.includes(false)) {
      setError('Chưa lưu được bài viết. Kiểm tra kết nối rồi nộp lại.')
      setFinishing(false)
      return
    }
    try {
      for (const [index, { item, section }] of entries.entries()) {
        if (!essays[index] || isLocked(section.id)) continue
        await learningApi.submitLearnerSubmission({
          attemptItemId: item.id,
          promptSnapshot: JSON.stringify({ stem: item.question?.prompt ?? '' }),
          skill: 'WRITING',
          textPayload: essays[index],
          // The text is part of the key, so an essay edited after a failed hand-in is graded as it now reads.
          submissionKey: `placement-writing-${attemptId}-${item.id}-${shortHash(essays[index])}`,
        })
      }
      await onComplete()
    } catch (reason) {
      const apiError = toApiError(reason)
      reportApiError(apiError)
      setError(`${apiError.message.replace(/[.!?]?$/, '.')} Hãy nộp lại.`)
      setFinishing(false)
    }
  }

  // The time of a mock exam skill ran out: send the essays and hand in, without the confirmation.
  const handInOnTimeUp = useEffectEvent(() => { if (!finishing) void finish() })
  useEffect(() => {
    if (!timeUp) return
    const timer = window.setTimeout(handInOnTimeUp, 0)
    return () => window.clearTimeout(timer)
  }, [timeUp])

  if (!task) return null
  const { section, item } = task
  const passage = section.snapshot?.passage
  const data = passage && passage.paragraphs.length > 0 ? passage : null
  const labels = data ? TASK_1_PARTS : WRITING_PARTS
  const dataTitle = (section.snapshot?.title ?? '').replace(/^.*?:\s*/, '')
  const parts = readWritingParts(answers[item.id])
  const words = countWords(essays[taskIndex])
  const minWords = writingMinWords([section.snapshot?.instructions, item.question?.prompt], data !== null)
  const isLast = taskIndex === entries.length - 1
  const locked = isLocked(section.id)

  const footer = entries.length > 1 ? (
    <nav className="pl-qbar" aria-label="Chuyển giữa các task">
      {entries.map((entry, index) => (
        <button aria-current={index === taskIndex ? 'true' : undefined} className="pl-qbar__tab" key={entry.item.id}
          onClick={() => setTaskIndex(index)} type="button">
          <strong>{entry.label}</strong>
          <span>{countWords(essays[index])} words</span>
        </button>
      ))}
    </nav>
  ) : undefined

  return (
    <PlacementExamShell footer={footer} footerClassName="pl-exam__foot--qbar" group={group} instructions={section.snapshot?.instructions}
      onExit={onExit} partLabel={task.label}>
      <div className="pl-writing" key={item.id}>
        <section className="pl-panel pl-writing__task" aria-label="Đề bài">
          <div className="pl-panel__scroll">
            <p className="pl-writing__prompt">{item.question?.prompt}</p>
            {item.question?.images?.map((image) => <img alt={image.altText ?? 'Biểu đồ của đề bài'} className="pl-writing__chart" key={image.url} src={image.url} />)}
            {data ? <TaskData passage={data} title={dataTitle} /> : null}
          </div>
        </section>

        <section className="pl-panel pl-writing__editor" aria-label="Bài viết">
          <header className="pl-panel__head pl-panel__head--end">
            <span className="pl-writing__count" aria-live="polite">
              <PenLine aria-hidden="true" size={16} />
              <span>Word count: <strong>{words}</strong>/{minWords}</span>
            </span>
          </header>
          <div className="pl-panel__scroll">
            {labels.map((label, index) => (
              <label className="pl-writing__part" key={label}>
                <span>{label}</span>
                <Textarea
                  className="pl-writing__input"
                  disabled={finishing || locked}
                  onBlur={() => { if (!locked) void saveAnswer(item.id, answers[item.id] ?? '') }}
                  onChange={(event) => changePart(item.id, index, event.target.value)}
                  placeholder="Nhập phần viết của bạn ở đây"
                  rows={index === 0 || index === labels.length - 1 ? 3 : 5}
                  value={parts[index]}
                />
              </label>
            ))}
            {saveStates[item.id] === 'error' ? (
              <p className="lp-save lp-save--error"><CloudOff aria-hidden="true" size={14} />Chưa lưu được bản nháp, sẽ thử lại khi bạn nộp</p>
            ) : null}
          </div>
          {isLast ? (
            <footer className="pl-writing__foot">
              <p className="pl-writing__time">{countdown ? 'Còn lại:' : 'Thời gian:'}<strong>{formatHoursMinutesSeconds(countdown ? countdown.remainingSeconds : seconds)}</strong></p>
              <Button className="pl-writing__done" disabled={finishing} onClick={() => setConfirming(true)} type="button">
                {finishing ? <Loader2 aria-hidden="true" className="lp-spin" /> : <Check aria-hidden="true" />}Hoàn thành
              </Button>
              {error ? <p className="pl-writing__error lp-error" role="alert">{error}</p> : null}
            </footer>
          ) : null}
        </section>
      </div>

      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent className="lp-tokens pl-confirm">
          <DialogHeader>
            <DialogTitle>Nộp phần Writing?</DialogTitle>
            <DialogDescription>
              {emptyEssays > 0
                ? 'Bài viết đang để trống nên sẽ tính 0 điểm. Sau khi nộp, phần này không mở lại được.'
                : 'Sau khi nộp, phần này không mở lại được.'}
            </DialogDescription>
          </DialogHeader>
          <div className="pl-confirm__actions">
            <Button className="pl-btn" onClick={() => setConfirming(false)} type="button" variant="outline">Viết tiếp</Button>
            <Button className="pl-btn pl-btn--accent" onClick={() => { setConfirming(false); void finish() }} type="button">
              <Check aria-hidden="true" />Nộp phần này
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </PlacementExamShell>
  )
}

/** Task 1 data: rows written as `label | value | …` become a table card; any other text stays as paragraphs. */
function TaskData({ passage, title }: { passage: Passage; title: string }) {
  const lines = passage.paragraphs.flatMap((paragraph) => paragraph.text.split('\n')).map((line) => line.trim()).filter(Boolean)
  if (lines.length < 2 || !lines.every((line) => line.includes('|'))) {
    return <div className="pl-writing__data">{lines.map((line, index) => <p key={index}>{line}</p>)}</div>
  }
  const [head, ...rows] = lines.map((line) => line.split('|').map((cell) => cell.trim()))
  return (
    <figure className="pl-data-card">
      {title ? <figcaption>{title.charAt(0).toUpperCase() + title.slice(1)}</figcaption> : null}
      <div className="pl-data-card__scroll">
        <table className="pl-data-table">
          <thead><tr>{head.map((cell, index) => <th key={index} scope="col">{cell}</th>)}</tr></thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>{row.map((cell, index) => (index === 0 ? <th key={index} scope="row">{cell}</th> : <td key={index}>{cell}</td>))}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
