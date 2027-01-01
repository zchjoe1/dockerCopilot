import { apiGet, apiPutJson } from './client'

export interface LocalVersionInfo {
  version: string
  buildDate?: string
}

export interface RemoteVersionInfo {
  remoteVersion: string
}

export async function getLocalVersion(signal?: AbortSignal): Promise<LocalVersionInfo> {
  return apiGet<LocalVersionInfo>('/api/version?type=local', signal)
}

export async function getRemoteVersion(signal?: AbortSignal): Promise<RemoteVersionInfo> {
  return apiGet<RemoteVersionInfo>('/api/version?type=remote', signal)
}

export async function updateProgram(): Promise<unknown> {
  return apiPutJson('/api/program')
}
