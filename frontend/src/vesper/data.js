import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { containerAPI, imageAPI, progressAPI } from '../api/client.js'
import apiClient from '../api/client.js'

// 后端所有接口统一 { code, msg, data }；code 200/0 为成功。
const ok = (r) => r?.data && (r.data.code === 200 || r.data.code === 0)
const dataOf = (r) => (ok(r) ? r.data.data : null)

export function useContainers() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['containers'],
    queryFn: async () => {
      const r = await containerAPI.getContainers()
      return dataOf(r) ?? []
    },
    refetchInterval: 10000,
    retry: 1,
  })
  return { ...q, items: q.data ?? [], refresh: () => qc.invalidateQueries({ queryKey: ['containers'] }) }
}

export function useImages() {
  const qc = useQueryClient()
  const q = useQuery({
    queryKey: ['images'],
    queryFn: async () => dataOf(await imageAPI.getImages()) ?? [],
    refetchInterval: 15000,
    retry: 1,
  })
  return { ...q, items: q.data ?? [], refresh: () => qc.invalidateQueries({ queryKey: ['images'] }) }
}

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: async () => dataOf(await apiClient.get('/api/settings')),
    retry: 1,
  })
}

export function useCompose() {
  return useQuery({
    queryKey: ['compose'],
    queryFn: async () => dataOf(await apiClient.get('/api/compose')),
    retry: 1,
  })
}

export function useBackups() {
  return useQuery({
    queryKey: ['backups'],
    queryFn: async () => dataOf(await containerAPI.listBackups()) ?? [],
    retry: 1,
  })
}

// 轮询任务进度：POST 返回 taskid，逐帧把结果交给调用方 toast。
export function useProgress(onStep) {
  const poll = useCallback(async (taskid) => {
    if (!taskid) return
    for (let i = 0; i < 120; i++) {
      await new Promise((r) => setTimeout(r, 700))
      try {
        const r = await progressAPI.getProgress(taskid)
        const d = dataOf(r)
        if (!d) continue
        const done = d.status === 'done' || d.status === 'success' || d.done === true
        onStep?.(d, done)
        if (done || d.status === 'error') return
      } catch { /* 下一轮重试 */ }
    }
  }, [onStep])
  return poll
}

// 前端攒的历史（最近 30 分钟 / 5 秒点），给趋势图与「较 5 分钟前」用。
// 后端只存最新快照，所以历史放内存，重启即空（用户已接受）。
const WINDOW = 30 * 60 * 1000
const MAX = 360
export function useFleetHistory(containers) {
  const [points, setPoints] = useState([])
  const ref = useRef(containers)
  ref.current = containers
  useEffect(() => {
    // 优先用后端 /api/history（真实 30 分钟缓冲，首屏即有完整曲线）；
    // 失败时回退到前端自己按轮询攒（后端重启后缓冲为空的过渡期）。
    let cancelled = false
    apiClient.get('/api/history').then((r) => {
      if (cancelled) return
      const list = r.data?.data
      if (Array.isArray(list) && list.length) {
        setPoints(list.map((p) => ({ at: p.at, cpu: p.cpuAvg, mem: p.memSum, running: p.running })))
      }
    }).catch(() => {})

    const push = () => {
      const list = ref.current || []
      const valid = list.map((c) => c.cpuPercent).filter((v) => typeof v === 'number' && isFinite(v))
      const cpu = valid.length ? Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10 : null
      const mem = list.reduce((a, c) => a + (c.memUsed || 0), 0)
      const running = list.filter((c) => c.status === 'running').length
      if (cpu === null && mem === 0) return
      const at = Date.now()
      setPoints((prev) => {
        const last = prev[prev.length - 1]
        // 后端点已覆盖最近一轮时跳过，避免重复。
        if (last && at - last.at < 4000) return prev
        const next = [...prev, { at, cpu, mem, running }]
        const cut = at - WINDOW
        const trimmed = next.filter((p) => p.at >= cut)
        return trimmed.length > MAX ? trimmed.slice(trimmed.length - MAX) : trimmed
      })
    }
    const t = setInterval(push, 5000)
    return () => { cancelled = true; clearInterval(t) }
  }, [])
  return points
}

export const fmtBytes = (b) => {
  if (!b && b !== 0) return '—'
  if (b >= 1 << 30) return `${(b / (1 << 30)).toFixed(1)} GB`
  if (b >= 1 << 20) return `${Math.round(b / (1 << 20))} MB`
  if (b >= 1 << 10) return `${Math.round(b / (1 << 10))} KB`
  return `${b} B`
}

export const fmtDuration = (s) => {
  if (typeof s !== 'number' || s <= 0) return '—'
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60)
  if (d) return `${d} 天`
  if (h) return `${h} 小时`
  if (m) return `${m} 分钟`
  return `${s} 秒`
}

// 后端 runningTime 是 Docker 状态串（"Up 23 minutes" / "Up 4 hours (healthy)" / "Exited (0)"）。
// 解析成中文时长；已停止返回 "—"。startedAt 可作兜底（状态串解析不出时按距今算）。
export const fmtUptime = (runningTime, startedAt) => {
  const m = String(runningTime || '').match(/Up\s+(\d+)\s+(second|minute|hour|day|week|month|year)/i)
  if (m) {
    const n = Number(m[1])
    const unit = m[2].toLowerCase()
    if (unit.startsWith('year')) return `${n} 年`
    if (unit.startsWith('month')) return `${n} 个月`
    if (unit.startsWith('week')) return `${n} 周`
    if (unit.startsWith('day')) return `${n} 天`
    if (unit.startsWith('hour')) return `${n} 小时`
    if (unit.startsWith('minute')) return `${n} 分钟`
    return `${n} 秒`
  }
  if (startedAt) {
    const ms = Date.now() - Date.parse(startedAt)
    if (Number.isFinite(ms) && ms > 0) return fmtDuration(Math.floor(ms / 1000))
  }
  return '—'
}

export const statusOf = (c) => {
  const st = String(c.status || '').toLowerCase()
  if (c.haveUpdate) return 'update'
  if (st === 'running') return 'running'
  return 'stopped'
}

export const STATUS_TEXT = { running: '✓ 运行中', update: '⊗ 有更新', stopped: '⊗ 已停止' }
export const STATUS_CLASS = { running: 'g', update: 'r', stopped: 'r' }
