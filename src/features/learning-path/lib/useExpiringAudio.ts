import { useRef, useState, type RefObject } from 'react'

/**
 * A signed audio address stops working after a while. When the player cannot load it, this asks once for the current
 * one and goes on from where the learner was; a file that never loads is not asked for again.
 */
export function useExpiringAudio(ref: RefObject<HTMLAudioElement | null>, src: string, refresh?: () => Promise<string | null>) {
  const [renewed, setRenewed] = useState<{ from: string; url: string } | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const url = renewed?.from === src ? renewed.url : src
  // The address a new one was asked for, until something loads again.
  const asked = useRef<string | null>(null)
  const position = useRef<{ time: number; playing: boolean } | null>(null)

  async function onError() {
    if (!refresh || asked.current === src) {
      setFailedUrl(url)
      return
    }
    asked.current = src
    const element = ref.current
    position.current = element ? { time: element.currentTime, playing: !element.paused } : null
    try {
      const next = await refresh()
      if (next && next !== url) {
        setRenewed({ from: src, url: next })
        return
      }
    } catch {
      // The old address stays and the player reports the failure.
    }
    position.current = null
    setFailedUrl(url)
  }

  function onLoadedMetadata() {
    asked.current = null
    setFailedUrl(null)
    const element = ref.current
    const resume = position.current
    position.current = null
    if (!element || !resume) return
    if (resume.time > 0) element.currentTime = resume.time
    if (resume.playing) void element.play()?.catch(() => undefined)
  }

  return { url, failed: failedUrl === url, onError, onLoadedMetadata }
}
