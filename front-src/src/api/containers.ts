import { apiGet, apiPostForm } from './client'

export interface ContainerInfo {
  id: string
  status: string
  name: string
  usingImage: string
  createImage: string
  createTime: string
  runningTime: string
  haveUpdate: boolean
  ports?: string[] | null
  networkMode?: string | null
  cpuPercent?: number | null
  memUsed?: number | null
  memLimit?: number | null
  memPercent?: number | null
}

export interface UpdateTaskResult {
  taskID: string
}

export interface TaskProgress {
  taskID: string
  percentage: number
  message: string
  name: string
  detailMsg: string
  isDone: boolean
}

export async function listContainers(signal?: AbortSignal): Promise<ContainerInfo[]> {
  const data = await apiGet<ContainerInfo[] | null>('/api/containers', signal)
  return Array.isArray(data) ? data : []
}

export async function startContainer(id: string): Promise<void> {
  await apiPostForm(`/api/container/${encodeURIComponent(id)}/start`)
}

export async function stopContainer(id: string): Promise<void> {
  await apiPostForm(`/api/container/${encodeURIComponent(id)}/stop`)
}

export async function restartContainer(id: string): Promise<void> {
  await apiPostForm(`/api/container/${encodeURIComponent(id)}/restart`)
}

export async function renameContainer(id: string, newName: string): Promise<void> {
  await apiPostForm(`/api/container/${encodeURIComponent(id)}/rename`, { newName })
}

export async function updateContainer(
  id: string,
  payload: { imageNameAndTag: string; containerName: string },
): Promise<UpdateTaskResult> {
  return apiPostForm<UpdateTaskResult>(`/api/container/${encodeURIComponent(id)}/update`, {
    imageNameAndTag: payload.imageNameAndTag,
    containerName: payload.containerName,
  })
}

export async function getTaskProgress(taskId: string): Promise<TaskProgress> {
  return apiGet<TaskProgress>(`/api/progress/${encodeURIComponent(taskId)}`)
}
