import { apiGet, apiPostJson, apiPutJson } from './client'

export interface ComposeProject {
  name: string
  dir: string
  configFile: string
  size: number
  modTime: string
}

export interface ComposeListResponse {
  root: string
  bin: string
  available: boolean
  projects: ComposeProject[]
}

export type ComposeAction = 'up' | 'down' | 'restart' | 'pull' | 'config'

export async function listComposeProjects(signal?: AbortSignal): Promise<ComposeListResponse> {
  return apiGet<ComposeListResponse>('/api/compose', signal)
}

export async function readComposeFile(
  name: string,
  signal?: AbortSignal,
): Promise<{ project: ComposeProject; content: string }> {
  return apiGet(`/api/compose/file?name=${encodeURIComponent(name)}`, signal)
}

export async function saveComposeFile(name: string, content: string): Promise<{ backup: string }> {
  return apiPutJson('/api/compose/file', { name, content })
}

export async function applyCompose(
  name: string,
  action: ComposeAction,
): Promise<{ output: string; ok: boolean }> {
  return apiPostJson('/api/compose/apply', { name, action })
}
