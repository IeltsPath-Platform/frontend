import { GameNoticeDialog } from '../components/GameNoticeDialog'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Heart, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  GameSettingsForm,
  RocketSettingsForm,
} from '../components/GameSettingsForm'
import { gameApi } from '../api/gameApi'
import type { ActiveGame, CreateRoomInput, GameRoom } from '../types/game'
import { HttpError } from '@/lib/httpClient'
import { startSoloRoom } from '../lib/startSoloRoom'
import { ActiveGameDialog } from '../components/ActiveGameDialog'
import { WordFilterFields } from '../components/WordFilterFields'
import { gameErrorMessage } from '../lib/gameErrorMessage'
import {
  ANY_WORDS,
  useWordFilters,
  wordFilterError,
  wordlyRequiredWords,
} from '../lib/wordFilters'
import { activeGamePath, isActiveGameConflict } from '../lib/activeGame'
import { gameName, playPath, setupPath, type GameType } from '../lib/gameRoutes'
import {
  ROCKET_ROOM_DEFAULTS,
  rocketQuestionCountError,
  wordLimitError,
  type RocketRoomSettings,
} from '../lib/rocketRoomSettings'
import '../games-room.css'

/** Wordly sets up solo and multiplayer; Rocket only multiplayer rooms (solo has its own full-screen card). */
export function GameSetupPage({ gameType = 'WORDLY' }: { gameType?: GameType }) {
  const [params] = useSearchParams()
  if (gameType === 'ROCKET' && params.get('mode') !== 'MULTIPLAYER')
    return <Navigate replace to={setupPath('ROCKET', 'SOLO')} />
  return <SetupContent gameType={gameType} />
}

function SetupContent({ gameType }: { gameType: GameType }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const rocket = gameType === 'ROCKET'
  const playerMode =
    params.get('mode') === 'MULTIPLAYER' ? 'MULTIPLAYER' : 'SOLO'
  const [rocketValue, setRocketValue] =
    useState<RocketRoomSettings>(ROCKET_ROOM_DEFAULTS)
  const [value, setValue] = useState<CreateRoomInput>({
    playerMode,
    initialLives: 4,
    playMode: 'FINITE',
    wordLimit: 10,
    timeEnabled: true,
  })
  const [wordFilter, setWordFilter] = useState(ANY_WORDS)
  const wordFilters = useWordFilters(gameType)
  const requiredWords = rocket
    ? (rocketValue.questionCount ?? 0)
    : wordlyRequiredWords(value.wordLimit)
  const wordError = wordFilterError(
    wordFilters.filters,
    wordFilter,
    requiredWords,
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [tried, setTried] = useState(false)
  // A number that is not valid is refused under its input once the form was sent.
  const countError = rocket ? rocketQuestionCountError(rocketValue.questionCount) : null
  const limitError = !rocket && value.playMode === 'FINITE' ? wordLimitError(value.wordLimit) : null
  const submitting = useRef(false)
  const pendingSoloRoom = useRef<GameRoom | null>(null)
  const lifetime = useRef<AbortController | null>(null)
  const [activeGame, setActiveGame] = useState<ActiveGame | null>(null)
  const [replacing, setReplacing] = useState(false)
  const [replaceError, setReplaceError] = useState('')
  // True while the dialog was opened by the check on page load, so leaving does not also start a game.
  const [remindedOnLoad, setRemindedOnLoad] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    gameApi
      .activeGame(controller.signal)
      .then((active) => {
        if (!controller.signal.aborted && active) {
          setRemindedOnLoad(true)
          setReplaceError('')
          setActiveGame(active)
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  /** checkActive=false only after the user chose to leave their previous room. */
  async function submit(checkActive: boolean) {
    if (submitting.current || wordError) return
    setTried(true)
    if (countError || limitError) return
    submitting.current = true
    const signal = lifetime.current?.signal
    setPending(true)
    setError('')
    try {
      if (checkActive) {
        const active = await gameApi.activeGame(signal)
        signal?.throwIfAborted()
        if (active) {
          setRemindedOnLoad(false)
          setReplaceError('')
          setActiveGame(active)
          return
        }
      }
      if (rocket) {
        const room = await gameApi.createRocketRoom({
          playerMode: 'MULTIPLAYER',
          questionCount: rocketValue.questionCount ?? 0,
          initialLives: rocketValue.initialLives,
          secondsPerQuestion: rocketValue.secondsPerQuestion,
          ...wordFilter,
        })
        signal?.throwIfAborted()
        navigate(`/games/rooms/${room.id}`)
        return
      }
      if (playerMode === 'SOLO') {
        let room = pendingSoloRoom.current
        if (room) {
          try {
            room = await gameApi.room(room.id)
            signal?.throwIfAborted()
          } catch (cause) {
            if (!(cause instanceof HttpError) || cause.status !== 404) {
              throw cause
            }
            pendingSoloRoom.current = null
            room = null
          }
        }
        if (
          room?.status === 'WAITING' &&
          (room.settings?.initialLives !== value.initialLives ||
            room.settings?.playMode !== value.playMode ||
            room.settings?.wordLimit !== value.wordLimit ||
            room.settings?.timeEnabled !== value.timeEnabled ||
            (room.settings?.cefrLevel ?? null) !== wordFilter.cefrLevel ||
            (room.settings?.topicId ?? null) !== wordFilter.topicId)
        ) {
          await gameApi.leaveRoom(room.id)
          signal?.throwIfAborted()
          pendingSoloRoom.current = null
          room = null
        }
        if (!room) {
          room = await gameApi.createRoom({
            ...value,
            ...wordFilter,
            playerMode,
          })
          pendingSoloRoom.current = room
          signal?.throwIfAborted()
        }
        const match = await startSoloRoom(room, signal)
        signal?.throwIfAborted()
        pendingSoloRoom.current = null
        navigate(playPath(gameType, match.matchId), {
          replace: true,
        })
        return
      }
      const room = await gameApi.createRoom({
        ...value,
        ...wordFilter,
        playerMode,
      })
      signal?.throwIfAborted()
      navigate(`/games/rooms/${room.id}`)
    } catch (cause) {
      if (signal?.aborted) return
      if (isActiveGameConflict(cause)) {
        // Another tab joined or created a room after the check above.
        const active = await gameApi.activeGame(signal).catch(() => null)
        if (signal?.aborted) return
        if (active) {
          setRemindedOnLoad(false)
          setReplaceError('')
          setActiveGame(active)
          return
        }
      }
      if (cause instanceof HttpError && cause.code === 'NOT_ENOUGH_WORDS') {
        setError(gameErrorMessage(cause))
        return
      }
      setError(
        playerMode === 'SOLO'
          ? 'Chưa bắt đầu được lượt chơi. Vui lòng kiểm tra kết nối và thử lại.'
          : 'Không tạo được phòng. Vui lòng kiểm tra kết nối và thử lại.',
      )
    } finally {
      submitting.current = false
      if (!signal?.aborted) setPending(false)
    }
  }

  async function replaceActiveGame() {
    if (replacing) return
    setReplacing(true)
    setReplaceError('')
    try {
      await gameApi.leaveActiveGame()
      if (lifetime.current?.signal.aborted) return
      setActiveGame(null)
      if (!remindedOnLoad) await submit(false)
    } catch {
      if (!lifetime.current?.signal.aborted)
        setReplaceError(
          'Chưa rời được phòng cũ. Vui lòng kiểm tra kết nối và thử lại.',
        )
    } finally {
      if (!lifetime.current?.signal.aborted) setReplacing(false)
    }
  }
  return (
    <main className="game-room-page game-setup-page">
      <Link className="game-back" to="/games">
        <ArrowLeft size={18} /> Trò chơi
      </Link>
      <header className="game-page-heading">
        <span className="game-eyebrow">
          {gameName[gameType].toUpperCase()} ·{' '}
          {playerMode === 'SOLO' ? 'CHƠI ĐƠN' : 'NHIỀU NGƯỜI'}
        </span>
        <h1>
          {playerMode === 'SOLO'
            ? 'Chơi theo nhịp của bạn'
            : 'Tạo phòng cùng bạn bè'}
        </h1>
        <p>Thiết lập lượt chơi và thử sức với những từ mới.</p>
      </header>
      <div className="game-setup-grid">
        <section className="game-panel">
          <h2>
            <Heart size={21} /> Cấu hình {gameName[gameType]}
          </h2>
          <form
            noValidate
            className="game-form"
            aria-busy={pending}
            onSubmit={(event) => {
              event.preventDefault()
              void submit(true)
            }}
          >
            {rocket ? (
              <RocketSettingsForm
                value={rocketValue}
                onChange={setRocketValue}
                disabled={pending}
                questionCountError={tried ? countError : null}
              />
            ) : (
              <GameSettingsForm
                value={{ ...value, playerMode }}
                onChange={setValue}
                disabled={pending}
                wordLimitError={tried ? limitError : null}
              />
            )}
            <WordFilterFields
              value={wordFilter}
              onChange={setWordFilter}
              required={requiredWords}
              state={wordFilters}
              disabled={pending}
            />
            <GameNoticeDialog message={error} onClose={() => setError('')} />
            <ActiveGameDialog
              game={activeGame}
              busy={replacing}
              error={replaceError}
              replaceLabel={remindedOnLoad ? 'Rời phòng cũ' : 'Tạo phòng mới'}
              onRejoin={() => {
                if (!activeGame) return
                setActiveGame(null)
                navigate(activeGamePath(activeGame))
              }}
              onReplace={() => void replaceActiveGame()}
              onClose={() => setActiveGame(null)}
            />
            <Button
              type="submit"
              disabled={pending || Boolean(wordError)}
              className="game-primary-action"
            >
              <Play size={18} />
              {playerMode === 'SOLO'
                ? pending
                  ? 'Đang bắt đầu…'
                  : 'Bắt đầu chơi'
                : pending
                  ? 'Đang tạo phòng…'
                  : 'Tạo phòng chơi'}
            </Button>
          </form>
        </section>
        {rocket ? (
          <aside className="game-panel game-howto">
            <span className="game-eyebrow">CÁCH CHƠI</span>
            <h2>Một nghĩa. Ba hành tinh.</h2>
            <p>
              Mỗi câu hiện nghĩa tiếng Việt và ba từ tiếng Anh. Mọi người cùng
              trả lời một câu; chọn đúng và nhanh được thêm tới 100 điểm.
            </p>
            <p>Sai hoặc hết giờ mất một mạng. Hết mạng thì xem tiếp đến hết trận.</p>
            <p className="game-note">
              Tối đa 4 người. Tất cả sẵn sàng để chủ phòng bắt đầu.
            </p>
          </aside>
        ) : (
          <aside className="game-panel game-howto">
            <span className="game-eyebrow">CÁCH CHƠI</span>
            <h2>Một gợi ý. Một từ mới.</h2>
            <div className="game-letter-demo" aria-hidden="true">
              {'WORDLY'.split('').map((letter, index) => (
                <span key={index}>{letter}</span>
              ))}
            </div>
            <p>
              Đoán từ tiếng Anh dựa trên nghĩa. Từ có N chữ cái sẽ có N+1 lượt
              đoán.
            </p>
            <p>
              Đúng liên tiếp từ 3 từ: thêm 50 điểm mỗi từ. Đoán sai một hàng không
              mất mạng và không ngắt chuỗi.
            </p>
            {playerMode === 'MULTIPLAYER' && (
              <p className="game-note">
                Tối đa 4 người, cùng một chuỗi từ và tiến độ riêng. Tất cả sẵn
                sàng để chủ phòng bắt đầu.
              </p>
            )}
          </aside>
        )}
      </div>
    </main>
  )
}
