/** The queue a dead-letter queue belongs to, without the owning service's prefix: `content.user-deleted.v1` → `user-deleted.v1`. */
export function shortQueueName(queue: string, serviceKey: string) {
  const prefixes = [`${serviceKey}.`, `${serviceKey}s.`]
  const prefix = prefixes.find((candidate) => queue.startsWith(candidate))
  return prefix ? queue.slice(prefix.length) : queue
}

/** Puts the reason a consumer gave in words an administrator reads at a glance; the raw reason stays available beside it. */
export function describeFailure(failure: string | null) {
  if (!failure) return 'Không ghi lại lý do'
  if (failure === 'contract violation') return 'Sai định dạng event (vi phạm hợp đồng)'
  const exhausted = /^exhausted after (\d+) attempts?: (.+)$/.exec(failure)
  if (exhausted) return `Xử lý lỗi ${exhausted[1]} lần liên tiếp (${exhausted[2]})`
  return failure
}

export function formatFailedAt(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.valueOf()) ? '—' : date.toLocaleString('vi-VN')
}
