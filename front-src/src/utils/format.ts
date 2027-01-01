import type { ContainerInfo } from '@/api'
import { resolveContainerIcons } from '@/utils/containerIcons'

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
  return resolveContainerIcons(container, customIcons)[0] ?? null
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

export function formatBytesCompact(bytes: number | null | undefined): string {
  if (bytes == null || !Number.isFinite(bytes) || bytes < 0) return '—'
  if (bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / Math.pow(1024, exp)
  const num =
    val >= 100 || exp === 0 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(1)
  return `${num.replace(/\.0$/, '')} ${units[exp]}`
}

export function formatCpuCompact(cpu: number | null | undefined): string {
  if (cpu == null || !Number.isFinite(cpu)) return '—'
  if (cpu >= 10) return `${Math.round(cpu)}%`
  if (cpu >= 0.05) return `${Number(cpu.toFixed(1))}%`
  return '0%'
}

export function formatReadableRuntime(raw: string | null | undefined, status?: string): string {
  const text = (raw || '').trim()
  if (!text) return status?.toLowerCase() === 'running' ? '运行中' : '已停止'

  const cleaned = text.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()

  const parseDuration = (s: string): string | null => {
    if (/less than a second/i.test(s)) return '<1秒'
    if (/about a minute/i.test(s)) return '1分钟'
    if (/about an hour/i.test(s)) return '1小时'
    const m = /(\d+)\s*(second|minute|hour|day|week|month|year)s?/i.exec(s)
    if (!m) return null
    const n = m[1]
    const unitMap: Record<string, string> = {
      second: '秒',
      minute: '分钟',
      hour: '小时',
      day: '天',
      week: '周',
      month: '个月',
      year: '年',
    }
    return `${n}${unitMap[m[2].toLowerCase()] || m[2]}`
  }

  if (/^up\b/i.test(cleaned)) {
    const dur = parseDuration(cleaned)
    return dur ? `已运行 ${dur}` : `已运行 ${cleaned.replace(/^up\s+/i, '')}`
  }

  if (/^exited\b/i.test(cleaned)) {
    const dur = parseDuration(cleaned)
    return dur ? `${dur}前停止` : '已停止'
  }

  if (/^created\b/i.test(cleaned)) return '已创建'
  if (/^restarting\b/i.test(cleaned)) return '重启中'
  if (/^paused\b/i.test(cleaned)) return '已暂停'

  return cleaned
}

export function formatCompactRuntime(raw: string | null | undefined, status?: string): string {
  const text = (raw || '').trim()
  if (!text) return status?.toLowerCase() === 'running' ? '运行中' : '—'

  // Strip health suffix like " (healthy)" or " (unhealthy)"
  const cleaned = text.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()

  const parseDuration = (s: string): string | null => {
    if (/less than a second/i.test(s)) return '<1秒'
    if (/about a minute/i.test(s)) return '1分钟'
    if (/about an hour/i.test(s)) return '1小时'
    const m = /(\d+)\s*(second|minute|hour|day|week|month|year)s?/i.exec(s)
    if (!m) return null
    const n = m[1]
    const unitMap: Record<string, string> = {
      second: '秒',
      minute: '分钟',
      hour: '小时',
      day: '天',
      week: '周',
      month: '个月',
      year: '年',
    }
    return `${n}${unitMap[m[2].toLowerCase()] || m[2]}`
  }

  if (/^up\b/i.test(cleaned)) {
    const dur = parseDuration(cleaned)
    return dur || cleaned.replace(/^up\s+/i, '')
  }

  if (/^exited\b/i.test(cleaned)) {
    const dur = parseDuration(cleaned)
    return dur ? `${dur}前停` : '已停止'
  }

  if (/^created\b/i.test(cleaned)) return '已创建'
  if (/^restarting\b/i.test(cleaned)) return '重启中'
  if (/^paused\b/i.test(cleaned)) return '已暂停'

  return cleaned
}

export function formatPortDisplay(port: string): string {
  const clean = (port || '').trim()
  if (!clean) return ''
  // "8080:8080" -> "8080", "8080:80" -> "8080→80", "8080:80/udp" -> "8080→80/udp"
  const [mapping, proto] = clean.split('/')
  const [host, container] = mapping.split(':')
  const suffix = proto && proto.toLowerCase() !== 'tcp' ? `/${proto.toLowerCase()}` : ''
  if (host && container) {
    return host === container ? `${host}${suffix}` : `${host}→${container}${suffix}`
  }
  return clean
}

export function summarizeContainerPorts(
  ports?: string[] | null,
  networkMode?: string | null,
): { primary: string; extraCount: number; all: string[]; isHost: boolean } {
  const list = Array.isArray(ports) ? ports.filter((p) => Boolean(p && p.trim())) : []
  if (list.length > 0) {
    const formatted = list.map(formatPortDisplay)
    return {
      primary: formatted[0],
      extraCount: Math.max(0, formatted.length - 1),
      all: formatted,
      isHost: false,
    }
  }
  const mode = (networkMode || '').trim().toLowerCase()
  if (mode === 'host') {
    return { primary: 'host', extraCount: 0, all: ['host 网络'], isHost: true }
  }
  if (mode && mode !== 'bridge' && mode !== 'default' && mode !== 'none') {
    return { primary: mode, extraCount: 0, all: [mode], isHost: false }
  }
  return { primary: '无端口', extraCount: 0, all: [], isHost: false }
}
