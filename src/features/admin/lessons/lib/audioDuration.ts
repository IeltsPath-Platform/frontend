const READ_TIMEOUT_MS = 10_000

/** The length of an audio file in whole seconds, read by the browser; null when the browser cannot play the file. */
export function readAudioSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const probe = document.createElement('audio')
    const finish = (seconds: number | null) => {
      window.clearTimeout(timer)
      URL.revokeObjectURL(url)
      resolve(seconds)
    }
    const timer = window.setTimeout(() => finish(null), READ_TIMEOUT_MS)
    probe.preload = 'metadata'
    probe.onloadedmetadata = () => finish(Number.isFinite(probe.duration) && probe.duration > 0 ? Math.ceil(probe.duration) : null)
    probe.onerror = () => finish(null)
    probe.src = url
  })
}
