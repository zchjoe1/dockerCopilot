import { apiGet, apiPostMultipart } from './client'

export async function obtainIcons(): Promise<Record<string, string>> {
  const data = await apiGet<Record<string, string> | string | null>('/api/icons/')
  if (!data) return {}
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {}
    } catch {
      return {}
    }
  }
  return data
}

export async function uploadIcon(imageName: string, file: File): Promise<string> {
  const form = new FormData()
  form.append('imageName', imageName)
  form.append('file', file)
  return apiPostMultipart<string>('/api/icons/', form)
}
