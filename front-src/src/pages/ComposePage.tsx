import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  FileCode2,
  RefreshCw,
  Search,
  Save,
  Undo2,
  Play,
  RotateCw,
  Square,
  Download,
  CheckSquare,
  AlertTriangle,
  Terminal,
  Copy,
  Trash2,
  Loader2,
  FolderOpen,
  Clock,
  CheckCircle2,
  XCircle,
  X,
} from 'lucide-react'
import {
  ApiError,
  applyCompose,
  listComposeProjects,
  readComposeFile,
  saveComposeFile,
  type ComposeAction,
  type ComposeListResponse,
  type ComposeProject,
} from '@/api'
import { useToast } from '@/contexts/ToastContext'
import { ConfirmModal } from '@/components/ConfirmModal'
import { AnsiLine } from '@/components/AnsiLine'
import { formatBytes } from '@/utils/format'
import { stripAnsi } from '@/utils/ansi'

interface CommandResult {
  project: string
  action: ComposeAction
  ok: boolean
  output: string
  errorMsg?: string
  at: string
}

const ACTION_LABELS: Record<ComposeAction, string> = {
  config: '语法校验 (config)',
  pull: '拉取镜像 (pull)',
  up: '编排生效 (up -d)',
  restart: '重启服务 (restart)',
  down: '停止并移除 (down)',
}

function basename(path: string): string {
  const parts = (path || '').split('/')
  return parts[parts.length - 1] || path
}

interface ComposePageProps {
  isActive?: boolean
}

export function ComposePage({ isActive = true }: ComposePageProps) {
  const toast = useToast()

  const [meta, setMeta] = useState<ComposeListResponse | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [refreshingList, setRefreshingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)

  const [projectQuery, setProjectQuery] = useState('')
  const [selectedName, setSelectedName] = useState<string | null>(null)
  const [activeProject, setActiveProject] = useState<ComposeProject | null>(null)

  const [savedContent, setSavedContent] = useState('')
  const [content, setContent] = useState('')
  const [loadingFile, setLoadingFile] = useState(false)
  const [fileError, setFileError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [lastBackupPath, setLastBackupPath] = useState<string | null>(null)

  const [runningAction, setRunningAction] = useState<ComposeAction | null>(null)
  const [cmdResult, setCmdResult] = useState<CommandResult | null>(null)

  // Confirmation modals
  const [pendingSwitch, setPendingSwitch] = useState<string | null>(null)
  const [confirmDownOpen, setConfirmDownOpen] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  const isDirty = activeProject !== null && content !== savedContent

  const loadFile = useCallback(
    async (name: string) => {
      setSelectedName(name)
      setLoadingFile(true)
      setFileError(null)
      setLastBackupPath(null)
      try {
        const res = await readComposeFile(name)
        setActiveProject(res.project)
        setSavedContent(res.content)
        setContent(res.content)
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取 Compose 文件失败'
        setFileError(msg)
        setActiveProject(null)
        toast.error(msg)
      } finally {
        setLoadingFile(false)
      }
    },
    [toast],
  )

  const fetchProjects = useCallback(
    async (silent = false, autoPick = false) => {
      if (!silent) setRefreshingList(true)
      try {
        const data = await listComposeProjects()
        const projects = Array.isArray(data?.projects) ? data.projects : []
        setMeta({ ...data, projects })
        setListError(null)

        if (autoPick && projects.length > 0) {
          void loadFile(projects[0].name)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '读取 Compose 项目列表失败'
        setListError(msg)
        if (!silent) toast.error(msg)
      } finally {
        setLoadingList(false)
        setRefreshingList(false)
      }
    },
    [loadFile, toast],
  )

  useEffect(() => {
    void fetchProjects(false, true)
  }, [fetchProjects])

  const projects = meta?.projects ?? []
  const filteredProjects = useMemo(() => {
    const q = projectQuery.trim().toLowerCase()
    if (!q) return projects
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.configFile.toLowerCase().includes(q),
    )
  }, [projects, projectQuery])

  const requestSelectProject = (name: string) => {
    if (name === selectedName) return
    if (isDirty) {
      setPendingSwitch(name)
      return
    }
    void loadFile(name)
  }

  const handleSave = useCallback(async (): Promise<boolean> => {
    if (!activeProject || saving) return false
    if (!content.trim()) {
      toast.error('Compose 内容不能为空')
      return false
    }
    setSaving(true)
    try {
      const res = await saveComposeFile(activeProject.name, content)
      setSavedContent(content)
      setLastBackupPath(res?.backup || null)
      toast.success(`已保存 ${activeProject.name}${res?.backup ? '（已自动备份）' : ''}`)
      void fetchProjects(true, false)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败')
      return false
    } finally {
      setSaving(false)
    }
  }, [activeProject, content, fetchProjects, saving, toast])

  const runAction = useCallback(
    async (action: ComposeAction, saveFirst = false) => {
      if (!activeProject || runningAction) return
      if (saveFirst && isDirty) {
        const ok = await handleSave()
        if (!ok) return
      }

      setRunningAction(action)
      const targetName = activeProject.name
      try {
        const res = await applyCompose(targetName, action)
        setCmdResult({
          project: targetName,
          action,
          ok: res.ok !== false,
          output: res.output || '（无输出）',
          at: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        })
        toast.success(`${targetName} · ${ACTION_LABELS[action]} 成功`)
      } catch (err) {
        let output = ''
        let errorMsg = err instanceof Error ? err.message : '命令执行失败'
        if (err instanceof ApiError && err.data && typeof err.data === 'object') {
          const d = err.data as { output?: string }
          if (typeof d.output === 'string') output = d.output
        }
        setCmdResult({
          project: targetName,
          action,
          ok: false,
          output: output || errorMsg,
          errorMsg,
          at: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        })
        toast.error(`${targetName} · ${ACTION_LABELS[action]} 失败`)
      } finally {
        setRunningAction(null)
      }
    },
    [activeProject, handleSave, isDirty, runningAction, toast],
  )

  // Ctrl+S / Cmd+S shortcut (only when Compose tab is active)
  useEffect(() => {
    if (!isActive) return
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        if (activeProject && isDirty) {
          e.preventDefault()
          void handleSave()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeProject, handleSave, isActive, isDirty])

  const handleEditorKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault()
      const el = e.currentTarget
      const start = el.selectionStart
      const end = el.selectionEnd
      const next = content.slice(0, start) + '  ' + content.slice(end)
      setContent(next)
      requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2
          textareaRef.current.selectionEnd = start + 2
        }
      })
    }
  }

  const lineCount = useMemo(() => (content ? content.split('\n').length : 0), [content])

  const copyOutput = async () => {
    if (!cmdResult?.output) return
    try {
      await navigator.clipboard.writeText(stripAnsi(cmdResult.output))
      toast.success('已复制命令输出')
    } catch {
      toast.error('复制失败')
    }
  }

  const composeReady = meta?.available !== false

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--ios-fg)] sm:text-[28px]">
            Compose
          </h1>
          <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">
            在线编辑飞牛 Compose 项目并一键校验、拉取与编排生效
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchProjects(false, !selectedName)}
          disabled={refreshingList}
          className="ios-card inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-[var(--ios-fg)] transition hover:border-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
          刷新项目
        </button>
      </div>

      {/* Availability Warning */}
      {meta && !composeReady && (
        <div className="ios-card flex items-start gap-3 rounded-[18px] border-[var(--ios-orange)]/40 bg-[var(--ios-orange)]/10 p-4 text-[13px]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ios-orange)]" />
          <div className="min-w-0 space-y-1">
            <div className="font-semibold text-[var(--ios-fg)]">Compose 运行环境未就绪</div>
            <p className="text-[12.5px] leading-relaxed text-[var(--ios-fg-secondary)]">
              请确认挂载目录 <code className="font-mono text-[var(--ios-fg)]">{meta.root}</code> 与{' '}
              <code className="font-mono text-[var(--ios-fg)]">docker-compose</code> 二进制{' '}
              <code className="font-mono text-[var(--ios-fg)]">{meta.bin}</code> 已就位（可通过环境变量{' '}
              <code className="font-mono">DC_COMPOSE_BIN</code> 覆盖）。
            </p>
          </div>
        </div>
      )}

      {/* List Error */}
      {listError && !loadingList && projects.length === 0 && (
        <div className="ios-card flex flex-col items-center justify-center gap-3 rounded-[22px] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--ios-red)]/14 text-[var(--ios-red)]">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold">无法扫描 Compose 目录</h2>
            <p className="mt-1 text-[13px] text-[var(--ios-fg-tertiary)]">{listError}</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchProjects(false, true)}
            className="mt-1 rounded-xl bg-[var(--ios-accent)] px-4 py-2 text-[13px] font-semibold text-white transition hover:brightness-110 active:scale-95"
          >
            重试
          </button>
        </div>
      )}

      {/* Master-Detail Workspace */}
      {(!listError || projects.length > 0) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Project List */}
          <aside className="ios-card flex flex-col overflow-hidden rounded-[22px] lg:col-span-4 xl:col-span-3">
            <div className="border-b border-[var(--ios-border)] p-3.5">
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <span className="text-[13px] font-semibold text-[var(--ios-fg)]">
                  项目目录 ({projects.length})
                </span>
                {meta?.root && (
                  <span
                    title={meta.root}
                    className="max-w-[140px] truncate font-mono text-[11px] text-[var(--ios-fg-tertiary)]"
                  >
                    {meta.root}
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-fg-tertiary)]" />
                <input
                  type="search"
                  value={projectQuery}
                  onChange={(e) => setProjectQuery(e.target.value)}
                  placeholder="筛选项目…"
                  className="w-full rounded-xl bg-[var(--ios-fill)] py-1.5 pr-7 pl-8 text-[12.5px] text-[var(--ios-fg)] outline-none transition placeholder:text-[var(--ios-fg-tertiary)] focus:ring-2 focus:ring-[var(--ios-accent)]/30"
                />
                {projectQuery && (
                  <button
                    type="button"
                    onClick={() => setProjectQuery('')}
                    aria-label="清空项目筛选"
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-0.5 text-[var(--ios-fg-tertiary)] hover:text-[var(--ios-fg)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[320px] divide-y divide-[var(--ios-separator)] overflow-y-auto lg:max-h-[620px]">
              {loadingList ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="animate-pulse space-y-2 p-3.5">
                    <div className="h-4 w-2/3 rounded bg-[var(--ios-fill)]" />
                    <div className="h-3 w-1/2 rounded bg-[var(--ios-fill)]" />
                  </div>
                ))
              ) : filteredProjects.length === 0 ? (
                <div className="px-4 py-10 text-center text-[12.5px] text-[var(--ios-fg-tertiary)]">
                  {projects.length === 0 ? '未发现包含 compose 文件的子目录' : '没有匹配的项目'}
                </div>
              ) : (
                filteredProjects.map((p) => {
                  const selected = p.name === selectedName
                  return (
                    <button
                      key={p.name}
                      type="button"
                      onClick={() => requestSelectProject(p.name)}
                      className={`flex w-full items-start gap-2.5 px-3.5 py-3 text-left transition ${
                        selected
                          ? 'bg-[var(--ios-accent)]/12 text-[var(--ios-accent)]'
                          : 'hover:bg-[var(--ios-fill)]/55'
                      }`}
                    >
                      <FolderOpen
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          selected ? 'text-[var(--ios-accent)]' : 'text-[var(--ios-fg-tertiary)]'
                        }`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span
                            className={`truncate text-[13.5px] font-semibold ${
                              selected ? 'text-[var(--ios-accent)]' : 'text-[var(--ios-fg)]'
                            }`}
                          >
                            {p.name}
                          </span>
                          <span className="shrink-0 font-mono text-[10.5px] text-[var(--ios-fg-tertiary)] tabular-nums">
                            {formatBytes(p.size)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-[var(--ios-fg-tertiary)]">
                          <span className="truncate font-mono">{basename(p.configFile)}</span>
                        </div>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </aside>

          {/* Right: Editor & Action Console */}
          <section className="space-y-4 lg:col-span-8 xl:col-span-9">
            <div className="ios-card overflow-hidden rounded-[22px]">
              {/* Editor Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ios-border)] px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileCode2 className="h-4.5 w-4.5 shrink-0 text-[var(--ios-accent)]" />
                    <h2 className="truncate text-[15px] font-semibold text-[var(--ios-fg)]">
                      {activeProject ? activeProject.name : selectedName || '请选择一个项目'}
                    </h2>
                    {isDirty && (
                      <span className="rounded-full bg-[var(--ios-orange)]/15 px-2 py-0.5 text-[11px] font-semibold text-[var(--ios-orange)]">
                        未保存
                      </span>
                    )}
                  </div>
                  {activeProject && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-[var(--ios-fg-tertiary)]">
                      <span className="truncate font-mono">{activeProject.configFile}</span>
                      {activeProject.modTime && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="h-3 w-3" />
                          {activeProject.modTime}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Save / Revert */}
                {activeProject && (
                  <div className="flex items-center gap-2">
                    {isDirty && (
                      <button
                        type="button"
                        disabled={saving || Boolean(runningAction)}
                        onClick={() => setContent(savedContent)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg-secondary)] transition hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)] disabled:opacity-50"
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                        还原
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!isDirty || saving || Boolean(runningAction)}
                      onClick={() => void handleSave()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-accent)] px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:brightness-110 active:scale-95 disabled:opacity-45"
                    >
                      {saving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      保存
                    </button>
                  </div>
                )}
              </div>

              {/* Action Bar */}
              {activeProject && (
                <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ios-border)] bg-[var(--ios-card-elevated)]/60 px-4 py-2.5 sm:px-5">
                  <button
                    type="button"
                    disabled={!composeReady || Boolean(runningAction) || saving}
                    onClick={() => void runAction('up', true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-green)]/16 px-3 py-1.5 text-[12px] font-semibold text-[var(--ios-green)] transition hover:bg-[var(--ios-green)]/25 active:scale-95 disabled:opacity-45"
                  >
                    {runningAction === 'up' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5 fill-current" />
                    )}
                    {isDirty ? '保存并生效 (up -d)' : '生效 (up -d)'}
                  </button>

                  <button
                    type="button"
                    disabled={!composeReady || Boolean(runningAction) || saving}
                    onClick={() => void runAction('pull', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-45"
                  >
                    {runningAction === 'pull' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5 text-[var(--ios-accent)]" />
                    )}
                    拉取镜像
                  </button>

                  <button
                    type="button"
                    disabled={!composeReady || Boolean(runningAction) || saving}
                    onClick={() => void runAction('restart', false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-45"
                  >
                    {runningAction === 'restart' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCw className="h-3.5 w-3.5" />
                    )}
                    重启
                  </button>

                  <button
                    type="button"
                    disabled={!composeReady || Boolean(runningAction) || saving}
                    onClick={() => void runAction('config', isDirty)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition hover:bg-[var(--ios-fill-strong)] active:scale-95 disabled:opacity-45"
                  >
                    {runningAction === 'config' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckSquare className="h-3.5 w-3.5 text-[var(--ios-fg-secondary)]" />
                    )}
                    语法校验
                  </button>

                  <button
                    type="button"
                    disabled={!composeReady || Boolean(runningAction) || saving}
                    onClick={() => setConfirmDownOpen(true)}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-xl bg-[var(--ios-red)]/12 px-3 py-1.5 text-[12px] font-medium text-[var(--ios-red)] transition hover:bg-[var(--ios-red)]/20 active:scale-95 disabled:opacity-45"
                  >
                    {runningAction === 'down' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Square className="h-3 w-3 fill-current" />
                    )}
                    停止 (down)
                  </button>
                </div>
              )}

              {/* Editor Body */}
              {loadingFile ? (
                <div className="flex h-[420px] items-center justify-center gap-2 text-[13px] text-[var(--ios-fg-tertiary)]">
                  <Loader2 className="h-4.5 w-4.5 animate-spin text-[var(--ios-accent)]" />
                  正在读取配置文件…
                </div>
              ) : fileError ? (
                <div className="flex h-[320px] flex-col items-center justify-center gap-2 px-6 text-center">
                  <AlertTriangle className="h-6 w-6 text-[var(--ios-red)]" />
                  <p className="text-[13px] text-[var(--ios-fg-secondary)]">{fileError}</p>
                </div>
              ) : !activeProject ? (
                <div className="flex h-[320px] flex-col items-center justify-center gap-2 px-6 text-center text-[13px] text-[var(--ios-fg-tertiary)]">
                  <FileCode2 className="h-8 w-8 opacity-40" />
                  <span>从左侧选择一个 Compose 项目即可查看和编辑</span>
                </div>
              ) : (
                <>
                  <textarea
                    ref={textareaRef}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onKeyDown={handleEditorKeyDown}
                    spellCheck={false}
                    aria-label="Compose YAML 编辑器"
                    className="block h-[420px] w-full resize-y bg-transparent p-4 font-mono text-[12.5px] leading-[1.6] text-[var(--ios-fg)] outline-none sm:px-5"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-border)] bg-[var(--ios-card-elevated)]/50 px-4 py-2 text-[11px] text-[var(--ios-fg-tertiary)]">
                    <div className="flex items-center gap-3 tabular-nums">
                      <span>{lineCount} 行</span>
                      <span>{formatBytes(new Blob([content]).size)}</span>
                      <span>Tab 缩进 2 空格 · Ctrl/⌘+S 保存</span>
                    </div>
                    {lastBackupPath && (
                      <span className="truncate font-mono text-[var(--ios-green)]">
                        已自动备份：{basename(lastBackupPath)}
                      </span>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Command Output Console */}
            {(runningAction || cmdResult) && (
              <div className="ios-card overflow-hidden rounded-[22px]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ios-border)] px-4 py-3 sm:px-5">
                  <div className="flex items-center gap-2 text-[13px] font-semibold">
                    <Terminal className="h-4 w-4 text-[var(--ios-accent)]" />
                    <span>执行输出</span>
                    {runningAction ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ios-accent)]/14 px-2 py-0.5 text-[11px] font-medium text-[var(--ios-accent)]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        正在执行 {ACTION_LABELS[runningAction]}…
                      </span>
                    ) : cmdResult ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          cmdResult.ok
                            ? 'bg-[var(--ios-green)]/14 text-[var(--ios-green)]'
                            : 'bg-[var(--ios-red)]/14 text-[var(--ios-red)]'
                        }`}
                      >
                        {cmdResult.ok ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <XCircle className="h-3 w-3" />
                        )}
                        {cmdResult.project} · {ACTION_LABELS[cmdResult.action]} · {cmdResult.at}
                      </span>
                    ) : null}
                  </div>

                  {cmdResult && !runningAction && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void copyOutput()}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ios-fill)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]"
                      >
                        <Copy className="h-3 w-3" />
                        复制
                      </button>
                      <button
                        type="button"
                        onClick={() => setCmdResult(null)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--ios-fill)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill-strong)] hover:text-[var(--ios-fg)]"
                      >
                        <Trash2 className="h-3 w-3" />
                        清空
                      </button>
                    </div>
                  )}
                </div>

                <pre className="max-h-[300px] overflow-auto bg-[#0d0e11] p-4 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[#e5e7eb] sm:px-5">
                  {runningAction ? (
                    `正在运行 docker-compose ${runningAction}（最长等待 5 分钟）…`
                  ) : cmdResult?.output ? (
                    <AnsiLine text={cmdResult.output} />
                  ) : null}
                </pre>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Confirm Discard Unsaved Changes */}
      <ConfirmModal
        open={Boolean(pendingSwitch)}
        title="放弃未保存的修改？"
        subtitle={activeProject?.name}
        description="当前 Compose 配置文件有尚未保存的更改，切换项目将丢失这些编辑内容。"
        confirmText="放弃并切换"
        tone="warning"
        onConfirm={() => {
          const next = pendingSwitch
          setPendingSwitch(null)
          if (next) void loadFile(next)
        }}
        onClose={() => setPendingSwitch(null)}
      />

      {/* Confirm Compose Down */}
      <ConfirmModal
        open={confirmDownOpen}
        title="停止并移除项目容器"
        subtitle={activeProject?.name}
        description={
          <>
            确认对项目 <code className="font-mono text-[var(--ios-fg)]">{activeProject?.name}</code> 执行{' '}
            <code className="font-mono text-[var(--ios-fg)]">docker-compose down</code> 吗？
            该操作会停止并移除此项目编排创建的容器与默认网络（不会删除命名卷和本地挂载数据）。
          </>
        }
        confirmText="执行 down"
        tone="danger"
        loading={runningAction === 'down'}
        onConfirm={() => {
          setConfirmDownOpen(false)
          void runAction('down', false)
        }}
        onClose={() => setConfirmDownOpen(false)}
      />
    </div>
  )
}
