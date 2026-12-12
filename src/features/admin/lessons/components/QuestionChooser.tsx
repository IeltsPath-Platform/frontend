import { useEffect, useState } from 'react'
import { Eye, Pencil, X } from 'lucide-react'
import { AdminSwitch } from '../../components/AdminSwitch'
import { AdminError, AdminLoading } from '../../components/AdminState'
import { InfiniteCount, InfiniteSentinel } from '../../components/InfiniteSentinel'
import { useCursorList } from '../../lib/useCursorList'
import { searchQuestions } from '../../questions/api/questionApi'
import { SKILL_LABEL, STATUS_LABEL, TYPE_LABEL, statusBadgeClass } from '../../questions/lib/labels'
import { SKILLS } from '../../questions/types'
import type { LessonBlock } from '../types'
import { BlockQuestionDetail } from './BlockQuestionDetail'
import '../lessons.css'

export interface QuestionChooserProps {
  value: string[]
  onChange: (next: string[]) => void
  /** The questions the block already has, so their text can be shown without another call. */
  known: LessonBlock['questions']
  purpose?: 'LEARNING' | 'EXAM' | 'PLACEMENT'
  /** The owner already lists what is picked, so only the pool to choose from is shown. */
  hideSelected?: boolean
  /** Opens the picker on the skill of the lesson's topic. */
  defaultSkill?: string | null
  /** Lists only this skill and hides the skill filter: the owner can only take questions of one skill. */
  fixedSkill?: string | null
  /** Lists only questions no lesson block or package section holds yet, so every row can be used. */
  freeOnly?: boolean
  /** Replaces the line shown when no question is on offer. */
  emptyText?: string
  /** Requests the lesson exercise ownership and preview fields. Other chooser users omit it. */
  includeOwnershipPreview?: boolean
  blockId?: string
  lessonKnowledgePointIds?: string[]
}

const PAGE_SIZE = 25
type QuestionLabel = { code: string; questionId: string; stemExcerpt?: string }

/** Chooses questions from the published question bank. */
export function QuestionChooser({ value, onChange, known, purpose = 'LEARNING', hideSelected = false, defaultSkill, fixedSkill, freeOnly = false, emptyText,
  includeOwnershipPreview = false, blockId, lessonKnowledgePointIds }: QuestionChooserProps) {
  const [chosenSkill, setSkill] = useState(() => SKILLS.includes(defaultSkill as (typeof SKILLS)[number]) ? defaultSkill as string : '')
  const skill = fixedSkill ?? chosenSkill
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [onlyFree, setOnlyFree] = useState(false)
  const [onlyLessonPoints, setOnlyLessonPoints] = useState(Boolean(lessonKnowledgePointIds?.length))
  const [labels, setLabels] = useState<Record<string, QuestionLabel>>({})
  const [viewing, setViewing] = useState<{ questionId: string; questionVersionId: string } | null>(null)

  const code = search.trim()
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(code), 300)
    return () => window.clearTimeout(timer)
  }, [code])
  const requestCode = debouncedSearch
  const include = includeOwnershipPreview ? 'ownership,preview' : undefined
  const exceptBlockId = includeOwnershipPreview ? blockId : undefined
  const filteredPointIds = onlyLessonPoints ? lessonKnowledgePointIds ?? [] : []
  const filterKey = `exercise-questions|${purpose}|${skill}|${requestCode}|${include ?? ''}|${exceptBlockId ?? ''}|${onlyFree}|${filteredPointIds.join(',')}`
  const list = useCursorList(filterKey, async (cursor, signal) => {
    const result = await searchQuestions({
      status: 'PUBLISHED', purpose, skill, code: requestCode, size: PAGE_SIZE,
      ...(include ? { include } : {}), ...(exceptBlockId ? { exceptBlockId } : {}),
      ...((freeOnly || (includeOwnershipPreview && onlyFree)) ? { onlyFree: true } : {}),
      ...(filteredPointIds.length ? { knowledgePointIds: filteredPointIds } : {}),
    }, cursor, signal)
    if (!signal.aborted) {
      setLabels((existing) => {
        const next = { ...existing }
        for (const question of result.content) {
          if (question.currentPublishedVersionId) {
            next[question.currentPublishedVersionId] = {
              code: question.code,
              questionId: question.id,
              ...(question.stemExcerpt ? { stemExcerpt: question.stemExcerpt } : {}),
            }
          }
        }
        return next
      })
    }
    return result
  })
  const questions = list.items

  const filtered = Boolean(requestCode || onlyFree || filteredPointIds.length || (!fixedSkill && skill))
  const emptyLine = emptyText ?? (filtered
    ? 'Không có câu hỏi đã xuất bản nào khớp bộ lọc.'
    : 'Chưa có câu hỏi đã xuất bản dành cho bài học. Xuất bản câu hỏi ở mục Ngân hàng câu hỏi trước.')

  function toggle(versionId: string, checked: boolean) {
    onChange(checked ? [...value, versionId] : value.filter((id) => id !== versionId))
  }

  return (
    <div className="ls-questions">
      {hideSelected ? null : <section aria-label="Câu hỏi đã chọn" className="ls-questions__selection">
        <h4 className="adm-sec__title">Câu hỏi đã chọn<span className="adm-count">{value.length}</span></h4>
        <div className="adm-table-wrap ls-picked">
          <table className="adm-table ls-qtable">
            <thead>
              <tr><th className="adm-stt">STT</th><th>Đề bài</th><th>Trạng thái</th><th>Hành động</th></tr>
            </thead>
            <tbody>
              {value.length === 0 ? <tr><td className="adm-muted adm-kp-table__empty" colSpan={4}>Chưa chọn câu hỏi nào.</td></tr> : null}
              {value.map((versionId, index) => {
                const label = labels[versionId]
                const existing = known.find((question) => question.questionVersionId === versionId)
                const questionId = label?.questionId ?? existing?.questionId
                const stem = label?.stemExcerpt ?? existing?.stem ?? (label ? '' : `Phiên bản ${versionId}`)
                const status = existing?.status ?? (label ? 'PUBLISHED' : null)
                const name = label?.code ?? versionId
                return (
                  <tr key={versionId}>
                    <td className="adm-stt">{index + 1}</td>
                    <td className="ls-qtable__stem">
                      <div title={stem || undefined}>{label ? <code>{label.code}</code> : null}{label && stem ? ' · ' : ''}{stem}</div>
                    </td>
                    <td>{status ? <span className={statusBadgeClass(status)}>{STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status}</span> : '—'}</td>
                    <td className="ls-qtable__actions">
                      {questionId ? <button aria-label={`Xem chi tiết câu hỏi đã chọn: ${name}`} className="adm-icon-btn" onClick={() => setViewing({ questionId, questionVersionId: versionId })} title="Xem chi tiết" type="button"><Eye aria-hidden="true" size={16} /></button> : null}
                      {questionId ? <a aria-label={`Sửa câu hỏi đã chọn: ${name}`} className="adm-icon-btn" href={`/content-author/questions?edit=${questionId}`} rel="noreferrer" target="_blank" title="Sửa câu hỏi"><Pencil aria-hidden="true" size={16} /></a> : null}
                      <button aria-label={`Bỏ câu hỏi ${name}`} className="adm-icon-btn adm-icon-btn--danger" onClick={() => toggle(versionId, false)} title="Bỏ câu hỏi" type="button"><X aria-hidden="true" size={16} /></button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>}

      <h4 className="adm-sec__title ls-questions__bank">Ngân hàng câu hỏi</h4>
      <div className="ls-questions__filters">
        <label className="adm-field">
          <span>Tìm theo mã câu hỏi</span>
          <input className="adm-input" onChange={(event) => setSearch(event.target.value)} value={search} />
        </label>
        {fixedSkill ? null : <label className="adm-field">
          <span>Lọc kỹ năng</span>
          <select className="adm-select" onChange={(event) => setSkill(event.target.value)} value={skill}>
            <option value="">Tất cả</option>
            {SKILLS.map((item) => <option key={item} value={item}>{SKILL_LABEL[item]}</option>)}
          </select>
        </label>}
      </div>

      {includeOwnershipPreview || lessonKnowledgePointIds?.length ? <div className="ls-questions__switches">
        {includeOwnershipPreview ? <AdminSwitch checked={onlyFree} onChange={setOnlyFree}>Chỉ hiện câu còn trống</AdminSwitch> : null}
        {lessonKnowledgePointIds?.length ? <AdminSwitch checked={onlyLessonPoints} onChange={setOnlyLessonPoints}>Chỉ câu thuộc điểm kiến thức của bài</AdminSwitch> : null}
      </div> : null}

      {list.status === 'loading' && questions.length === 0 ? <AdminLoading label="Đang tải câu hỏi đã xuất bản…" /> : null}
      {list.status === 'error' ? <AdminError message={list.error ?? 'Không tải được câu hỏi.'} onRetry={list.reload} /> : null}
      {list.status === 'success' && questions.length === 0 ? <p className="adm-muted ls-questions__empty">{emptyLine}</p> : null}
      <ul aria-label="Danh sách câu hỏi" className="ls-questions__list">
        <InfiniteCount as="li" items={questions.length} noun="câu hỏi" total={list.total} />
        {questions.filter((question) => question.currentPublishedVersionId).map((question) => {
          const versionId = question.currentPublishedVersionId as string
          const checked = value.includes(versionId)
          const owned = includeOwnershipPreview && question.ownedElsewhere === true && !checked
          return (
            <li className={`ls-qrow${owned ? ' is-owned' : ''}${checked ? ' is-picked' : ''}`} key={question.id}>
              <label className="ls-qrow__pick">
                <input checked={checked} disabled={owned} onChange={(event) => toggle(versionId, event.target.checked)} type="checkbox" />
                <span className="ls-qrow__text">
                  {includeOwnershipPreview && question.stemExcerpt ? <span className="ls-questions__excerpt" title={question.stemExcerpt}>{question.stemExcerpt}</span> : null}
                  <span className="ls-qrow__meta">
                    {TYPE_LABEL[question.questionType] ?? question.questionType}
                    {question.skill ? ` · ${SKILL_LABEL[question.skill] ?? question.skill}` : ''} · <code>{question.code}</code>
                    {owned ? <span className="ls-questions__owned">Đã dùng ở nơi khác</span> : null}
                  </span>
                </span>
              </label>
              {includeOwnershipPreview && (question.knowledgePoints?.length ?? 0) > 0 ? <div aria-label="Knowledge point" className="ls-questions__knowledge-points">
                {question.knowledgePoints?.map((point) => <span className="adm-badge" key={point.code} title={point.name}>{point.code}</span>)}
                {question.knowledgePointTotal ? <span className="adm-muted">+{question.knowledgePointTotal - (question.knowledgePoints?.length ?? 0)}</span> : null}
              </div> : null}
              <button aria-label={`Xem nội dung câu hỏi ${question.code}`} className="adm-icon-btn ls-qrow__view" onClick={() => setViewing({ questionId: question.id, questionVersionId: versionId })} title="Xem nội dung" type="button"><Eye aria-hidden="true" size={16} /></button>
            </li>
          )
        })}
        <InfiniteSentinel as="li" hasMore={list.hasMore} itemCount={questions.length} loadingMore={list.loadingMore} moreError={list.moreError} noun="câu hỏi" onReachEnd={list.loadMore} onRetry={list.retryMore} resetKey={filterKey} />
      </ul>
      {viewing ? <BlockQuestionDetail {...viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  )
}
