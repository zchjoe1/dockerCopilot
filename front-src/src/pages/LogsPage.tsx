import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ScrollText,
  RefreshCw,
  Search,
  X,
  Play,
  Pause,
  Trash2,
  Copy,
  Download,
  ArrowDown,
  WrapText,
  Clock,
  AlertTriangle,
  AlertCircle,
  Loader2,
  RotateCw,
  Terminal,
  Palette,
} from 'lucide-react'
import {
  buildLogStreamUrl,
  listLogContainers,
  type LogContainerItem,
  type LogLineEvent,
} from '@/api'
import { useToast } from '@/contexts/ToastContext'
import { translateContainerStatus } from '@/utils/format'
import { hasAnsi, stripAnsi } from '@/utils/ansi'
import { AnsiLine } from '@/components/AnsiLine'

interface LogsPageProps {
  initialContainer?: string | null
  requestSeq?: number
  isActive?: boolean
  onSelectContainer?: (containerName: string) => void
}

interface LogEntry extends LogLineEvent {
  seq: number
  plainLine: string
  hasAnsi: boolean
  level: 'error' | 'warn' | 'normal'
}

type StreamState = 'idle' | 'connecting' | 'streaming' | 'paused' | 'ended' | 'error'

const TAIL_OPTIONS = [100, 200, 500, 1000, 2000]
const MAX_LINES = 3000
const ERROR_RE = /\b(error|err|exception|panic|fatal|crit(?:ical)?)\b|失败|错误|异常/i
const WARN_RE = /\b(warn(?:ing)?)\b|警告/i

function detectLevel(line: string): LogEntry['level'] {
  if (ERROR_RE.test(line)) return 'error'
  if (WARN_RE.test(line)) return 'warn'
  return 'normal'
}

function logLineKey(payload: LogLineEvent): string {
  return `${payload.time || ''}\0${payload.stream || ''}\0${payload.line || ''}`
}

function pickDefaultContainer(
  items: LogContainerItem[],
  preferred?: string | null,
): string {
  if (preferred) {
    const exact = items.find((c) => c.name === preferred || c.id === preferred)
    if (exact) return exact.name || exact.id
  }
  const selfContainer = items.find((c) =>
    (c.name || '').toLowerCase().includes('dockercopilot'),
  )
  if (selfContainer) return selfContainer.name || selfContainer.id
  const firstRunning = items.find((c) => (c.state || '').toLowerCase() === 'running')
  if (firstRunning) return firstRunning.name || firstRunning.id
  return items[0]?.name || items[0]?.id || ''
}

export function LogsPage({
  initialContainer,
  requestSeq = 0,
  isActive = true,
  onSelectContainer,
}: LogsPageProps) {
  const toast = useToast()

  const [containers, setContainers] = useState<LogContainerItem[]>([])
  const [loadingContainers, setLoadingContainers] = useState(true)
  const [refreshingContainers, setRefreshingContainers] = useState(false)
  const [containersError, setContainersError] = useState<string | null>(null)

  const [selected, setSelected] = useState<string>(() => initialContainer || '')
  const [tail, setTail] = useState<number>(200)
  const [follow, setFollow] = useState<boolean>(true)
  const [autoScroll, setAutoScroll] = useState<boolean>(true)
  const [wrapLines, setWrapLines] = useState<boolean>(true)
  const [showTimestamps, setShowTimestamps] = useState<boolean>(true)
  const [ansiEnabled, setAnsiEnabled] = useState<boolean>(true)
  const [errorsOnly, setErrorsOnly] = useState<boolean>(false)
  const [filterQuery, setFilterQuery] = useState<string>('')

  const [lines, setLines] = useState<LogEntry[]>([])
  const [streamState, setStreamState] = useState<StreamState>('idle')
  const [streamError, setStreamError] = useState<string | null>(null)
  const [streamEpoch, setStreamEpoch] = useState<number>(0)
  const [isAtBottom, setIsAtBottom] = useState<boolean>(true)

  const esRef = useRef<EventSource | null>(null)
  const reconnectTimerRef = useRef<number | null>(null)
  const reconnectAttemptsRef = useRef<number>(0)
  const pendingQueueRef = useRef<LogEntry[]>([])
  const rafRef = useRef<number | null>(null)
  const seqRef = useRef<number>(1)
  const logBoxRef = useRef<HTMLDivElement | null>(null)
  const savedScrollTopRef = useRef<number>(0)
  const wasActiveRef = useRef<boolean>(isActive)
  const lastHandledReqSeqRef = useRef<number>(requestSeq)
  const autoScrollRef = useRef<boolean>(autoScroll)
  const isAtBottomRef = useRef<boolean>(isAtBottom)
  const selectedRef = useRef<string>(selected)
  const didInitSelectionRef = useRef<boolean>(false)
  const pauseInPlaceRef = useRef<boolean>(false)
  const resumeOnActivateRef = useRef<boolean>(false)
  const recentKeysRef = useRef<string[]>([])
  const dedupeKeysRef = useRef<Set<string>>(new Set())
  const dedupeActiveRef = useRef<boolean>(false)

  autoScrollRef.current = autoScroll
  isAtBottomRef.current = isAtBottom
  selectedRef.current = selected

  const flushPending = useCallback(() => {
    rafRef.current = null
    const batch = pendingQueueRef.current
    if (batch.length === 0) return
    pendingQueueRef.current = []

    const keys = [...recentKeysRef.current, ...batch.map(logLineKey)]
    recentKeysRef.current = keys.length > MAX_LINES ? keys.slice(-MAX_LINES) : keys

    setLines((prev) => {
      const merged = prev.length + batch.length <= MAX_LINES
        ? [...prev, ...batch]
        : [...prev, ...batch].slice(-MAX_LINES)
      return merged
    })
  }, [])

  const closeStream = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
    if (esRef.current) {
      esRef.current.close()
      esRef.current = null
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    // 先冲刷待写入帧，避免重连/切页时丢失已收到的最后一批日志
    flushPending()
  }, [flushPending])

  const clearLineBuffer = useCallback(() => {
    pendingQueueRef.current = []
    recentKeysRef.current = []
    dedupeKeysRef.current.clear()
    dedupeActiveRef.current = false
    setLines([])
  }, [])

  const scrollToBottom = useCallback((smooth = false) => {
    const el = logBoxRef.current
    if (!el) return
    if (smooth) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    } else {
      el.scrollTop = el.scrollHeight
    }
    setIsAtBottom(true)
  }, [])

  const enqueueLine = useCallback(
    (payload: LogLineEvent) => {
      // 保留历史的重连会重新收到后端 tail 行；跳过与现有历史重叠的前缀行，
      // 直到遇到第一条新行后停止去重，保证不重复、不丢新行。
      if (dedupeActiveRef.current) {
        if (dedupeKeysRef.current.has(logLineKey(payload))) return
        dedupeActiveRef.current = false
        dedupeKeysRef.current.clear()
      }
      const rawLine = payload.line || ''
      const ansi = hasAnsi(rawLine)
      const plainLine = ansi ? stripAnsi(rawLine) : rawLine
      const entry: LogEntry = {
        ...payload,
        seq: seqRef.current++,
        plainLine,
        hasAnsi: ansi,
        level: detectLevel(plainLine),
      }
      pendingQueueRef.current.push(entry)
      if (pendingQueueRef.current.length > MAX_LINES) {
        pendingQueueRef.current = pendingQueueRef.current.slice(-MAX_LINES)
      }
      if (rafRef.current === null) {
        rafRef.current = window.requestAnimationFrame(flushPending)
      }
    },
    [flushPending],
  )

  const fetchContainers = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshingContainers(true)
      try {
        const list = await listLogContainers()
        const sorted = [...list].sort((a, b) => {
          const aRun = (a.state || '').toLowerCase() === 'running' ? 0 : 1
          const bRun = (b.state || '').toLowerCase() === 'running' ? 0 : 1
          if (aRun !== bRun) return aRun - bRun
          return (a.name || a.id).localeCompare(b.name || b.id)
        })
        setContainers(sorted)
        setContainersError(null)

        if (!didInitSelectionRef.current) {
          didInitSelectionRef.current = true
          const picked = pickDefaultContainer(sorted, initialContainer)
          if (picked) {
            setSelected(picked)
          }
        } else if (selectedRef.current) {
          const stillExists = sorted.some(
            (c) => c.name === selectedRef.current || c.id === selectedRef.current,
          )
          if (!stillExists && sorted.length > 0) {
            setSelected(pickDefaultContainer(sorted))
          }
        } else if (sorted.length > 0) {
          setSelected(pickDefaultContainer(sorted))
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取容器列表失败'
        setContainersError(msg)
        if (!silent) toast.error(msg)
      } finally {
        setLoadingContainers(false)
        setRefreshingContainers(false)
      }
    },
    [initialContainer, toast],
  )

  useEffect(() => {
    void fetchContainers(false)
  }, [fetchContainers])

  // Sync if user explicitly navigates to /manager/logs?container=... while mounted
  useEffect(() => {
    if (requestSeq !== lastHandledReqSeqRef.current) {
      lastHandledReqSeqRef.current = requestSeq
      if (initialContainer && initialContainer !== selectedRef.current) {
        setSelected(initialContainer)
        clearLineBuffer()
        setIsAtBottom(true)
        savedScrollTopRef.current = 0
        setStreamEpoch((n) => n + 1)
      }
    } else if (initialContainer && initialContainer !== selectedRef.current) {
      setSelected(initialContainer)
      clearLineBuffer()
      setIsAtBottom(true)
      savedScrollTopRef.current = 0
      setStreamEpoch((n) => n + 1)
    }
  }, [initialContainer, requestSeq, clearLineBuffer])

  // Restore scroll position when returning to the kept-alive Logs tab
  useEffect(() => {
    const justBecameActive = isActive && !wasActiveRef.current
    wasActiveRef.current = isActive
    if (justBecameActive) resumeOnActivateRef.current = true
    if (!justBecameActive) return

    requestAnimationFrame(() => {
      const el = logBoxRef.current
      if (!el) return
      if (autoScrollRef.current && isAtBottomRef.current) {
        el.scrollTop = el.scrollHeight
      } else {
        el.scrollTop = savedScrollTopRef.current
      }
    })
  }, [isActive])

  // Open SSE stream whenever target, tail, follow, isActive, or manual reconnect epoch changes
  useEffect(() => {
    // keep-alive 页面切走时断开长连接，避免后台一直占用 Docker 日志流
    if (!isActive) {
      closeStream()
      setStreamState('idle')
      return
    }
    if (pauseInPlaceRef.current && !follow) {
      pauseInPlaceRef.current = false
      return
    }
    pauseInPlaceRef.current = false

    if (!selected) {
      closeStream()
      setStreamState('idle')
      return
    }

    let disposed = false
    reconnectAttemptsRef.current = 0

    const open = (clearBuffer: boolean) => {
      if (disposed) return
      closeStream()
      if (clearBuffer) {
        clearLineBuffer()
      } else {
        dedupeKeysRef.current = new Set(recentKeysRef.current)
        dedupeActiveRef.current = recentKeysRef.current.length > 0
      }
      setStreamError(null)
      setStreamState('connecting')

      const url = buildLogStreamUrl(selected, tail, follow)
      const es = new EventSource(url)
      esRef.current = es

      let endedCleanly = false

      es.onopen = () => {
        if (disposed) return
        reconnectAttemptsRef.current = 0
        setStreamState(follow ? 'streaming' : 'connecting')
      }

      es.addEventListener('log', (evt) => {
        if (disposed) return
        try {
          const parsed = JSON.parse((evt as MessageEvent<string>).data) as LogLineEvent
          enqueueLine(parsed)
        } catch {
          // ignore malformed SSE frame
        }
      })

      es.addEventListener('logerror', (evt) => {
        if (disposed) return
        endedCleanly = true
        try {
          const parsed = JSON.parse((evt as MessageEvent<string>).data) as { msg?: string }
          setStreamError(parsed.msg || '读取容器日志失败')
        } catch {
          setStreamError('读取容器日志失败')
        }
        setStreamState('error')
        closeStream()
      })

      es.addEventListener('end', (evt) => {
        if (disposed) return
        endedCleanly = true
        let reason = 'done'
        try {
          const parsed = JSON.parse((evt as MessageEvent<string>).data) as { reason?: string }
          if (parsed.reason) reason = parsed.reason
        } catch {
          // ignore
        }
        if (esRef.current === es) {
          es.close()
          esRef.current = null
        }
        // 容器重启或流正常结束后，follow 模式下退避重连（保留已有日志行）
        if (follow) {
          reconnectAttemptsRef.current += 1
          if (reconnectAttemptsRef.current <= 5) {
            setStreamState('connecting')
            reconnectTimerRef.current = window.setTimeout(() => {
              reconnectTimerRef.current = null
              open(false)
            }, 2500)
            return
          }
        }
        if (reason === 'error') {
          setStreamState('error')
        } else {
          setStreamState('ended')
        }
      })

      es.onerror = () => {
        if (disposed || endedCleanly) return
        if (es.readyState === EventSource.CLOSED) {
          es.close()
          if (esRef.current === es) esRef.current = null
          if (!follow) {
            setStreamState('ended')
            return
          }
          reconnectAttemptsRef.current += 1
          if (reconnectAttemptsRef.current > 5) {
            setStreamState('error')
            setStreamError('日志流连接多次中断，请点击重连')
            return
          }
          setStreamState('connecting')
          reconnectTimerRef.current = window.setTimeout(() => {
            reconnectTimerRef.current = null
            open(true)
          }, 2500)
        } else if (follow) {
          setStreamState('connecting')
        }
      }
    }

    open(!resumeOnActivateRef.current)
    resumeOnActivateRef.current = false

    return () => {
      disposed = true
      closeStream()
    }
  }, [selected, tail, follow, isActive, streamEpoch, closeStream, clearLineBuffer, enqueueLine])

  // Auto-scroll when new lines arrive and user hasn't scrolled away
  useEffect(() => {
    if (isActive && autoScrollRef.current && isAtBottomRef.current) {
      scrollToBottom(false)
    }
  }, [isActive, lines, filterQuery, errorsOnly, scrollToBottom])

  const selectedMeta = useMemo(
    () => containers.find((c) => c.name === selected || c.id === selected) ?? null,
    [containers, selected],
  )

  const stats = useMemo(() => {
    let errorCount = 0
    let warnCount = 0
    for (const item of lines) {
      if (item.level === 'error') errorCount++
      else if (item.level === 'warn') warnCount++
    }
    return { total: lines.length, errorCount, warnCount }
  }, [lines])

  const visibleLines = useMemo(() => {
    const q = filterQuery.trim().toLowerCase()
    return lines.filter((item) => {
      if (errorsOnly && item.level !== 'error') return false
      if (!q) return true
      return (
        item.plainLine.toLowerCase().includes(q) ||
        (item.time ? item.time.toLowerCase().includes(q) : false)
      )
    })
  }, [lines, filterQuery, errorsOnly])

  const handleContainerChange = (next: string) => {
    setSelected(next)
    clearLineBuffer()
    setStreamError(null)
    setIsAtBottom(true)
    onSelectContainer?.(next)
  }

  const handleToggleFollow = () => {
    if (follow) {
      // 暂停实时跟随：保留当前已加载日志，不清空重拉
      pauseInPlaceRef.current = true
      closeStream()
      setFollow(false)
      setStreamState('paused')
    } else {
      setFollow(true)
      setIsAtBottom(true)
    }
  }

  const handleScroll = () => {
    const el = logBoxRef.current
    if (!el) return
    savedScrollTopRef.current = el.scrollTop
    const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 28
    if (nearBottom !== isAtBottomRef.current) {
      setIsAtBottom(nearBottom)
    }
  }

  const handleClear = () => {
    clearLineBuffer()
    toast.info('已清空当前日志视图')
  }

  const formatExportText = () =>
    visibleLines
      .map((item) =>
        showTimestamps && item.time ? `${item.time} ${item.plainLine}` : item.plainLine,
      )
      .join('\n')

  const handleCopy = async () => {
    if (visibleLines.length === 0) {
      toast.info('当前没有可复制的日志')
      return
    }
    try {
      await navigator.clipboard.writeText(formatExportText())
      toast.success(`已复制 ${visibleLines.length} 行日志`)
    } catch {
      toast.error('复制失败，请检查浏览器剪贴板权限')
    }
  }

  const handleDownload = () => {
    if (visibleLines.length === 0) {
      toast.info('当前没有可导出的日志')
      return
    }
    const content = formatExportText()
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    const safeName = (selected || 'container').replace(/[^a-zA-Z0-9._-]/g, '_')
    a.href = url
    a.download = `${safeName}.log`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
    toast.success(`已导出 ${visibleLines.length} 行日志`)
  }

  const handleReconnect = () => {
    setIsAtBottom(true)
    setStreamEpoch((n) => n + 1)
  }

  const selectedStateInfo = selectedMeta
    ? translateContainerStatus(selectedMeta.state)
    : null

  const statusBadge = useMemo(() => {
    switch (streamState) {
      case 'streaming':
        return {
          label: '实时跟随中',
          dotClass: 'bg-[#30D158] animate-pulse',
          textClass: 'text-[#30D158]',
        }
      case 'connecting':
        return {
          label: '连接中…',
          dotClass: 'bg-[#FF9F0A] animate-pulse',
          textClass: 'text-[#FF9F0A]',
        }
      case 'paused':
        return {
          label: '已暂停',
          dotClass: 'bg-slate-400',
          textClass: 'text-slate-300',
        }
      case 'ended':
        return {
          label: follow ? '流已结束' : '快照已加载',
          dotClass: follow ? 'bg-slate-400' : 'bg-[#0A84FF]',
          textClass: follow ? 'text-slate-300' : 'text-[#64D2FF]',
        }
      case 'error':
        return {
          label: '连接异常',
          dotClass: 'bg-[#FF453A]',
          textClass: 'text-[#FF6961]',
        }
      default:
        return {
          label: '未连接',
          dotClass: 'bg-slate-500',
          textClass: 'text-slate-400',
        }
    }
  }, [streamState, follow])

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--ios-fg)] sm:text-[28px]">
            日志
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">
            实时读取 Docker 容器日志流，支持尾部行数切换、关键词高亮与错误过滤
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void fetchContainers(false)}
            disabled={refreshingContainers}
            className="ios-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingContainers ? 'animate-spin' : ''}`} />
            刷新容器
          </button>
        </div>
      </div>

      {/* Container List Error */}
      {containersError && !loadingContainers && containers.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法加载容器列表</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{containersError}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchContainers(false)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重试
          </button>
        </div>
      )}

      {/* Main Workspace */}
      {(!containersError || containers.length > 0) && (
        <section className="ios-card overflow-hidden rounded-[22px]">
          {/* Controls Toolbar */}
          <div className="space-y-3 border-b border-[var(--ios-border)] p-4">
            {/* Row 1: Container selector + Tail + Follow + Actions */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Container Select */}
              <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                <ScrollText className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
                <select
                  aria-label="选择容器"
                  value={selected}
                  disabled={loadingContainers || containers.length === 0}
                  onChange={(e) => handleContainerChange(e.target.value)}
                  className="w-full appearance-none rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] py-2 pr-8 pl-9 text-[13px] font-medium text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20 disabled:opacity-60"
                >
                  {loadingContainers && <option value="">加载容器列表…</option>}
                  {!loadingContainers && containers.length === 0 && (
                    <option value="">暂无可用容器</option>
                  )}
                  {containers.map((c) => {
                    const key = c.name || c.id
                    const st = translateContainerStatus(c.state)
                    return (
                      <option key={c.id} value={key}>
                        {key} · {st.label}
                      </option>
                    )
                  })}
                </select>
              </div>

              {/* Tail Select */}
              <select
                aria-label="初始尾部行数"
                value={tail}
                onChange={(e) => setTail(Number(e.target.value))}
                className="rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] px-3 py-2 text-[13px] font-medium text-[var(--ios-fg)] outline-none transition focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
              >
                {TAIL_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    最近 {n} 行
                  </option>
                ))}
              </select>

              {/* Live Follow Toggle */}
              <button
                type="button"
                onClick={handleToggleFollow}
                disabled={!selected}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-semibold transition active:scale-95 disabled:opacity-50 ${
                  follow
                    ? 'bg-[var(--ios-green)]/15 text-[var(--ios-green)] hover:bg-[var(--ios-green)]/25'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]'
                }`}
              >
                {follow ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {follow ? '实时跟随' : '静态快照'}
              </button>

              {/* Reconnect */}
              <button
                type="button"
                onClick={handleReconnect}
                disabled={!selected}
                title="重新拉取并连接日志流"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-50"
              >
                <RotateCw
                  className={`h-3.5 w-3.5 ${streamState === 'connecting' ? 'animate-spin' : ''}`}
                />
                重连
              </button>

              {/* Right utility buttons */}
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleClear}
                  title="清空当前日志"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-2 text-[12.5px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">清屏</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  title="复制当前显示日志"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-2 text-[12.5px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">复制</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  title="下载 .log 文件"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-2 text-[12.5px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] active:scale-95"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">导出</span>
                </button>
              </div>
            </div>

            {/* Row 2: Search filter + Quick view toggles */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
                <input
                  type="search"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="过滤关键词并高亮（含 error / 错误 自动标红）…"
                  className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] py-1.5 pr-8 pl-9 text-[13px] text-[var(--ios-fg)] outline-none transition placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
                />
                {filterQuery && (
                  <button
                    type="button"
                    onClick={() => setFilterQuery('')}
                    aria-label="清空过滤关键词"
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-[var(--ios-fg-tertiary)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setErrorsOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition active:scale-95 ${
                  errorsOnly
                    ? 'bg-[var(--ios-red)]/15 text-[var(--ios-red)]'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <AlertCircle className="h-3.5 w-3.5" />
                仅看错误
                {stats.errorCount > 0 && (
                  <span className="rounded-full bg-[var(--ios-red)]/20 px-1.5 py-0.2 text-[11px] font-semibold tabular-nums">
                    {stats.errorCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAnsiEnabled((v) => !v)}
                title="切换 ANSI 终端颜色渲染"
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition active:scale-95 ${
                  ansiEnabled
                    ? 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <Palette className="h-3.5 w-3.5" />
                彩色
              </button>

              <button
                type="button"
                onClick={() => setShowTimestamps((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition active:scale-95 ${
                  showTimestamps
                    ? 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                时间
              </button>

              <button
                type="button"
                onClick={() => setWrapLines((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition active:scale-95 ${
                  wrapLines
                    ? 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <WrapText className="h-3.5 w-3.5" />
                换行
              </button>

              <button
                type="button"
                onClick={() => {
                  setAutoScroll((v) => {
                    const next = !v
                    if (next) scrollToBottom(true)
                    return next
                  })
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12.5px] font-medium transition active:scale-95 ${
                  autoScroll
                    ? 'bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]'
                    : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <ArrowDown className="h-3.5 w-3.5" />
                自动滚动
              </button>
            </div>
          </div>

          {/* Terminal Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141820] px-4 py-2.5 text-[12px] text-slate-300">
            <div className="flex min-w-0 items-center gap-2.5">
              <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="truncate font-mono font-semibold text-slate-100">
                {selected || '未选择容器'}
              </span>
              {selectedStateInfo && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                    selectedStateInfo.tone === 'running'
                      ? 'bg-[#30D158]/15 text-[#30D158]'
                      : selectedStateInfo.tone === 'warning'
                        ? 'bg-[#FF9F0A]/15 text-[#FF9F0A]'
                        : 'bg-slate-700/80 text-slate-300'
                  }`}
                >
                  {selectedStateInfo.label}
                </span>
              )}
              {selectedMeta?.image && (
                <span
                  title={selectedMeta.image}
                  className="hidden max-w-[260px] truncate font-mono text-[11px] text-slate-400 md:inline"
                >
                  {selectedMeta.image}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-[11.5px] text-slate-400 tabular-nums">
                {filterQuery || errorsOnly
                  ? `匹配 ${visibleLines.length} / ${stats.total} 行`
                  : `共 ${stats.total} 行`}
                {stats.total >= MAX_LINES ? ` (上限 ${MAX_LINES})` : ''}
              </span>

              <span
                role="status"
                className={`inline-flex items-center gap-1.5 font-medium ${statusBadge.textClass}`}
              >
                <span className={`h-2 w-2 rounded-full ${statusBadge.dotClass}`} />
                {statusBadge.label}
              </span>
            </div>
          </div>

          {/* Stream Error Banner */}
          {streamError && (
            <div className="flex items-center justify-between gap-3 border-b border-red-500/25 bg-red-950/60 px-4 py-2.5 text-[12.5px] text-red-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <span>{streamError}</span>
              </div>
              <button
                type="button"
                onClick={handleReconnect}
                className="shrink-0 rounded-lg bg-red-500/20 px-2.5 py-1 text-[12px] font-medium text-red-100 transition hover:bg-red-500/35"
              >
                重试连接
              </button>
            </div>
          )}

          {/* Terminal Output Area */}
          <div className="relative bg-[#0b0f17]">
            <div
              ref={logBoxRef}
              onScroll={handleScroll}
              className="h-[62vh] min-h-[340px] overflow-auto py-2 font-mono text-[12.5px] leading-[1.6] text-slate-200"
            >
              {loadingContainers ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="h-5 w-5 animate-spin text-[#0A84FF]" />
                  <span>正在加载容器列表…</span>
                </div>
              ) : !selected ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                  <ScrollText className="h-6 w-6 opacity-60" />
                  <span>请选择一个容器查看实时日志</span>
                </div>
              ) : visibleLines.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-slate-400">
                  {streamState === 'connecting' ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin text-[#0A84FF]" />
                      <span>正在连接 {selected} 的日志流…</span>
                    </>
                  ) : lines.length > 0 ? (
                    <>
                      <Search className="h-5 w-5 opacity-60" />
                      <span>没有匹配当前过滤条件的日志行</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFilterQuery('')
                          setErrorsOnly(false)
                        }}
                        className="mt-1 rounded-lg bg-slate-800 px-3 py-1 text-[12px] text-slate-200 transition hover:bg-slate-700"
                      >
                        清除筛选条件
                      </button>
                    </>
                  ) : (
                    <>
                      <Terminal className="h-5 w-5 opacity-60" />
                      <span>该容器暂无日志输出</span>
                    </>
                  )}
                </div>
              ) : (
                visibleLines.map((item, idx) => {
                  const useAnsiColors = ansiEnabled && item.hasAnsi
                  const rowToneClass =
                    item.level === 'error'
                      ? useAnsiColors
                        ? 'bg-red-500/10 hover:bg-red-500/18'
                        : 'bg-red-500/10 text-red-300 hover:bg-red-500/18'
                      : item.level === 'warn'
                        ? useAnsiColors
                          ? 'bg-amber-500/6 hover:bg-amber-500/12'
                          : 'bg-amber-500/6 text-amber-200 hover:bg-amber-500/12'
                        : 'hover:bg-slate-400/10'
                  return (
                    <div
                      key={item.seq}
                      className={`flex items-start gap-2.5 px-3 py-[1px] transition-colors ${rowToneClass}`}
                    >
                      <span className="w-9 shrink-0 text-right text-[11px] text-slate-600 tabular-nums select-none">
                        {idx + 1}
                      </span>
                      {showTimestamps && item.time && (
                        <span className="shrink-0 text-[11.5px] text-slate-500 tabular-nums select-none">
                          {item.time}
                        </span>
                      )}
                      <span
                        className={`min-w-0 flex-1 ${
                          wrapLines ? 'break-words whitespace-pre-wrap' : 'whitespace-pre'
                        }`}
                      >
                        <AnsiLine
                          text={item.line}
                          plainText={item.plainLine}
                          keyword={filterQuery}
                          ansiEnabled={ansiEnabled}
                        />
                      </span>
                    </div>
                  )
                })
              )}
            </div>

            {/* Floating "Scroll to bottom" button */}
            {!isAtBottom && visibleLines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAutoScroll(true)
                  scrollToBottom(true)
                }}
                className="dc-fade-up absolute right-4 bottom-4 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1c2333]/90 px-3.5 py-1.5 text-[12px] font-medium text-slate-100 shadow-lg backdrop-blur-md transition hover:bg-[#273147] active:scale-95"
              >
                <ArrowDown className="h-3.5 w-3.5 text-[#0A84FF]" />
                回到底部
              </button>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
