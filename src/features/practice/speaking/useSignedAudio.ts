import { useCallback, useRef, useState } from 'react'

/**
 * A recording played from a short-lived signed address. The address is asked for when the person first wants to listen, so
 * nothing is requested for a page that is only read; if the player cannot load it any more (a long break) the address is dropped
 * and asking again gives a new one. {@code seek} moves the player to a moment, loading the address first when it has not been
 * asked for yet, so a note can be opened straight away. Put {@code bindAudio} on the {@code <audio>} element as its ref.
 */
export function useSignedAudio(fetchUrl: () => Promise<string>) {
  const element = useRef<HTMLAudioElement | null>(null)
  /** A moment asked for before the address was there; taken once the player has loaded. */
  const pending = useRef<number | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const bindAudio = useCallback((audio: HTMLAudioElement | null) => { element.current = audio }, [])

  const load = useCallback(async () => {
    if (loading) return
    setLoading(true)
    setError('')
    try {
      setUrl(await fetchUrl())
    } catch {
      setError('Chưa tải được bản ghi này. Hãy thử lại.')
    } finally {
      setLoading(false)
    }
  }, [fetchUrl, loading])

  const play = useCallback((atMs: number) => {
    const audio = element.current
    if (!audio) return
    audio.currentTime = atMs / 1000
    void audio.play?.()?.catch?.(() => undefined)
  }, [])

  /** The player is on the page: take the moment that was asked for before it was. */
  const onReady = useCallback(() => {
    if (pending.current === null) return
    const atMs = pending.current
    pending.current = null
    play(atMs)
  }, [play])

  const seek = useCallback((atMs: number) => {
    if (url) { play(atMs); return }
    pending.current = atMs
    void load()
  }, [load, play, url])

  const fail = useCallback(() => {
    setUrl(null)
    setError('Không phát được bản ghi này. Hãy bấm Nghe lại để tải lại.')
  }, [])

  /** Moves the player by {@code deltaMs} (negative goes back), kept inside the recording; it neither starts nor stops playing. */
  const skip = useCallback((deltaMs: number) => {
    const audio = element.current
    if (!audio) return
    const end = Number.isFinite(audio.duration) ? audio.duration : Infinity
    audio.currentTime = Math.min(end, Math.max(0, audio.currentTime + deltaMs / 1000))
  }, [])

  /** The moment the player is at now, in milliseconds; 0 when it is not loaded. */
  const nowMs = useCallback(() => Math.round((element.current?.currentTime ?? 0) * 1000), [])
  const pause = useCallback(() => element.current?.pause?.(), [])

  return { bindAudio, url, loading, error, load, seek, skip, onReady, fail, nowMs, pause }
}
