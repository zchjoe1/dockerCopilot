import { apiGet } from './client'

export interface LogContainerItem {
  id: string
  name: string
  state: string
  image: string
}

export interface LogLineEvent {
  time?: string
  stream: string
  line: string
}

export async function listLogContainers(signal?: AbortSignal): Promise<LogContainerItem[]> {
  const data = await apiGet<LogContainerItem[] | null>('/api/logs/containers', signal)
  return Array.isArray(data) ? data : []
}

export function buildLogStreamUrl(container: string, tail = 200, follow = true): string {
  const params = new URLSearchParams({
    container,
    tail: String(tail),
    follow: follow ? '1' : '0',
  })
  return `/api/logs/stream?${params.toString()}`
}
