import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Settings,
  RefreshCw,
  Save,
  Undo2,
  Search,
  X,
  Check,
  Plus,
  Clock,
  ShieldCheck,
  Trash2,
  Info,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  DownloadCloud,
  Sparkles,
  Loader2,
  Moon,
  Sun,
  Monitor,
  FileText,
} from 'lucide-react'
import {
  getLocalVersion,
  getRemoteVersion,
  getSettings,
  listContainers,
  saveSettings,
  updateProgram,
  type LocalVersionInfo,
  type SettingsView,
} from '@/api'
import { useTheme, type ThemeMode } from '@/contexts/ThemeContext'
import { useToast } from '@/contexts/ToastContext'
import { ConfirmModal } from '@/components/ConfirmModal'
import { parseImageRef } from '@/utils/format'

interface SettingsPageProps {
  isActive?: boolean
  onVersionLoaded?: (version: string) => void
}

const FAST_CRON_PRESETS = [
  { label: '每 2 分钟', value: '*/2 * * * *' },
  { label: '每 5 分钟', value: '*/5 * * * *' },
  { label: '每 15 分钟', value: '*/15 * * * *' },
  { label: '每 30 分钟', value: '*/30 * * * *' },
  { label: '每小时', value: '0 * * * *' },
  { label: '上游默认', value: '30 * * * *' },
]

const SLOW_CRON_PRESETS = [
  { label: '每天 4:30', value: '30 4 * * *' },
  { label: '每 6 小时', value: '30 */6 * * *' },
  { label: '每 12 小时', value: '30 */12 * * *' },
  { label: '每天两次', value: '30 4,16 * * *' },
  { label: '关闭慢档', value: 'off' },
]

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Moon }[] = [
  { mode: 'dark', label: '深色', icon: Moon },
  { mode: 'light', label: '浅色', icon: Sun },
  { mode: 'system', label: '跟随系统', icon: Monitor },
]

function parseCsvList(raw: string): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(',')) {
    const trimmed = part.trim()
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

export function SettingsPage({ isActive = true, onVersionLoaded }: SettingsPageProps) {
  const toast = useToast()
  const { mode, setMode } = useTheme()

  const [savedView, setSavedView] = useState<SettingsView | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Form fields
  const [checkOnly, setCheckOnly] = useState('')
  const [checkCron, setCheckCron] = useState('')
  const [checkCronOthers, setCheckCronOthers] = useState('')
  const [cleanOldImage, setCleanOldImage] = useState(true)
  const [saving, setSaving] = useState(false)

  // Whitelist quick-picker state
  const [containerRepos, setContainerRepos] = useState<string[]>([])
  const [repoQuery, setRepoQuery] = useState('')
  const [reposExpanded, setReposExpanded] = useState(false)
  const [showQuotaHint, setShowQuotaHint] = useState(false)

  // Version & program update state
  const [localVer, setLocalVer] = useState<LocalVersionInfo | null>(null)
  const [remoteVer, setRemoteVer] = useState<string | null>(null)
  const [checkingRemote, setCheckingRemote] = useState(false)
  const [remoteError, setRemoteError] = useState<string | null>(null)
  const [confirmUpdateOpen, setConfirmUpdateOpen] = useState(false)
  const [updatingProgram, setUpdatingProgram] = useState(false)

  const hydrateForm = useCallback((view: SettingsView) => {
    setSavedView(view)
    setCheckOnly(view.checkOnly || '')
    setCheckCron(view.checkCron || '')
    setCheckCronOthers(view.checkCronOthers || '')
    setCleanOldImage(view.cleanOldImage !== false)
  }, [])

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const [settingsRes, versionRes, containersRes] = await Promise.allSettled([
          getSettings(),
          getLocalVersion(),
          listContainers(),
        ])

        if (settingsRes.status === 'fulfilled') {
          hydrateForm(settingsRes.value)
          setError(null)
        } else {
          const msg =
            settingsRes.reason instanceof Error
              ? settingsRes.reason.message
              : '读取设置失败'
          setError(msg)
          if (!silent) toast.error(msg)
        }

        if (versionRes.status === 'fulfilled' && versionRes.value) {
          setLocalVer(versionRes.value)
          if (versionRes.value.version) {
            onVersionLoaded?.(versionRes.value.version)
          }
        }

        if (containersRes.status === 'fulfilled') {
          const seen = new Set<string>()
          const names: string[] = []
          for (const c of containersRes.value) {
            const rawImg = c.usingImage || c.createImage || ''
            const { repo } = parseImageRef(rawImg)
            if (repo && repo.toLowerCase() !== 'none' && !seen.has(repo)) {
              seen.add(repo)
              names.push(repo)
            }
          }
          names.sort((a, b) => a.localeCompare(b))
          setContainerRepos(names)
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [hydrateForm, onVersionLoaded, toast],
  )

  useEffect(() => {
    void fetchAll(false)
  }, [fetchAll])

  const selectedList = useMemo(() => parseCsvList(checkOnly), [checkOnly])
  const selectedSet = useMemo(() => new Set(selectedList), [selectedList])

  const isDirty = useMemo(() => {
    if (!savedView) return false
    return (
      checkOnly.trim() !== (savedView.checkOnly || '').trim() ||
      checkCron.trim() !== (savedView.checkCron || '').trim() ||
      checkCronOthers.trim() !== (savedView.checkCronOthers || '').trim() ||
      cleanOldImage !== (savedView.cleanOldImage !== false)
    )
  }, [savedView, checkOnly, checkCron, checkCronOthers, cleanOldImage])

  const toggleRepo = (repo: string) => {
    const current = parseCsvList(checkOnly)
    const idx = current.indexOf(repo)
    if (idx >= 0) {
      current.splice(idx, 1)
    } else {
      current.push(repo)
    }
    setCheckOnly(current.join(', '))
  }

  const filteredRepos = useMemo(() => {
    const q = repoQuery.trim().toLowerCase()
    if (q) {
      return containerRepos.filter((r) => r.toLowerCase().includes(q))
    }
    if (reposExpanded) return containerRepos
    // 未展开时优先展示已选中项；若未选中任何项则展示前 10 个方便直接点选
    const picked = containerRepos.filter((r) => selectedSet.has(r))
    if (picked.length > 0) return picked
    return containerRepos.slice(0, 10)
  }, [containerRepos, repoQuery, reposExpanded, selectedSet])

  const handleSave = useCallback(
    async (e?: FormEvent) => {
      e?.preventDefault()
      if (saving) return
      setSaving(true)
      try {
        const updated = await saveSettings({
          checkOnly: checkOnly.trim(),
          checkCron: checkCron.trim(),
          checkCronOthers: checkCronOthers.trim(),
          cleanOldImage,
        })
        hydrateForm(updated)
        toast.success('设置已保存并立即生效（两档周期已重挂并触发检测）')
      } catch (err) {
        toast.error(err instanceof Error ? err.message : '保存设置失败')
      } finally {
        setSaving(false)
      }
    },
    [checkCron, checkCronOthers, checkOnly, cleanOldImage, hydrateForm, saving, toast],
  )

  const handleReset = () => {
    if (!savedView) return
    hydrateForm(savedView)
    toast.info('已还原为上次保存的设置')
  }

  // Ctrl+S / Cmd+S shortcut (only when Settings tab is active)
  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (isDirty && !saving) {
          e.preventDefault()
          void handleSave()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave, isActive, isDirty, saving])

  const handleCheckRemoteVersion = async () => {
    setCheckingRemote(true)
    setRemoteError(null)
    try {
      const info = await getRemoteVersion()
      const rv = info?.remoteVersion || ''
      setRemoteVer(rv)
      if (rv && localVer?.version && rv !== localVer.version) {
        toast.info(`发现新版本 ${rv}`)
      } else {
        toast.success('当前已是最新版本')
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '检查远端版本失败'
      setRemoteError(msg)
      toast.error(msg)
    } finally {
      setCheckingRemote(false)
    }
  }

  const handleUpdateProgram = async () => {
    setUpdatingProgram(true)
    try {
      await updateProgram()
      setConfirmUpdateOpen(false)
      toast.success('已触发程序更新，服务将在约 10 秒后重启，请稍后刷新页面')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '更新程序失败')
    } finally {
      setUpdatingProgram(false)
    }
  }

  const hasProgramUpdate = Boolean(
    remoteVer && localVer?.version && remoteVer !== localVer.version,
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--ios-fg)] sm:text-[28px]">
            设置
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">
            配置两档镜像更新检测策略、旧镜像自动清理与程序版本信息
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="ios-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ios-fg-secondary)] transition hover:text-[var(--ios-fg)] active:scale-95 disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" />
              撤销
            </button>
          )}
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            disabled={refreshing}
            className="ios-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            刷新
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={loading || saving || !savedView}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ios-accent)] px-4 py-1.5 text-[13px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            保存设置
          </button>
        </div>
      </div>

      {/* Fatal load error */}
      {error && !savedView && !loading && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法读取设置</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchAll(false)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重试
          </button>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && !savedView && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="ios-card h-64 animate-pulse rounded-[22px] p-6">
              <div className="h-5 w-40 rounded bg-[var(--ios-fill)]" />
              <div className="mt-3 h-4 w-2/3 rounded bg-[var(--ios-fill)]" />
              <div className="mt-6 h-10 w-full rounded-xl bg-[var(--ios-fill)]" />
            </div>
            <div className="ios-card h-72 animate-pulse rounded-[22px] p-6">
              <div className="h-5 w-44 rounded bg-[var(--ios-fill)]" />
              <div className="mt-6 h-10 w-full rounded-xl bg-[var(--ios-fill)]" />
              <div className="mt-4 h-10 w-full rounded-xl bg-[var(--ios-fill)]" />
            </div>
          </div>
          <div className="space-y-5 lg:col-span-4">
            <div className="ios-card h-56 animate-pulse rounded-[22px] p-6" />
            <div className="ios-card h-44 animate-pulse rounded-[22px] p-6" />
          </div>
        </div>
      )}

      {/* Main Settings Layout */}
      {savedView && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Editable Settings Form */}
          <form onSubmit={(e) => void handleSave(e)} className="space-y-5 lg:col-span-8">
            {/* Card 1: Priority Whitelist */}
            <section className="ios-card rounded-[22px] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--ios-accent)]/14 text-[var(--ios-accent)]">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-[16px] font-semibold tracking-tight text-[var(--ios-fg)]">
                      镜像更新检测 · 优先名单
                    </h2>
                    <p className="mt-0.5 text-[12.5px] text-[var(--ios-fg-secondary)]">
                      名单内的镜像走「快档周期」，其余走「慢档周期」；留空则全部镜像走快档。
                    </p>
                  </div>
                </div>
                {selectedList.length > 0 && (
                  <span className="shrink-0 rounded-full bg-[var(--ios-accent)]/14 px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--ios-accent)] tabular-nums">
                    已选 {selectedList.length} 项
                  </span>
                )}
              </div>

              {/* Collapsible Docker Hub quota explanation */}
              <div className="mt-3.5">
                <button
                  type="button"
                  onClick={() => setShowQuotaHint((v) => !v)}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ios-fg-tertiary)] transition hover:text-[var(--ios-fg-secondary)]"
                >
                  <Info className="h-3.5 w-3.5" />
                  为什么不消耗 Docker Hub pull 额度？
                  {showQuotaHint ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
                {showQuotaHint && (
                  <p className="mt-2 rounded-xl bg-[var(--ios-fill)]/70 px-3.5 py-2.5 text-[12px] leading-relaxed text-[var(--ios-fg-secondary)]">
                    检测远端 digest 使用 <code className="font-mono">HEAD /v2/.../manifests/...</code>{' '}
                    请求，Docker 官方文档明确说明 HEAD 请求不计入拉取限额；获取 token 走{' '}
                    <code className="font-mono">auth.docker.io</code> 同样不计入额度。优先名单用于将重要镜像与普通镜像分频检测。
                  </p>
                )}
              </div>

              {/* CheckOnly Input */}
              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor="settings-check-only"
                    className="text-[13px] font-semibold text-[var(--ios-fg)]"
                  >
                    优先检测名单（英文逗号分隔，不含 tag）
                  </label>
                  {checkOnly.trim() && (
                    <button
                      type="button"
                      onClick={() => setCheckOnly('')}
                      className="text-[12px] font-medium text-[var(--ios-fg-tertiary)] transition hover:text-[var(--ios-red)]"
                    >
                      清空名单
                    </button>
                  )}
                </div>
                <input
                  id="settings-check-only"
                  type="text"
                  value={checkOnly}
                  onChange={(e) => setCheckOnly(e.target.value)}
                  placeholder="留空 = 全部镜像都走快档，例如 nginx, redis, zchjoe/dockercopilot"
                  className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition placeholder:font-sans placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
                />
              </div>

              {/* Quick Picker from running/existing containers */}
              {containerRepos.length > 0 && (
                <div className="mt-4 rounded-2xl bg-[var(--ios-fill)]/55 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[var(--ios-fg-secondary)]">
                      快捷选择当前容器镜像 ({containerRepos.length})
                    </span>
                    <div className="relative w-full sm:w-56">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
                      <input
                        type="search"
                        value={repoQuery}
                        onChange={(e) => setRepoQuery(e.target.value)}
                        placeholder="筛选镜像名…"
                        className="w-full rounded-lg border border-[var(--ios-border)] bg-[var(--ios-card)] py-1 pr-7 pl-8 text-[12px] text-[var(--ios-fg)] outline-none transition placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)]"
                      />
                      {repoQuery && (
                        <button
                          type="button"
                          onClick={() => setRepoQuery('')}
                          aria-label="清空镜像筛选"
                          className="absolute top-1/2 right-2 -translate-y-1/2 text-[var(--ios-fg-tertiary)] hover:text-[var(--ios-fg)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {filteredRepos.map((repo) => {
                      const active = selectedSet.has(repo)
                      return (
                        <button
                          key={repo}
                          type="button"
                          onClick={() => toggleRepo(repo)}
                          title={active ? '点击移出优先名单' : '点击加入优先名单'}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono text-[11.5px] font-medium transition active:scale-95 ${
                            active
                              ? 'bg-[var(--ios-accent)] text-white shadow-xs'
                              : 'border border-[var(--ios-border)] bg-[var(--ios-card)] text-[var(--ios-fg-secondary)] hover:border-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]'
                          }`}
                        >
                          {active ? (
                            <Check className="h-3 w-3 shrink-0" />
                          ) : (
                            <Plus className="h-3 w-3 shrink-0 opacity-65" />
                          )}
                          <span className="max-w-[240px] truncate">{repo}</span>
                        </button>
                      )
                    })}

                    {!repoQuery && containerRepos.length > filteredRepos.length && !reposExpanded && (
                      <button
                        type="button"
                        onClick={() => setReposExpanded(true)}
                        className="rounded-lg border border-[var(--ios-accent)]/40 bg-[var(--ios-accent)]/10 px-2.5 py-1 text-[11.5px] font-medium text-[var(--ios-accent)] transition hover:bg-[var(--ios-accent)]/18"
                      >
                        展开全部 {containerRepos.length} 个
                      </button>
                    )}
                    {!repoQuery && reposExpanded && containerRepos.length > 10 && (
                      <button
                        type="button"
                        onClick={() => setReposExpanded(false)}
                        className="rounded-lg bg-[var(--ios-fill)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]"
                      >
                        收起
                      </button>
                    )}
                  </div>

                  {repoQuery && filteredRepos.length === 0 && (
                    <p className="mt-2 text-[12px] text-[var(--ios-fg-tertiary)]">
                      没有匹配的容器镜像
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Card 2: Cron Schedule & Cleanup */}
            <section className="ios-card rounded-[22px] p-5 sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FF9F0A]/15 text-[var(--ios-orange)]">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold tracking-tight text-[var(--ios-fg)]">
                    检测周期（两档）与清理策略
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[var(--ios-fg-secondary)]">
                    使用标准 5 段 Cron 表达式（分 时 日 月 周），保存后动态重挂定时任务，无需重启容器。
                  </p>
                </div>
              </div>

              {/* Fast Tier Cron */}
              <div className="mt-5">
                <label
                  htmlFor="settings-check-cron"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--ios-fg)]"
                >
                  快档周期（优先名单）
                </label>
                <input
                  id="settings-check-cron"
                  type="text"
                  value={checkCron}
                  onChange={(e) => setCheckCron(e.target.value)}
                  placeholder="留空走环境变量 CHECK_CRON 或默认 30 * * * *"
                  className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition placeholder:font-sans placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {FAST_CRON_PRESETS.map((preset) => {
                    const active = checkCron.trim() === preset.value
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setCheckCron(preset.value)}
                        className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition active:scale-95 ${
                          active
                            ? 'bg-[var(--ios-accent)] text-white shadow-xs'
                            : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Slow Tier Cron */}
              <div className="mt-5 border-t border-[var(--ios-separator)] pt-5">
                <label
                  htmlFor="settings-check-cron-others"
                  className="mb-1.5 block text-[13px] font-semibold text-[var(--ios-fg)]"
                >
                  慢档周期（不在优先名单里的其余镜像）
                </label>
                <input
                  id="settings-check-cron-others"
                  type="text"
                  value={checkCronOthers}
                  onChange={(e) => setCheckCronOthers(e.target.value)}
                  placeholder="留空默认每天 4:30 (30 4 * * *)；填 off 关闭慢档"
                  className="w-full rounded-xl border border-[var(--ios-border)] bg-[var(--ios-card-elevated)] px-3.5 py-2.5 font-mono text-[13px] text-[var(--ios-fg)] outline-none transition placeholder:font-sans placeholder:text-[var(--ios-fg-tertiary)] focus:border-[var(--ios-accent)] focus:ring-2 focus:ring-[var(--ios-accent)]/20"
                />
                <p className="mt-1.5 text-[12px] text-[var(--ios-fg-tertiary)]">
                  优先名单为空时快档已覆盖全部镜像，慢档会自动跳过；填写 <code className="font-mono">off</code> 可关闭慢档。
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SLOW_CRON_PRESETS.map((preset) => {
                    const active = checkCronOthers.trim().toLowerCase() === preset.value
                    return (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setCheckCronOthers(preset.value)}
                        className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition active:scale-95 ${
                          active
                            ? 'bg-[var(--ios-accent)] text-white shadow-xs'
                            : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Clean Old Image iOS Switch */}
              <div className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--ios-separator)] pt-5">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--ios-green)]/14 text-[var(--ios-green)]">
                    <Trash2 className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-[13.5px] font-semibold text-[var(--ios-fg)]">
                      更新容器后自动清理旧镜像
                    </div>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--ios-fg-tertiary)]">
                      仅删除本次更新前被替换掉的旧镜像；若仍被其它容器引用则自动跳过。
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={cleanOldImage}
                  aria-label="更新容器后自动清理旧镜像"
                  onClick={() => setCleanOldImage((v) => !v)}
                  className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 ${
                    cleanOldImage ? 'bg-[var(--ios-green)]' : 'bg-[var(--ios-fill-strong)]'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      cleanOldImage ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Form Footer Bar */}
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ios-separator)] pt-4">
                <div className="text-[12.5px]">
                  {isDirty ? (
                    <span className="inline-flex items-center gap-1.5 font-medium text-[var(--ios-orange)]">
                      <span className="h-2 w-2 rounded-full bg-[var(--ios-orange)]" />
                      有未保存的更改（支持 Ctrl/Cmd + S）
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[var(--ios-fg-tertiary)]">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--ios-green)]" />
                      当前表单与服务端配置一致
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {isDirty && (
                    <button
                      type="button"
                      onClick={handleReset}
                      disabled={saving}
                      className="rounded-xl bg-[var(--ios-fill)] px-3.5 py-2 text-[13px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] disabled:opacity-50"
                    >
                      还原
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-50"
                  >
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    {saving ? '保存中…' : '保存并立即生效'}
                  </button>
                </div>
              </div>
            </section>
          </form>

          {/* Right Column: Effective Summary, Theme & Version */}
          <div className="space-y-5 lg:col-span-4">
            {/* Effective Settings Summary */}
            <section className="ios-card rounded-[22px] p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#30D158]/14 text-[var(--ios-green)]">
                  <FileText className="h-4 w-4" />
                </div>
                <h2 className="text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]">
                  当前生效配置
                </h2>
              </div>

              <dl className="mt-4 divide-y divide-[var(--ios-separator)] text-[12.5px]">
                <div className="flex items-start justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[var(--ios-fg-tertiary)]">优先名单</dt>
                  <dd className="min-w-0 text-right font-mono break-all text-[var(--ios-fg)]">
                    {savedView.effectiveOnly || (
                      <span className="font-sans text-[var(--ios-fg-secondary)]">
                        全部镜像走快档
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[var(--ios-fg-tertiary)]">快档周期</dt>
                  <dd className="font-mono font-medium text-[var(--ios-fg)]">
                    {savedView.effectiveCron || '—'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[var(--ios-fg-tertiary)]">慢档周期</dt>
                  <dd className="font-mono font-medium text-[var(--ios-fg)]">
                    {savedView.effectiveOthersCron || (
                      <span className="font-sans text-[var(--ios-fg-tertiary)]">已关闭</span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="shrink-0 text-[var(--ios-fg-tertiary)]">旧镜像清理</dt>
                  <dd>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        savedView.cleanOldImage
                          ? 'bg-[var(--ios-green)]/14 text-[var(--ios-green)]'
                          : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
                      }`}
                    >
                      {savedView.cleanOldImage ? '已开启' : '已关闭'}
                    </span>
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 pt-2.5">
                  <dt className="shrink-0 text-[var(--ios-fg-tertiary)]">配置文件</dt>
                  <dd className="min-w-0 text-right font-mono text-[11.5px] break-all text-[var(--ios-fg-secondary)]">
                    {savedView.settingsFile || '/data/settings.json'}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 rounded-xl bg-[var(--ios-fill)]/60 px-3 py-2 text-[11.5px] leading-relaxed text-[var(--ios-fg-tertiary)]">
                生效优先级：网页设置文件 &gt; 环境变量 &gt; 内置默认。留空表示回退到环境变量或默认值。
              </p>
            </section>

            {/* Appearance Card */}
            <section className="ios-card rounded-[22px] p-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#5E5CE6]/14 text-[#5E5CE6] dark:text-[#7D7AFF]">
                  <Settings className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]">
                    外观主题
                  </h2>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-1.5 rounded-xl bg-[var(--ios-fill)] p-1">
                {THEME_OPTIONS.map((opt) => {
                  const Icon = opt.icon
                  const selected = mode === opt.mode
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setMode(opt.mode)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-medium transition-all ${
                        selected
                          ? 'bg-[var(--ios-card)] text-[var(--ios-fg)] shadow-sm'
                          : 'text-[var(--ios-fg-secondary)] hover:text-[var(--ios-fg)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* Version & Program Update Card */}
            <section className="ios-card rounded-[22px] p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#BF5AF2]/14 text-[#AF52DE] dark:text-[#BF5AF2]">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <h2 className="text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]">
                    版本信息
                  </h2>
                </div>
                {hasProgramUpdate && (
                  <span className="rounded-full bg-[var(--ios-orange)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ios-orange)]">
                    有新版本
                  </span>
                )}
              </div>

              <dl className="mt-4 divide-y divide-[var(--ios-separator)] text-[12.5px]">
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--ios-fg-tertiary)]">后端版本</dt>
                  <dd className="font-mono font-medium text-[var(--ios-fg)]">
                    {localVer?.version || '—'}
                  </dd>
                </div>

                {localVer?.buildDate && (
                  <div className="flex items-center justify-between gap-3 py-2.5">
                    <dt className="text-[var(--ios-fg-tertiary)]">构建时间</dt>
                    <dd className="font-mono text-[12px] text-[var(--ios-fg-secondary)]">
                      {localVer.buildDate}
                    </dd>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-[var(--ios-fg-tertiary)]">远端版本</dt>
                  <dd className="font-mono text-[var(--ios-fg)]">
                    {remoteVer ? (
                      <span
                        className={
                          hasProgramUpdate
                            ? 'font-semibold text-[var(--ios-orange)]'
                            : 'text-[var(--ios-green)]'
                        }
                      >
                        {remoteVer}
                      </span>
                    ) : (
                      <span className="font-sans text-[var(--ios-fg-tertiary)]">未检查</span>
                    )}
                  </dd>
                </div>
              </dl>

              {remoteError && (
                <p className="mt-2 rounded-xl bg-[var(--ios-red)]/10 px-3 py-2 text-[12px] text-[var(--ios-red)]">
                  {remoteError}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleCheckRemoteVersion()}
                  disabled={checkingRemote}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-2 text-[12.5px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-50"
                >
                  {checkingRemote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  检查远端版本
                </button>

                {hasProgramUpdate && (
                  <button
                    type="button"
                    onClick={() => setConfirmUpdateOpen(true)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--ios-orange)] px-3 py-2 text-[12.5px] font-semibold text-white transition hover:brightness-110 active:scale-95"
                  >
                    <DownloadCloud className="h-3.5 w-3.5" />
                    更新程序
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Program Update Confirmation Modal */}
      <ConfirmModal
        open={confirmUpdateOpen}
        title="确认更新 Docker Copilot"
        subtitle={
          remoteVer && localVer?.version
            ? `${localVer.version} → ${remoteVer}`
            : undefined
        }
        description={
          <div className="space-y-1.5">
            <p>
              即将触发在线更新程序。更新完成后服务将在约 10 秒后退出并由容器编排自动拉起，期间页面将短暂断开。
            </p>
            <p className="text-[12px] text-[var(--ios-fg-tertiary)]">
              如当前为自建本地镜像部署，请确认更新策略与容器重启策略（restart policy）已配置。
            </p>
          </div>
        }
        confirmText="确认更新"
        tone="warning"
        loading={updatingProgram}
        onConfirm={() => void handleUpdateProgram()}
        onClose={() => setConfirmUpdateOpen(false)}
      />
    </div>
  )
}
