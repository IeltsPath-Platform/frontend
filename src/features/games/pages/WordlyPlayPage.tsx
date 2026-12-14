import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Flame, Heart, Lightbulb, LogOut, Timer, Trophy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { useAuthSession } from '@/features/auth/authSession'
import { useWordlyMatch } from '../hooks/useWordlyMatch'
import { useWordClock } from '../hooks/useWordClock'
import { WordlyBoard } from '../components/WordlyBoard'
import { WordlyInput } from '../components/WordlyInput'
import { UsedLetters } from '../components/UsedLetters'
import { GameRanking } from '../components/GameRanking'
import { playerStatusLabel } from '../lib/playerStatusLabel'
import { letterStatusLabel } from '../lib/letterStatusLabel'
import { plainLetters, typeKey } from '../lib/wordlyInput'
import { Loading } from '@/components/loading/Loading'

export function WordlyPlayPage() {
  const { matchId = '' } = useParams()
  const { email } = useAuthSession()
  return <WordlyPlayContent key={`${email}:${matchId}`} matchId={matchId} />
}
type WordlyPlayContentProps = {
  matchId: string
}

function WordlyPlayContent({ matchId }: WordlyPlayContentProps) {
  const game = useWordlyMatch(matchId)
  const [draftState, setDraft] = useState({ wordId: '', value: '' })
  const [noticeState, setNotice] = useState<{
    key: string
    kind: 'short' | 'accented'
  } | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [leaveOpen, setLeaveOpen] = useState(false)
  const [hintOpen, setHintOpen] = useState(false)
  const word = game.word
  const seconds = useWordClock(word?.deadlineAt ?? null)
  const draftKey = word ? `${word.playerWordId}:${word.attemptsUsed}` : ''
  const draft = draftState.wordId === draftKey ? draftState.value : ''
  const blocked = game.busy || Boolean(game.pending)
  const multiplayer = game.match?.playerMode === 'MULTIPLAYER'
  const spectator =
    multiplayer &&
    game.ownPlayer &&
    !['ACTIVE', 'DISCONNECTED'].includes(game.ownPlayer.status)
  const notice = noticeState?.key === draftKey ? noticeState.kind : null
  const lastGuess = word?.guesses.reduce<(typeof word.guesses)[number] | null>(
    (last, guess) =>
      last && last.attemptNumber > guess.attemptNumber ? last : guess,
    null,
  )

  function type(value: string, accented: boolean) {
    setDraft({ wordId: draftKey, value })
    if (accented) setNotice({ key: draftKey, kind: 'accented' })
    else if (notice === 'short') setNotice(null)
  }
  function submitDraft() {
    if (!word || blocked) return
    if (draft.length === word.columns) void game.submit(draft)
    else setNotice({ key: draftKey, kind: 'short' })
  }
  /** Moves focus off the buttons so Enter sends the next guess; a focused input keeps it, with the phone keyboard. */
  function focusBoard() {
    if (!stage.current?.contains(document.activeElement))
      stage.current?.focus({ preventScroll: true })
  }
  function returnToBoard(event: Event) {
    if (!stage.current) return
    event.preventDefault()
    focusBoard()
  }
  const keyDown = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target
    if (
      !word ||
      leaveOpen ||
      hintOpen ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.isComposing ||
      (target instanceof HTMLElement &&
        (target.closest(
          'input,textarea,select,[contenteditable=true],[role=dialog]',
        ) ||
          (target.closest('button,a') && event.key === 'Enter')))
    )
      return
    if (event.key === 'Enter') {
      event.preventDefault()
      if (!event.repeat) submitDraft()
      return
    }
    const typed = typeKey('', event.key, word.columns)
    if (!typed) return
    event.preventDefault()
    if (blocked) return
    // A Vietnamese input method sends Backspace and the accented letter back to back, often before the page renders
    // again, so each key starts from the draft the previous key left rather than from the one last drawn.
    const key = draftKey
    const columns = word.columns
    setDraft((previous) => {
      const current = previous.wordId === key ? previous.value : ''
      return { wordId: key, value: typeKey(current, event.key, columns)?.draft ?? current }
    })
    if (typed.accented) setNotice({ key, kind: 'accented' })
    else setNotice((shown) => (shown?.kind === 'short' ? null : shown))
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
  return (
    <main className="games-page wordly-page">
      <header className="games-heading">
        <div>
          <p className="games-eyebrow">
            TRÒ CHƠI / WORDLY {multiplayer && '· NHIỀU NGƯỜI'}
          </p>
          <h1>{spectator ? 'Theo dõi trận đấu' : 'Đoán từ theo nghĩa'}</h1>
        </div>
        {game.ownPlayer?.status === 'FORFEITED' ? (
          <Button asChild variant="outline">
            <Link to="/games">Về trò chơi</Link>
          </Button>
        ) : (
          <Button
            variant="outline"
            disabled={game.busy}
            onClick={() => setLeaveOpen(true)}
          >
            <LogOut aria-hidden="true" />
            Thoát trò chơi
          </Button>
        )}
      </header>
      {multiplayer && (
        <p className="games-muted" role="status">
          {game.connected
            ? 'Đang kết nối trực tiếp'
            : 'Đang nối lại kết nối · Vẫn đồng bộ định kỳ. Thời gian trận tiếp tục chạy.'}
        </p>
      )}
      {game.loading && <Loading label="Đang tải lượt chơi…" />}
      {game.error && (
        <div className="games-alert" role="alert">
          <p>{game.error}</p>
          <Button
            variant="outline"
            disabled={game.busy}
            onClick={() =>
              game.pending
                ? void game.submit(game.pending.guess)
                : void game.refresh()
            }
          >
            {game.pending ? 'Thử lại lượt đoán' : 'Đồng bộ lại'}
          </Button>
        </div>
      )}
      {game.pending && !game.busy && (
        <div className="games-notice" role="status">
          <p>Lượt đoán đang chờ xác nhận. Thử lại sẽ gửi đúng request cũ.</p>
          <Button
            disabled={game.busy}
            onClick={() => void game.submit(game.pending?.guess ?? '')}
          >
            Thử lại lượt đoán đang chờ
          </Button>
        </div>
      )}
      <div
        className={`wordly-match-layout${multiplayer && game.ranking ? ' wordly-match-layout-multiplayer' : ''}`}
      >
        <div className="wordly-play-column">
          {spectator && (
            <section className="wordly-arena" role="status">
              <h2>{playerStatusLabel[game.ownPlayer!.status]}</h2>
              <p>
                Bạn đã đạt <strong>{game.ownPlayer!.totalScore} điểm</strong>.
                Trận đấu vẫn tiếp tục; xếp hạng sẽ được chốt khi cả trận kết
                thúc.
              </p>
              <p>Bạn có thể ở lại theo dõi bảng xếp hạng.</p>
            </section>
          )}
          {!game.loading && !word && !spectator && (
            <Link to="/games">Về danh sách trò chơi</Link>
          )}
          {word && (
            <>
              <section className="wordly-hud" aria-label="Trạng thái lượt chơi">
                <span>
                  <Heart aria-hidden="true" /> Mạng{' '}
                  <strong>
                    {word.player.livesRemaining}/
                    {game.room?.settings?.initialLives ?? '–'}
                  </strong>
                </span>
                <span>
                  <Timer aria-hidden="true" />
                  {seconds === null
                    ? 'Không giới hạn thời gian'
                    : seconds === 0
                      ? 'Đang đồng bộ hết giờ…'
                      : `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`}
                </span>
                <span>
                  <Trophy aria-hidden="true" /> Điểm{' '}
                  <strong>{word.player.totalScore}</strong>
                </span>
                <span>
                  <Flame aria-hidden="true" /> Chuỗi{' '}
                  <strong>{word.player.currentStreak}</strong>
                </span>
                <span>
                  Từ{' '}
                  <strong>
                    {word.wordNumber}/{word.wordLimit ?? '∞'}
                  </strong>
                </span>
              </section>
              <section className="wordly-arena" aria-label="Bảng đoán từ">
                <p className="games-eyebrow">ĐOÁN TỪ MANG NGHĨA</p>
                <h2>{word.meaning}</h2>
                <p className="games-muted">
                  {word.columns} chữ · {word.maxAttempts} lượt đoán. Hết hàng
                  hoặc hết giờ mới mất 1 mạng.
                </p>
                <div
                  className="wordly-board-stage"
                  ref={stage}
                  tabIndex={-1}
                >
                  <WordlyBoard
                    word={word}
                    draft={draft}
                    revealing={game.revealing}
                  />
                  <WordlyInput
                    draft={draft}
                    draftKey={draftKey}
                    columns={word.columns}
                    describedBy={notice ? 'wordly-input-notice' : undefined}
                    onType={(text) => {
                      if (blocked) return
                      const { letters, accented } = plainLetters(text)
                      type(letters.slice(0, word.columns), accented)
                    }}
                    onSubmit={submitDraft}
                  />
                </div>
                <p className="sr-only" aria-live="polite">
                  {lastGuess &&
                    `Lượt ${lastGuess.attemptNumber}: ${[...lastGuess.guess]
                      .map(
                        (letter, col) =>
                          `${letter} ${letterStatusLabel[lastGuess.letters[col]]}`,
                      )
                      .join(', ')}.`}
                </p>
                {notice ? (
                  <p
                    id="wordly-input-notice"
                    className="wordly-input-error"
                    role="alert"
                  >
                    {notice === 'short'
                      ? `Từ này có ${word.columns} chữ cái.`
                      : 'Bộ gõ tiếng Việt đang bật nên có thể mất chữ. Hãy chuyển sang tiếng Anh.'}
                  </p>
                ) : (
                  <p className="games-muted wordly-input-hint">
                    <span className="is-touch">Chạm vào bảng để nhập.</span>
                    <span className="is-keyboard">
                      Gõ bằng bàn phím, nhấn Enter để gửi.
                    </span>
                  </p>
                )}
                <div className="wordly-legend">
                  <span className="CORRECT">Đúng vị trí</span>
                  <span className="PRESENT">Sai vị trí</span>
                  <span className="ABSENT">Không có</span>
                </div>
                {game.feedback &&
                  game.feedback.playerWordId !== word.playerWordId && (
                    <p className="games-muted" role="status">
                      Từ trước:{' '}
                      {game.feedback.wordStatus === 'SOLVED'
                        ? `${game.feedback.guess} · +${game.feedback.points.total} điểm`
                        : 'Chưa giải được'}
                    </p>
                  )}
                <UsedLetters statuses={word.keyboard} />
                <div className="games-actions">
                  <Button
                    disabled={blocked || draft.length !== word.columns}
                    // Keeps focus where it is, so the phone keyboard stays open.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      submitDraft()
                      focusBoard()
                    }}
                  >
                    Gửi từ đoán
                  </Button>
                  <Button
                    variant="outline"
                    disabled={
                      game.busy ||
                      Boolean(game.pending) ||
                      word.guesses.length === 0
                    }
                    onClick={() => setHintOpen(true)}
                  >
                    <Lightbulb />
                    {game.hint ? 'Xem gợi ý đã dùng' : 'Gợi ý · 1 lần/từ'}
                  </Button>
                </div>
                <p className="games-muted">
                  {word.timeEnabled
                    ? 'Điểm bằng số giây còn lại'
                    : 'Mỗi từ đúng: 100 điểm'}{' '}
                  · Từ đúng thứ 3 liên tiếp trở đi: +50 điểm/từ.
                </p>
              </section>
            </>
          )}
        </div>
        {multiplayer && game.ranking && (
          <aside
            className="wordly-ranking-sidebar"
            aria-label="Xếp hạng trận đấu"
          >
            <GameRanking
              ranking={game.ranking}
              ownUserId={game.ownPlayer?.userId}
            />
          </aside>
        )}
      </div>
      <Dialog open={hintOpen} onOpenChange={setHintOpen}>
        <DialogContent onCloseAutoFocus={returnToBoard}>
          <DialogHeader>
            <DialogTitle>Gợi ý cho từ hiện tại</DialogTitle>
            <DialogDescription>
              Mỗi từ chỉ được dùng một lần. Gợi ý không trừ điểm, mạng hoặc lượt
              đoán.
            </DialogDescription>
          </DialogHeader>
          {game.hint ? (
            <>
              <p>
                Hàng gần nhất: <strong>{game.hint.sourceGuess}</strong>
              </p>
              <div
                className="wordly-hint-row"
                aria-label="Hàng đoán sau khi lật gợi ý"
              >
                {[...game.hint.sourceGuess].map((letter, col) => (
                  <span
                    key={col}
                    className={`wordly-cell ${col === game.hint?.revealedCell.column ? 'CORRECT' : (game.hint?.sourceLetters[col] ?? '')}`}
                  >
                    {col === game.hint?.revealedCell.column
                      ? game.hint.revealedCell.letter
                      : letter}
                  </span>
                ))}
              </div>
              <p className="games-notice">
                Chữ <strong>{game.hint.revealedCell.letter}</strong> ở ô thứ{' '}
                <strong>{game.hint.revealedCell.column + 1}</strong> là đúng vị
                trí.
              </p>
              <p>Đã dùng 1/1 gợi ý cho từ này.</p>
            </>
          ) : (
            <>
              <p>
                Lật vị trí trái nhất chưa được đoán đúng, xét toàn bộ lịch sử
                hợp lệ.
              </p>
              <Button
                disabled={game.busy}
                onClick={() => void game.revealHint()}
              >
                {game.busy ? 'Đang lấy gợi ý…' : 'Lật một chữ'}
              </Button>
            </>
          )}
          {game.error && <p role="alert">{game.error}</p>}
        </DialogContent>
      </Dialog>
      <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <DialogContent
          className="gap-6 p-6 sm:p-8"
          onCloseAutoFocus={returnToBoard}
        >
          <DialogHeader>
            <DialogTitle>Thoát trò chơi?</DialogTitle>
            <DialogDescription className="leading-relaxed">
              {multiplayer
                ? 'Bạn giữ điểm và vẫn có tên trong bảng xếp hạng với trạng thái đã rời trận. Những người còn lại tiếp tục chơi theo điều kiện kết thúc trận.'
                : 'Trò chơi sẽ kết thúc. Bạn giữ nguyên số điểm đã đạt.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              className="min-h-12 w-full rounded-xl px-5 text-base sm:w-auto"
              disabled={game.busy}
              onClick={() => setLeaveOpen(false)}
            >
              Tiếp tục chơi
            </Button>
            <Button
              className="min-h-12 w-full rounded-xl px-5 text-base font-semibold sm:w-auto"
              disabled={game.busy}
              onClick={async () => {
                await game.leave()
                setLeaveOpen(false)
              }}
            >
              {game.busy ? 'Đang thoát…' : 'Thoát trò chơi'}
            </Button>
          </div>
          {game.error && <p role="alert">{game.error}</p>}
        </DialogContent>
      </Dialog>
    </main>
  )
}
