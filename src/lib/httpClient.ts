import { API_BASE_URL, REQUEST_TIMEOUT_MS } from './env'

type ErrorBody = {
  status?: number
  message?: string
  detail?: string
  code?: string
  path?: string
  details?: Record<string, string> | null
  reviews?: unknown
}

export class HttpError extends Error {
  readonly status: number
  readonly body: unknown
  readonly code: string | null

  constructor(status: number, message: string, body: unknown = null, code: string | null = null) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.body = body
    this.code = code
  }

  get isNetworkError() {
    return this.status === 0
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  auth?: boolean
  signal?: AbortSignal
  /** Override default REQUEST_TIMEOUT_MS (e.g. writing grade ≥60s). */
  timeoutMs?: number
  headers?: Record<string, string>
}

type TokenPair = { accessToken: string; refreshToken?: string }

const NETWORK_ERROR_MESSAGE = 'Không kết nối được hệ thống. Kiểm tra mạng rồi thử lại.'
const FALLBACK_ERROR_MESSAGE = 'Có lỗi xảy ra, vui lòng thử lại.'

/** Access token lives in memory only; refresh relies on HttpOnly cookie. */
let accessToken: string | null = null
let sessionExpiredListener: (() => void) | null = null
let refreshInFlight: Promise<string | null> | null = null

export function getAccessToken() {
  return accessToken
}

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function clearAccessToken() {
  accessToken = null
}

export function onSessionExpired(listener: (() => void) | null) {
  sessionExpiredListener = listener
}

async function send(path: string, options: RequestOptions, bearer?: string | null, accept = 'application/json'): Promise<Response> {
  if (options.signal?.aborted) throw new DOMException('Yêu cầu đã bị hủy.', 'AbortError')
  const headers: Record<string, string> = { Accept: accept }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body !== undefined && !isFormData) headers['Content-Type'] = 'application/json'
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  Object.assign(headers, options.headers)

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  options.signal?.addEventListener('abort', () => controller.abort())

  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined
        ? undefined
        : isFormData
          ? options.body as FormData
          : JSON.stringify(options.body),
      credentials: 'include',
      signal: controller.signal,
    })
  } catch {
    if (controller.signal.aborted) throw new DOMException('Yêu cầu đã bị hủy.', 'AbortError')
    throw new HttpError(0, NETWORK_ERROR_MESSAGE)
  } finally {
    clearTimeout(timeout)
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

async function parse<T>(response: Response): Promise<T> {
  const text = await response.text()
  const data = text ? safeJson(text) : null

  if (!response.ok) {
    const body = (data ?? {}) as ErrorBody
    const message = body.detail || body.message || FALLBACK_ERROR_MESSAGE
    throw new HttpError(response.status, message, data, body.code ?? null)
  }
  return data as T
}

/** A failure that says nothing about the session: no answer, a timeout, or a server that cannot serve right now. */
export function isTemporaryFailure(error: unknown): boolean {
  return !(error instanceof HttpError) || error.status === 0 || error.status === 429 || error.status >= 500
}

async function refreshAccessToken(): Promise<string | null> {
  try {
    // Cookie-first: empty body lets the gateway/user-service read refresh_token cookie.
    const response = await send('/auth/refresh', { method: 'POST', body: {} })
    const pair = await parse<TokenPair>(response)
    accessToken = pair.accessToken
    return pair.accessToken
  } catch (error) {
    if (isTemporaryFailure(error)) throw error
    accessToken = null
    return null
  }
}

function refreshOnce() {
  refreshInFlight ??= refreshAccessToken().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

async function requestResponse(path: string, options: RequestOptions, accept?: string): Promise<Response> {
  if (!options.auth) return send(path, options, null, accept)

  const current = accessToken
  if (!current) {
    const refreshed = await refreshOnce()
    if (!refreshed) {
      sessionExpiredListener?.()
      throw new HttpError(401, 'Phiên đăng nhập đã hết hạn.')
    }
    return send(path, options, refreshed, accept)
  }

  const response = await send(path, options, current, accept)
  if (response.status !== 401) return response

  const latest = accessToken
  const refreshed = latest && latest !== current ? latest : await refreshOnce()
  if (!refreshed) {
    sessionExpiredListener?.()
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.')
  }
  const retry = await send(path, options, refreshed, accept)
  if (retry.status === 401) {
    accessToken = null
    sessionExpiredListener?.()
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.')
  }
  return retry
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return parse<T>(await requestResponse(path, options))
}

const SPREADSHEET_ACCEPT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function apiDownload(path: string, options: { signal?: AbortSignal; accept?: string } = {}): Promise<Blob> {
  const response = await requestResponse(path, { auth: true, signal: options.signal }, options.accept ?? SPREADSHEET_ACCEPT)
  if (!response.ok) await parse<unknown>(response)
  return response.blob()
}

/** Boot helper: try cookie refresh. False when there is no session; throws when the server cannot say. */
export async function tryRestoreSession(): Promise<boolean> {
  if (accessToken) return true
  const token = await refreshOnce()
  return token !== null
}
