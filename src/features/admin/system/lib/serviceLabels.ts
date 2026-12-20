import type { Service } from '../types'

export const SERVICE_STATUS_LABEL: Record<Service['status'], string> = {
  UP: 'Đang hoạt động',
  DOWN: 'Ngừng hoạt động',
  UNKNOWN: 'Chưa xác định',
  OUT_OF_SERVICE: 'Tạm dừng',
}

/** `LEARNING-SERVICE` as `Learning`. */
export function serviceLabel(serviceId: string) {
  const label = serviceId.replace(/-SERVICE$/, '').replace(/-/g, ' ').toLowerCase()
  return label.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())
}

export function fastestResponseMs(service: Service): number | null {
  const durations = service.instances.map((instance) => instance.responseMs).filter((value): value is number => value != null)
  return durations.length ? Math.min(...durations) : null
}

export function fastestResponse(service: Service) {
  const fastest = fastestResponseMs(service)
  return fastest === null ? '—' : `${fastest} ms`
}
