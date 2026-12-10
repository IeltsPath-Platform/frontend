/** A mock exam's quarter is written `2026-Q4`; this is how people read it. */
export function examQuarterLabel(quarter: string) {
  const match = /^(\d{4})-Q([1-4])$/.exec(quarter)
  return match ? `Quý ${match[2]}/${match[1]}` : quarter
}

/** The quarters an author can choose: from the next one back over two years, newest first. */
export function examQuarterOptions(now = new Date()) {
  const next = now.getFullYear() * 4 + Math.floor(now.getMonth() / 3) + 1
  return Array.from({ length: 10 }, (_, index) => {
    const quarter = next - index
    return `${Math.floor(quarter / 4)}-Q${(quarter % 4) + 1}`
  })
}