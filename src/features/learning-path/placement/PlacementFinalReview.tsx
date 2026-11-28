import { useState } from 'react'
import { Check, ChevronDown, Loader2, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AnswerMap } from '~types/learningPath'
import { toApiError } from '../api'
import type { TestItem } from '../lib/attemptSnapshot'
import { groupAnsweredCount, groupQuestionCount, partLabel, type TestGroup } from './placementGroups'
import { SKILL_META, countWords, joinWritingParts, questionItems, readSpokenSeconds, readWritingParts, type SectionSkill } from './placementSkills'
import { getSpeakingRecordingUrl } from './speakingRecordingApi'
import { readSpeakingTakes } from './speakingTakes'

interface PlacementFinalReviewProps {
  attemptId: string
  groups: TestGroup[]
  answers: AnswerMap
  submitting: boolean
  error: string | null
  onSubmit: () => void
}

/**
 * The last screen before the test is handed in: every answer the learner gave, skill by skill. It is read-only, since a
 * finished part cannot be reopened, and shows no correct answers because nothing is graded yet.
 */
export function PlacementFinalReview({ attemptId, groups, answers, submitting, error, onSubmit }: PlacementFinalReviewProps) {
  const [takes] = useState(() => readSpeakingTakes(attemptId))

  return (
    <section className="pl-card pl-review" aria-labelledby="pl-review-title">
      <h2 className="pl-card__title" id="pl-review-title">Xem lại bài làm trước khi nộp</h2>
      <p className="pl-review__lead">Bạn đã hoàn thành tất cả các phần. Phần đã hoàn thành không sửa được nữa; bấm “Nộp bài” để hệ thống chấm.</p>

      {groups.map((group) => {
        const meta = SKILL_META[group.skill]
        const Icon = meta.icon
        return (
          <details className="pl-review__skill" key={group.id}>
            <summary>
              <Icon aria-hidden="true" size={20} />
              <strong>{meta.label}</strong>
              <span className="pl-review__count">Đã làm {groupAnsweredCount(group, answers)}/{groupQuestionCount(group)}</span>
              <ChevronDown aria-hidden="true" className="pl-review__chevron" size={18} />
            </summary>
            {group.sections.map((section, index) => (
              <div className="pl-review__part" key={section.id}>
                {group.sections.length > 1 ? <h3>{partLabel(section, index)}</h3> : null}
                <ul className="pl-review__list">
                  {questionItems(section).map((item) => (
                    <li key={item.id}>
                      <p className="pl-review__prompt"><strong>Câu {item.question?.number}.</strong> {item.question?.prompt}</p>
                      <ReviewedAnswer item={item} skill={group.skill} submissionId={takes[item.id]} value={answers[item.id]} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </details>
        )
      })}

      <footer className="pl-review__foot">
        {error ? <p className="lp-error" role="alert">{error}</p> : null}
        <Button className="pl-btn pl-btn--accent" disabled={submitting} onClick={onSubmit} type="button">
          {submitting ? <Loader2 aria-hidden="true" className="lp-spin" /> : <Check aria-hidden="true" />}
          {submitting ? 'Đang nộp bài…' : error ? 'Thử nộp lại' : 'Nộp bài'}
        </Button>
      </footer>
    </section>
  )
}

interface ReviewedAnswerProps {
  item: TestItem
  skill: SectionSkill
  value: string | undefined
  /** Speaking only: the submission that holds the recording. */
  submissionId: string | undefined
}

function ReviewedAnswer({ item, skill, value, submissionId }: ReviewedAnswerProps) {
  if (skill === 'SPEAKING') {
    if (readSpokenSeconds(value) === 0) return <p className="pl-review__empty">Bạn chưa ghi âm câu này.</p>
    return submissionId
      ? <RecordingPlayer number={item.question?.number} submissionId={submissionId} />
      : <p className="pl-review__empty">Đã ghi âm, nhưng không nghe lại được trên trình duyệt này.</p>
  }

  if (skill === 'WRITING') {
    const essay = joinWritingParts(readWritingParts(value))
    if (!essay) return <p className="pl-review__empty">Bạn chưa viết bài này.</p>
    return (
      <>
        <p className="pl-review__essay">{essay}</p>
        <p className="pl-review__words">{countWords(essay)} từ</p>
      </>
    )
  }

  const answer = (value ?? '').trim()
  if (!answer) return <p className="pl-review__empty">Chưa trả lời</p>
  const option = item.question?.options?.find((candidate) => candidate.value === answer)
  const shown = !option ? answer
    : option.label !== option.value && option.value.length === 1 ? `${option.value}. ${option.label}` : option.label
  return <p className="pl-review__answer">Bạn trả lời: <strong>{shown}</strong></p>
}

/** Asks for the link on demand; a link that has expired is simply asked for again. */
function RecordingPlayer({ submissionId, number }: { submissionId: string; number: number | undefined }) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      setUrl(await getSpeakingRecordingUrl(submissionId))
    } catch (reason) {
      setError(toApiError(reason).message)
    } finally {
      setLoading(false)
    }
  }

  if (url) {
    return (
      <audio autoPlay className="pl-speaking__playback" controls src={url}
        onError={() => { setUrl(null); setError('Không phát được bản ghi. Hãy bấm nghe lại.') }}>
        Trình duyệt không phát được bản ghi.
      </audio>
    )
  }

  return (
    <div className="pl-review__player">
      <Button aria-label={`Nghe lại câu ${number}`} className="pl-btn pl-btn--sm" disabled={loading} onClick={() => void load()} type="button" variant="outline">
        {loading ? <Loader2 aria-hidden="true" className="lp-spin" /> : <Volume2 aria-hidden="true" />}Nghe lại
      </Button>
      {error ? <p className="lp-error" role="alert">{error}</p> : null}
    </div>
  )
}
