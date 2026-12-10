import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { HttpError } from '@/lib/httpClient'
import type { PracticeCard, PracticeMode, SkillType } from '@/types/practice'
import { PracticeNavbar } from '../components/PracticeNavbar'
import { PracticeSidebar } from '../components/PracticeSidebar'
import { PracticeTestCard } from '../components/PracticeTestCard'
import { PracticeCardSkeleton } from '../components/PracticeCardSkeleton'
import { preloadImages } from '../lib/preloadImages'
import { PracticeModeModal } from '../components/PracticeModeModal'
import { CompletedTestDialog } from '../components/CompletedTestDialog'
import { SpeakingReadyModal } from '../components/SpeakingReadyModal'
import { WritingModeModal } from '../components/WritingModeModal'
import type { WritingMode } from '../writing/writingApi'
import {
  findSubmittedAttemptId,
  getCatalogProgress,
  getPracticeFormats,
  searchReadingTests,
  startReadingAttempt,
} from '../reading/readingPracticeApi'
import type { PracticeFormatCount, ReadingTestCard } from '../reading/readingPracticeApi'
import { progressKey, submissionsByKey, toCatalogKeyFilter } from '../lib/progressKeys'
import { practiceFormatLabel } from '../lib/practiceFormatLabels'
import {
  PRACTICE_SKILL_CONFIG,
  defaultPracticePart,
  parsePracticeSkill,
  partBadge,
  toScopeAndPart,
} from '../lib/practiceSkillConfig'
import type { PracticePart } from '../lib/practiceSkillConfig'
import { StatusArt } from '@/components/StatusArt'
import { useAuthSession } from '@/features/auth/authSession'
import { PremiumUpgradeDialog } from '../components/PremiumUpgradeDialog'
import { isEntitlementUnavailable, isPremiumRequired } from '../lib/premiumErrors'
import { useToast } from '@/components/toast/toastContext'
import '../reading/reading-practice.css'
import '../practice-catalog-responsive.css'

type CatalogTab = 'uncompleted' | 'completed'

const PAGE_SIZE = 9
/** How long the skeleton waits for the photos of the cards before it shows the cards anyway. */
const IMAGE_WAIT_MS = 2500
/** Skeleton cards while the list loads: two rows of the three-column grid. */
const SKELETON_COUNT = 6

export interface PracticeCatalogPageProps {
  /** Opens the workspace of a skill that is not wired to attempts yet (everything except Reading). */
  onOpenTest: (skill: SkillType, testId: string, mode: PracticeMode) => void
}

function errorMessage(error: unknown) {
  if (error instanceof HttpError) return error.message
  return 'Không tải được thư viện đề. Vui lòng thử lại.'
}

function formatDuration(seconds: number | null) {
  if (!seconds) return 'Thời gian linh hoạt'
  const minutes = Math.round(seconds / 60)
  return minutes >= 60 ? `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}` : `${minutes} phút`
}

/** The part a link asks for, when the skill has it; otherwise the first part the skill offers. */
function partFromParam(value: string | null, config: typeof PRACTICE_SKILL_CONFIG[SkillType]): PracticePart {
  if (value === 'full' && config.hasFull) return 'full'
  const number = Number(value)
  return config.parts.includes(number) ? number : defaultPracticePart(config)
}

function cardKey(card: ReadingTestCard) {
  return `${card.packageId}:${card.scope === 'FULL' ? 'full' : (card.parts[0]?.partNo ?? 'part')}`
}

/** The key the progress list names a finished test by. */
function doneKey(card: ReadingTestCard) {
  return progressKey(card.packageId, card.scope === 'FULL' ? null : (card.parts[0]?.partNo ?? null))
}

export function PracticeCatalogPage({ onOpenTest }: PracticeCatalogPageProps) {
  const [searchParams] = useSearchParams()
  const skill = parsePracticeSkill(searchParams.get('skill'))
  // A new skill starts with its own part, formats and page.
  return <PracticeCatalog key={skill} skill={skill} onOpenTest={onOpenTest} />
}

function PracticeCatalog({ skill, onOpenTest }: PracticeCatalogPageProps & { skill: SkillType }) {
  const session = useAuthSession()
  const { toast } = useToast()
  const navigate = useNavigate()
  const config = PRACTICE_SKILL_CONFIG[skill]
  const [searchParams] = useSearchParams()
  // A link from a result ("Reading › Passage 2") opens the catalog on that part: ?part=2 or ?part=full.
  const [part, setPart] = useState<PracticePart>(() => partFromParam(searchParams.get('part'), config))
  const [tab, setTab] = useState<CatalogTab>('uncompleted')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [formats, setFormats] = useState<PracticeFormatCount[]>([])
  // When the formats endpoint is unavailable the filter falls back to the formats seen on the loaded cards.
  const [formatsUnavailable, setFormatsUnavailable] = useState(false)
  const [seenFormats, setSeenFormats] = useState<string[]>([])
  const [selectedFormats, setSelectedFormats] = useState<string[]>(() =>
    (searchParams.get('format') ?? '').split(',').filter((code) => /^[A-Z][A-Z_]{0,39}$/.test(code)).slice(0, 10))
  const [cards, setCards] = useState<ReadingTestCard[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modeCard, setModeCard] = useState<ReadingTestCard | null>(null)
  const [readyCard, setReadyCard] = useState<ReadingTestCard | null>(null)
  // A card of the "done" tab asks what to do with it: see the result, or do the test again.
  const [doneCard, setDoneCard] = useState<ReadingTestCard | null>(null)
  // Speaking and Writing name the graded answer of each finished test; Reading and Listening look it up on request.
  const [doneSubmissions, setDoneSubmissions] = useState<Map<string, string>>(() => new Map())
  const [findingResult, setFindingResult] = useState(false)
  const [doneError, setDoneError] = useState('')
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState('')
  const [reload, setReload] = useState(0)
  const [plansOpen, setPlansOpen] = useState(false)

  const { scope, partNo } = toScopeAndPart(part)
  const formatKey = selectedFormats.join(',')

  useEffect(() => {
    const controller = new AbortController()
    void getPracticeFormats(config.apiSkill, controller.signal)
      .then((result) => { setFormats(result); setFormatsUnavailable(false) })
      .catch(() => {
        if (controller.signal.aborted) return
        setFormats([])
        setFormatsUnavailable(true)
      })
    return () => controller.abort()
  }, [config.apiSkill])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim().slice(0, 100)), 300)
    return () => window.clearTimeout(timeout)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    queueMicrotask(() => {
      if (controller.signal.aborted) return
      setLoading(true)
      setError('')
    })
    const requestedScope = scope
    const requestedPart = partNo
    const currentPage = page
    const requestedFormats = formatKey ? formatKey.split(',') : []
    void getCatalogProgress(requestedScope, controller.signal, config.apiSkill).then((progress) => {
      if (!controller.signal.aborted) setDoneSubmissions(submissionsByKey(progress.completed ?? []))
      const keys = (progress.completed ?? []).map(({ packageId, partNo: donePart }) => ({ packageId, partNo: donePart }))
      const progressFilter = toCatalogKeyFilter(tab, keys)
      if (progressFilter === 'EMPTY') return { totalElements: 0, page: currentPage, size: PAGE_SIZE, items: [] as ReadingTestCard[] }
      return searchReadingTests({
        skill: config.apiSkill,
        scope: requestedScope,
        ...(requestedScope === 'PART' && requestedPart ? { partNo: requestedPart } : {}),
        ...(requestedFormats.length ? { formats: requestedFormats } : {}),
        ...(debouncedQuery ? { query: debouncedQuery } : {}),
        ...progressFilter,
        page: currentPage,
        size: PAGE_SIZE,
      }, controller.signal)
    }).then(async (result) => {
      // The cards appear together with their photos: the skeleton stays until the photos are in (or 2.5 s have passed).
      await preloadImages(result.items.map((item) => item.coverUrl), IMAGE_WAIT_MS, controller.signal)
      return result
    }).then((result) => {
      if (controller.signal.aborted) return
      setCards(result.items)
      setTotal(result.totalElements)
      setSeenFormats((current) => [...new Set([...current, ...result.items.flatMap((item) => item.formats)])])
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) setError(errorMessage(cause))
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [config.apiSkill, scope, partNo, tab, debouncedQuery, formatKey, page, reload])

  const formatOptions = useMemo<PracticeFormatCount[]>(
    () => formatsUnavailable ? seenFormats.map((code) => ({ code, sectionCount: 0 })) : formats,
    [formats, formatsUnavailable, seenFormats],
  )

  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / PAGE_SIZE)), [total])

  // Without the formats endpoint the backend cannot filter, so the selected formats are applied to the loaded page.
  const visibleCards = useMemo(
    () => formatsUnavailable && selectedFormats.length
      ? cards.filter((card) => card.formats.some((format) => selectedFormats.includes(format)))
      : cards,
    [cards, formatsUnavailable, selectedFormats],
  )

  const practiceCards = useMemo(() => visibleCards.map((card): PracticeCard => {
    // A Speaking part is paced by the answer clock, so its card shows no minutes.
    const meta = skill === 'speaking'
      ? `${card.questionCount} ${config.unit}`
      : `${card.questionCount} ${config.unit} · ${formatDuration(card.timeLimitSeconds)}`
    return {
      id: cardKey(card),
      title: card.title,
      passageBadge: partBadge(config, card.scope, card.parts[0]?.partNo ?? partNo),
      skill,
      imageUrl: card.coverUrl ?? undefined,
      bulletPoints: [
        ...card.formats.slice(0, 3).map(practiceFormatLabel),
        meta,
      ],
      formatLabels: card.formats.slice(0, 3).map(practiceFormatLabel),
      meta,
      questionsCount: card.questionCount,
      requiredFeatureKey: card.requiredFeatureKey,
      isPremium: session.tier === 'PREMIUM',
    }
  }), [visibleCards, config, partNo, skill, session.tier])

  function selectPart(next: PracticePart) {
    setPart(next)
    setPage(0)
  }

  function toggleFormat(code: string) {
    setSelectedFormats((current) => current.includes(code) ? current.filter((item) => item !== code) : [...current, code])
    setPage(0)
  }

  function openMode(card: PracticeCard) {
    const found = visibleCards.find((item) => cardKey(item) === card.id)
    if (!found) return
    setStartError('')
    if (tab !== 'completed' && found.requiredFeatureKey && session.tier !== 'PREMIUM') {
      setPlansOpen(true)
      return
    }
    // A finished test asks what to do with it: see the result of its graded answer, or do it again.
    if (tab === 'completed') {
      setDoneError('')
      setDoneCard(found)
      return
    }
    // Speaking has a single workspace, so there is no interface to choose: the learner only confirms they are ready.
    if (skill === 'speaking') {
      setReadyCard(found)
      return
    }
    setModeCard(found)
  }

  /** Opens the result of the learner's latest submitted attempt of the test. */
  function viewResult(card: ReadingTestCard) {
    if (findingResult) return
    setDoneError('')
    // Speaking and Writing know the graded answer already: its result page opens directly.
    if (skill === 'speaking' || skill === 'writing') {
      const submissionId = doneSubmissions.get(doneKey(card))
      if (submissionId) navigate(`/practice/${skill}/submissions/${submissionId}/result`)
      else setDoneError('Không tìm thấy bài làm đã chấm của đề này.')
      return
    }
    setFindingResult(true)
    void findSubmittedAttemptId(config.apiSkill, card, card.scope === 'PART' ? partNo : undefined).then((attemptId) => {
      if (attemptId) navigate(`/practice/${skill}/attempts/${attemptId}/result`)
      else setDoneError('Không tìm thấy bài làm đã nộp của đề này.')
    }).catch((reason: unknown) => {
      setDoneError(errorMessage(reason))
    }).finally(() => setFindingResult(false))
  }

  /** "Làm lại" goes through the same choice of interface as a test that was never done. */
  function redo(card: ReadingTestCard) {
    setDoneCard(null)
    setStartError('')
    // Speaking has no interface to choose: the learner only confirms they are ready, as for a test never done.
    if (skill === 'speaking') setReadyCard(card)
    else setModeCard(card)
  }

  /** A Writing task opens its own workspace: the learner picks free writing or the step-by-step guide. */
  function startWriting(card: ReadingTestCard, mode: WritingMode) {
    const target = card.parts.find((item) => item.partNo === partNo) ?? card.parts[0]
    if (!target) return
    navigate(`/practice/writing/tasks/${card.packageVersionId}/${target.sectionId}?mode=${mode}`)
  }

  /** The parts of a Speaking test in order, and the one that opens first: the chosen part, or the first of a full test. */
  function speakingTarget(card: ReadingTestCard) {
    const ordered = [...card.parts].sort((a, b) => (a.partNo ?? 0) - (b.partNo ?? 0))
    const target = card.scope === 'PART' ? ordered.find((item) => item.partNo === partNo) ?? ordered[0] : ordered[0]
    return { ordered, target }
  }

  /** A Speaking part opens the recording workspace; a full test lists its parts so each leads to the next. */
  function startSpeaking(card: ReadingTestCard) {
    const { ordered, target } = speakingTarget(card)
    if (!target) return
    const parts = card.scope === 'PART' ? '' : `?parts=${ordered.map((item) => item.sectionId).join(',')}`
    navigate(`/practice/speaking/tasks/${card.packageVersionId}/${target.sectionId}${parts}`)
  }

  function startTest(card: ReadingTestCard, mode: PracticeMode) {
    // Reading and Listening run on real attempts; any other skill opens its own workspace.
    if (skill !== 'reading' && skill !== 'listening') {
      onOpenTest(skill, card.packageId, mode)
      return
    }
    if (starting) return
    setStarting(true)
    setStartError('')
    void startReadingAttempt(card, mode, card.scope === 'PART' ? partNo : undefined).then((attempt) => {
      navigate(`/practice/${skill}/attempts/${attempt.id}?mode=${attempt.mode === 'TIMED' ? 'exam' : 'practice'}`)
    }).catch((reason: unknown) => {
      if (isPremiumRequired(reason)) {
        setPlansOpen(true)
        setStarting(false)
        return
      }
      if (isEntitlementUnavailable(reason)) {
        toast({ title: reason.message, tone: 'error' })
        setStarting(false)
        return
      }
      setStartError(errorMessage(reason))
      setStarting(false)
    })
  }

  return (
    <div className="practice-light-root">
      <PracticeNavbar activeTab="practice" />

      <div className="practice-main-shell">
        <div className="practice-layout-grid">
          <PracticeSidebar
            currentSkill={skill}
            selectedPart={part}
            onSelectPart={selectPart}
            formats={formatOptions}
            selectedFormats={selectedFormats}
            onToggleFormat={toggleFormat}
          />

          <main className="practice-catalog-main">
            <div className="practice-controls-row">
              <div className="practice-segmented-tabs" role="tablist" aria-label="Trạng thái bài luyện">
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'uncompleted'}
                  className={`tab-pill-btn ${tab === 'uncompleted' ? 'active' : ''}`}
                  onClick={() => { setTab('uncompleted'); setPage(0) }}
                >
                  Bài chưa làm
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'completed'}
                  className={`tab-pill-btn ${tab === 'completed' ? 'active' : ''}`}
                  onClick={() => { setTab('completed'); setPage(0) }}
                >
                  Bài đã làm
                </button>
              </div>

              <div className="practice-pill-search">
                <Search size={16} className="search-pill-icon" aria-hidden="true" />
                <label className="sr-only" htmlFor="practice-search-input">Tìm tên bài tập</label>
                <input
                  id="practice-search-input"
                  type="text"
                  maxLength={100}
                  placeholder="Tìm tên bài tập"
                  value={query}
                  onChange={(event) => { setQuery(event.target.value); setPage(0) }}
                  className="search-pill-input"
                />
              </div>
            </div>

            {error && (
              <StatusArt compact kind="error" message={error} title="Chưa tải được danh sách đề">
                <button className="home-orange-cta" type="button" onClick={() => setReload((current) => current + 1)}>Thử lại</button>
              </StatusArt>
            )}

            {loading && (
              <div className="practice-visual-grid" aria-label="Đang tải đề" aria-busy="true">
                {Array.from({ length: SKELETON_COUNT }, (_, item) => <PracticeCardSkeleton key={item} />)}
              </div>
            )}

            {!loading && !error && practiceCards.length === 0 && (
              <StatusArt
                compact
                kind={tab === 'completed' ? 'empty' : 'no-results'}
                message={tab === 'completed'
                  ? 'Hoàn thành một đề để xem lại tại đây.'
                  : `Thử đổi ${config.partLabel}, dạng bài hoặc từ khóa tìm kiếm.`}
                title={tab === 'completed' ? 'Bạn chưa làm bài nào ở mục này' : 'Chưa có đề phù hợp'}
              />
            )}

            {!loading && !error && practiceCards.length > 0 && (
              <div className="practice-visual-grid">
                {practiceCards.map((view) => (
                  <PracticeTestCard key={view.id} card={view} onClick={openMode} />
                ))}
              </div>
            )}

            {!loading && !error && total > PAGE_SIZE && (
              <nav className="reading-pagination" aria-label="Phân trang đề">
                <button type="button" disabled={page === 0} onClick={() => setPage((current) => current - 1)}>Trước</button>
                <span>Trang {page + 1} / {pageCount}</span>
                <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((current) => current + 1)}>Sau</button>
              </nav>
            )}
          </main>
        </div>
      </div>

      {doneCard && (
        <CompletedTestDialog
          key={cardKey(doneCard)}
          title={practiceCards.find((view) => view.id === cardKey(doneCard))?.title ?? doneCard.title}
          busy={findingResult}
          error={doneError}
          onViewResult={() => viewResult(doneCard)}
          onRedo={() => redo(doneCard)}
          onClose={() => setDoneCard(null)}
        />
      )}

      {readyCard && (
        <SpeakingReadyModal
          key={cardKey(readyCard)}
          title={practiceCards.find((view) => view.id === cardKey(readyCard))?.title ?? readyCard.title}
          partNo={readyCard.scope === 'PART' ? speakingTarget(readyCard).target?.partNo ?? null : null}
          questionCount={readyCard.questionCount}
          timeLimitSeconds={readyCard.timeLimitSeconds}
          onClose={() => setReadyCard(null)}
          onConfirm={() => startSpeaking(readyCard)}
        />
      )}

      {modeCard && skill === 'writing' && (
        <WritingModeModal
          key={cardKey(modeCard)}
          title={practiceCards.find((view) => view.id === cardKey(modeCard))?.title ?? modeCard.title}
          onClose={() => setModeCard(null)}
          onConfirm={(mode) => startWriting(modeCard, mode)}
        />
      )}

      {modeCard && skill !== 'writing' && (
        <PracticeModeModal
          key={cardKey(modeCard)}
          isOpen
          card={practiceCards.find((view) => view.id === cardKey(modeCard)) ?? null}
          defaultMode="exam"
          busy={starting}
          error={startError}
          examDisabledReason={modeCard.timeLimitSeconds ? undefined : 'Đề này chưa có giới hạn thời gian nên chưa thể dùng giao diện Thi thật.'}
          onClose={() => setModeCard(null)}
          onConfirmMode={(mode) => startTest(modeCard, mode)}
        />
      )}
      <PremiumUpgradeDialog open={plansOpen} onClose={() => setPlansOpen(false)} />
    </div>
  )
}
