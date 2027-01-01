import { apiDelete, apiGet, apiPostJson } from './client'

export interface ImageInfo {
  id: string
  name: string
  tag: string
  size: string
  inUsed: boolean
  createTime: string
}

export async function listImages(signal?: AbortSignal): Promise<ImageInfo[]> {
  const data = await apiGet<ImageInfo[] | null>('/api/images', signal)
  return Array.isArray(data) ? data : []
}

export async function removeImage(id: string, force = false): Promise<void> {
  await apiDelete(`/api/image/${encodeURIComponent(id)}?force=${force ? 'true' : 'false'}`)
}

export async function tagImage(source: string, target: string): Promise<{ source: string; target: string }> {
  return apiPostJson('/api/image/tag', { source, target })
}
