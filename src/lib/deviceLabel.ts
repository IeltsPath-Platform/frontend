// Order matters: Edge and Opera also say "Chrome", and Chrome also says "Safari".
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\//, 'Edge'],
  [/OPR\//, 'Opera'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]

// iPhone and iPad user agents also say "like Mac OS X", so they come before macOS.
const SYSTEMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Windows/, 'Windows'],
  [/Android/, 'Android'],
  [/iPhone|iPad/, 'iOS'],
  [/Mac OS X/, 'macOS'],
  [/Linux/, 'Linux'],
]

/** A short "Chrome · Windows" for a user agent, or null when nothing in it is recognised. */
export function readDevice(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null
  const browser = BROWSERS.find(([pattern]) => pattern.test(userAgent))?.[1]
  const system = SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1]
  return [browser, system].filter(Boolean).join(' · ') || null
}

/** Table form of `readDevice`; callers keep the full string for a tooltip. */
export function deviceLabel(userAgent: string | null | undefined): string {
  if (!userAgent) return '—'
  return readDevice(userAgent) ?? 'Không rõ'
}
