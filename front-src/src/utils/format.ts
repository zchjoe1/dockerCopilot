import type { ContainerInfo } from '@/api'

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / Math.pow(1024, exp)
  return `${val >= 100 || exp === 0 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[exp]}`
}

export function formatCpu(cpu: number | null | undefined): string {
  if (cpu == null || !Number.isFinite(cpu)) return '—'
  if (cpu >= 100) return `${cpu.toFixed(0)}%`
  if (cpu >= 10) return `${cpu.toFixed(1)}%`
  return `${cpu.toFixed(2)}%`
}

export function parseImageRef(ref: string): { repo: string; tag: string; shortName: string } {
  const trimmed = (ref || '').trim()
  if (!trimmed) return { repo: '', tag: '', shortName: '' }

  // Remove digest if present
  const [withoutDigest] = trimmed.split('@')
  const lastColon = withoutDigest.lastIndexOf(':')
  const lastSlash = withoutDigest.lastIndexOf('/')

  let repo = withoutDigest
  let tag = ''
  if (lastColon > lastSlash) {
    repo = withoutDigest.slice(0, lastColon)
    tag = withoutDigest.slice(lastColon + 1)
  }

  const shortName = repo.includes('/') ? repo.slice(repo.lastIndexOf('/') + 1) : repo
  return { repo, tag, shortName }
}

export function resolveContainerIcon(
  container: ContainerInfo,
  customIcons: Record<string, string>,
): string | null {
  const candidates: string[] = []
  const img = container.usingImage || container.createImage || ''
  if (img) {
    const { repo, shortName } = parseImageRef(img)
    candidates.push(img, repo, shortName, shortName.toLowerCase())
  }
  if (container.name) {
    candidates.push(container.name, container.name.toLowerCase())
  }

  for (const key of candidates) {
    if (key && customIcons[key]) {
      return customIcons[key]
    }
  }
  return null
}

const AVATAR_GRADIENTS = [
  'from-[#0A84FF] to-[#5E5CE6]',
  'from-[#30D158] to-[#00C7BE]',
  'from-[#FF9F0A] to-[#FF375F]',
  'from-[#BF5AF2] to-[#5E5CE6]',
  'from-[#64D2FF] to-[#0A84FF]',
  'from-[#FF375F] to-[#FF9F0A]',
  'from-[#32ADE6] to-[#30D158]',
  'from-[#AC8E68] to-[#8E8E93]',
]

export function getAvatarGradient(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length]
}

export function translateContainerStatus(status: string): {
  label: string
  tone: 'running' | 'stopped' | 'warning'
} {
  const s = (status || '').toLowerCase()
  if (s === 'running') return { label: '运行中', tone: 'running' }
  if (s === 'restarting') return { label: '重启中', tone: 'warning' }
  if (s === 'paused') return { label: '已暂停', tone: 'warning' }
  if (s === 'created') return { label: '已创建', tone: 'stopped' }
  if (s === 'exited') return { label: '已停止', tone: 'stopped' }
  if (s === 'dead') return { label: '异常', tone: 'stopped' }
  return { label: status || '未知', tone: 'stopped' }
}

export function shortImageId(id: string): string {
  const clean = (id || '').replace(/^sha256:/i, '')
  return clean.slice(0, 12) || '—'
}

export function parseImageSizeMB(sizeText: string): number {
  const m = /^\s*([\d.]+)\s*(kb|mb|gb|tb|b)\s*$/i.exec(sizeText || '')
  if (!m) return 0
  const num = Number(m[1])
  if (!Number.isFinite(num)) return 0
  const unit = m[2].toLowerCase()
  if (unit === 'tb') return num * 1024 * 1024
  if (unit === 'gb') return num * 1024
  if (unit === 'mb') return num
  if (unit === 'kb') return num / 1024
  return num / (1024 * 1024)
}

export function formatApproxSizeMB(mb: number): string {
  if (!Number.isFinite(mb) || mb <= 0) return '0 MB'
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`
  return `${Math.round(mb)} MB`
}
