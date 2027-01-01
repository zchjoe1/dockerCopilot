export interface ApiEnvelope<T = unknown> {
  code: number
  msg: string
  data: T
}

export class ApiError extends Error {
  code: number
  status?: number
  data?: unknown

  constructor(message: string, code = -1, status?: number, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.data = data
  }
}

export const TOKEN_STORAGE_KEY = 'docker_copilot_token'

let authInflight: Promise<string | null> | null = null

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY)
  } catch {
    return null
  }
}

export function setStoredToken(token: string) {
  try {
    localStorage.setItem(TOKEN_STORAGE_KEY, token)
  } catch {
    // ignore storage quota / privacy mode errors
  }
}

export async function ensureAuthToken(forceRefresh = false): Promise<string | null> {
  const existing = getStoredToken()
  if (existing && !forceRefresh) return existing

  if (authInflight) return authInflight

  authInflight = (async () => {
    try {
      const form = new FormData()
      form.append('secretKey', '')
      const res = await fetch('/api/auth', { method: 'POST', body: form })
      const json = (await res.json()) as ApiEnvelope<{ jwt?: string }>
      const jwt = json?.data?.jwt
      if (jwt) {
        setStoredToken(jwt)
        return jwt
      }
      return null
    } catch {
      return null
    } finally {
      authInflight = null
    }
  })()

  return authInflight
}

async function rawRequest<T>(
  url: string,
  init: RequestInit = {},
  retryOn401 = true,
): Promise<ApiEnvelope<T>> {
  const token = getStoredToken()
  const headers = new Headers(init.headers)
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
  }

  const res = await fetch(url, { ...init, headers })

  if (res.status === 401 && retryOn401) {
    const newToken = await ensureAuthToken(true)
    if (newToken) {
      return rawRequest<T>(url, init, false)
    }
  }

  const text = await res.text()
  let parsed: ApiEnvelope<T> | null = null
  try {
    parsed = text ? (JSON.parse(text) as ApiEnvelope<T>) : null
  } catch {
    throw new ApiError(
      res.ok ? '服务端返回了非 JSON 响应' : `请求失败 (${res.status})`,
      res.status,
      res.status,
    )
  }

  if (!parsed) {
    throw new ApiError(`空响应 (${res.status})`, res.status, res.status)
  }

  // 后端部分逻辑（如 /api/containers）未显式设置 Code，默认零值为 0；其余成功为 200
  const okCode = parsed.code === 0 || parsed.code === 200
  if (!res.ok || !okCode) {
    throw new ApiError(
      parsed.msg || `请求失败 (${parsed.code || res.status})`,
      parsed.code ?? res.status,
      res.status,
      parsed.data,
    )
  }

  return parsed
}

export async function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await rawRequest<T>(url, { method: 'GET', signal })
  return res.data
}

export async function apiPostJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await rawRequest<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  return res.data
}

export async function apiPostForm<T>(
  url: string,
  fields?: Record<string, string | number | boolean>,
): Promise<T> {
  const params = new URLSearchParams()
  if (fields) {
    for (const [k, v] of Object.entries(fields)) {
      params.set(k, String(v))
    }
  }
  const res = await rawRequest<T>(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: params.toString(),
  })
  return res.data
}

export async function apiPutJson<T>(url: string, body?: unknown): Promise<T> {
  const res = await rawRequest<T>(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  return res.data
}

export async function apiDelete<T>(url: string): Promise<T> {
  const res = await rawRequest<T>(url, { method: 'DELETE' })
  return res.data
}

export async function apiPostMultipart<T>(url: string, formData: FormData): Promise<T> {
  const res = await rawRequest<T>(url, {
    method: 'POST',
    body: formData,
  })
  return res.data
}
