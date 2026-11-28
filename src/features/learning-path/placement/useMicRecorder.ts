import { useEffect, useRef, useState } from 'react'

export type MicState = 'idle' | 'recording' | 'recorded' | 'unavailable'

/**
 * Records the microphone in the browser. The backend stores only a reference to a recording (there is no upload yet),
 * so the audio is kept as a local object URL for playback.
 */
export function useMicRecorder() {
  const [state, setState] = useState<MicState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [audioUrl, setAudioUrl] = useState<string | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<number | null>(null)
  const startedAt = useRef(0)
  const chunks = useRef<Blob[]>([])
  const onStopped = useRef<((length: number, recording: Blob) => void) | null>(null)
  const urlRef = useRef<string | null>(null)
  const recordingId = useRef(crypto.randomUUID())
  /**
   * Counts every start and reset. A start that waited for the microphone while another start or a reset came is stale:
   * it gives the microphone back instead of recording, so no second clock is left running to cut a later answer short.
   */
  const generation = useRef(0)

  useEffect(() => {
    const id = recordingId.current
    window.dispatchEvent(new CustomEvent('study-recording', { detail: { id, active: state === 'recording' } }))
    return () => { window.dispatchEvent(new CustomEvent('study-recording', { detail: { id, active: false } })) }
  }, [state])

  function clearTimer() {
    if (timer.current !== null) window.clearInterval(timer.current)
    timer.current = null
  }

  function releaseUrl() {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    urlRef.current = null
  }

  useEffect(() => () => {
    clearTimer()
    stream.current?.getTracks().forEach((track) => track.stop())
    releaseUrl()
  }, [])

  /**
   * @param maxSeconds stops on its own after this long.
   * @param whenStopped gets the length and the audio of the finished take; the hook's own `audioUrl` is replaced by the
   * next take, so a caller that must keep several takes holds on to the blob itself.
   * @returns false when the microphone cannot be used.
   */
  async function start(maxSeconds: number, whenStopped?: (length: number, recording: Blob) => void): Promise<boolean> {
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setState('unavailable')
      return false
    }
    const mine = ++generation.current
    let granted: MediaStream
    try {
      granted = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      if (mine === generation.current) setState('unavailable')
      return false
    }
    if (mine !== generation.current) {
      granted.getTracks().forEach((track) => track.stop())
      return false
    }
    // A take still running is dropped, with its clock, before this one starts.
    discardActive()
    stream.current = granted
    releaseUrl()
    setAudioUrl(null)
    chunks.current = []
    onStopped.current = whenStopped ?? null
    const next = new MediaRecorder(stream.current)
    next.ondataavailable = (event) => { if (event.data.size > 0) chunks.current.push(event.data) }
    next.onstop = () => {
      clearTimer()
      stream.current?.getTracks().forEach((track) => track.stop())
      const length = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000))
      const recording = new Blob(chunks.current, { type: next.mimeType || 'audio/webm' })
      urlRef.current = URL.createObjectURL(recording)
      setAudioUrl(urlRef.current)
      setSeconds(length)
      setState('recorded')
      onStopped.current?.(length, recording)
    }
    recorder.current = next
    startedAt.current = Date.now()
    setSeconds(0)
    const clock = window.setInterval(() => {
      // Only the clock of the take on air may stop it.
      if (recorder.current !== next) {
        window.clearInterval(clock)
        return
      }
      const elapsed = Math.floor((Date.now() - startedAt.current) / 1000)
      setSeconds(elapsed)
      if (elapsed >= maxSeconds) stop()
    }, 250)
    timer.current = clock
    next.start()
    setState('recording')
    return true
  }

  function stop() {
    clearTimer()
    if (recorder.current?.state === 'recording') recorder.current.stop()
  }

  /** Stops the take on air without turning it into a recording, and gives the microphone back. */
  function discardActive() {
    clearTimer()
    const active = recorder.current
    if (active?.state === 'recording') {
      const held = stream.current
      active.onstop = () => held?.getTracks().forEach((track) => track.stop())
      active.stop()
    }
  }

  function reset() {
    // A start still waiting for the microphone must not record once it gets it.
    generation.current += 1
    discardActive()
    releaseUrl()
    setAudioUrl(null)
    setSeconds(0)
    setState((current) => (current === 'unavailable' ? current : 'idle'))
  }

  return { state, seconds, audioUrl, start, stop, reset }
}
