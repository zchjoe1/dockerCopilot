import { apiDelete, apiGet, apiPostJson } from './client'
import type { UpdateTaskResult } from './containers'

export async function listBackups(signal?: AbortSignal): Promise<string[]> {
  const data = await apiGet<string[] | null>('/api/container/listBackups', signal)
  return Array.isArray(data) ? data : []
}

export async function createBackup(): Promise<unknown> {
  return apiGet('/api/container/backup')
}

export async function backupToCompose(): Promise<unknown> {
  return apiGet('/api/container/backup2compose')
}

export async function restoreBackup(filename: string): Promise<UpdateTaskResult> {
  return apiPostJson<UpdateTaskResult>('/api/container/backups/restore', { filename })
}

export async function deleteBackup(filename: string): Promise<unknown> {
  return apiDelete(`/api/container/backups?filename=${encodeURIComponent(filename)}`)
}
