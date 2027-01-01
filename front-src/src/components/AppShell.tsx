import type { ReactNode } from 'react'
import {
  Box,
  Layers,
  Archive,
  FileCode2,
  ScrollText,
  Settings,
  Moon,
  Sun,
  Monitor,
} from 'lucide-react'
import { ROUTES, type PageId } from '@/navigation/routes'
import { useTheme, type ThemeMode } from '@/contexts/ThemeContext'

const NAV_ICONS: Record<PageId, typeof Box> = {
  containers: Box,
  images: Layers,
  backups: Archive,
  compose: FileCode2,
  logs: ScrollText,
  settings: Settings,
}

export interface ShellSummary {
  totalContainers?: number
  runningContainers?: number
  updatableContainers?: number
  backendVersion?: string
}

interface AppShellProps {
  currentPage: PageId
  onNavigate: (page: PageId) => void
  summary?: ShellSummary
  children: ReactNode
}

const THEME_OPTIONS: { mode: ThemeMode; label: string; icon: typeof Moon }[] = [
  { mode: 'dark', label: '深色', icon: Moon },
  { mode: 'light', label: '浅色', icon: Sun },
  { mode: 'system', label: '自动', icon: Monitor },
]

export function AppShell({ currentPage, onNavigate, summary, children }: AppShellProps) {
  const { mode, setMode, cycleMode } = useTheme()
  const activeRoute = ROUTES.find((r) => r.id === currentPage) ?? ROUTES[0]
  const updatable = summary?.updatableContainers ?? 0

  return (
    <div className="min-h-full bg-[var(--ios-bg)] text-[var(--ios-fg)] transition-colors duration-200">
      {/* Desktop Sidebar */}
      <aside className="ios-chrome fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-[var(--ios-border)] lg:flex">
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 pt-6 pb-5">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[12px] border border-[var(--ios-border)] bg-[var(--ios-card)] shadow-sm">
            <img src="/logo.png" alt="Docker Copilot" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-[15px] font-semibold tracking-tight text-[var(--ios-fg)]">
              Docker Copilot
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--ios-fg-tertiary)]">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--ios-green)]" />
              <span className="truncate font-mono">
                {summary?.backendVersion ? `v${summary.backendVersion.replace(/^v/, '')}` : '本地实例'}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1" aria-label="主导航">
          {ROUTES.map((route) => {
            const Icon = NAV_ICONS[route.id]
            const active = route.id === currentPage
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onNavigate(route.id)}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14px] font-medium transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-[var(--ios-accent)] text-white shadow-sm'
                    : 'text-[var(--ios-fg-secondary)] hover:bg-[var(--ios-fill)] hover:text-[var(--ios-fg)]'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] shrink-0 transition-transform ${
                    active ? 'text-white' : 'text-[var(--ios-fg-tertiary)] group-hover:text-[var(--ios-fg)]'
                  }`}
                />
                <span className="flex-1 truncate">{route.label}</span>

                {route.id === 'containers' && summary?.totalContainers != null && (
                  <span className="flex items-center gap-1.5">
                    {updatable > 0 && (
                      <span
                        title={`${updatable} 个容器可更新`}
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                          active
                            ? 'bg-white/25 text-white'
                            : 'bg-[var(--ios-orange)]/15 text-[var(--ios-orange)]'
                        }`}
                      >
                        ↑{updatable}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--ios-fill)] text-[var(--ios-fg-secondary)]'
                      }`}
                    >
                      {summary.runningContainers ?? 0}/{summary.totalContainers}
                    </span>
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Bottom Theme Segmented Control */}
        <div className="border-t border-[var(--ios-border)] p-3.5">
          <div className="mb-2 px-1 text-[11px] font-medium tracking-wide text-[var(--ios-fg-tertiary)]">
            外观主题
          </div>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--ios-fill)] p-1">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon
              const selected = mode === opt.mode
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setMode(opt.mode)}
                  className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[12px] font-medium transition-all ${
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
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="ios-chrome sticky top-0 z-30 flex pt-[max(0.75rem,env(safe-area-inset-top))] items-center justify-between border-b border-[var(--ios-border)] px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo.png"
            alt="Docker Copilot"
            className="h-7 w-7 rounded-lg border border-[var(--ios-border)] object-cover"
          />
          <div>
            <div className="text-[15px] leading-tight font-semibold tracking-tight">
              {activeRoute.label}
            </div>
            <div className="text-[11px] text-[var(--ios-fg-tertiary)]">Docker Copilot</div>
          </div>
        </div>

        <button
          type="button"
          onClick={cycleMode}
          aria-label="切换深浅主题"
          className="flex items-center gap-1.5 rounded-full bg-[var(--ios-fill)] px-3 py-1.5 text-[12px] font-medium text-[var(--ios-fg)] transition active:scale-95"
        >
          {mode === 'dark' && <Moon className="h-3.5 w-3.5 text-[var(--ios-accent)]" />}
          {mode === 'light' && <Sun className="h-3.5 w-3.5 text-[var(--ios-orange)]" />}
          {mode === 'system' && <Monitor className="h-3.5 w-3.5 text-[var(--ios-fg-secondary)]" />}
          <span>{mode === 'dark' ? '深色' : mode === 'light' ? '浅色' : '自动'}</span>
        </button>
      </header>

      {/* Main Content Area */}
      <main className="min-h-screen pb-24 lg:pb-10 lg:pl-64">
        <div className="mx-auto w-full max-w-[1380px] px-4 pt-5 sm:px-6 lg:px-8 lg:pt-7">
          {children}
        </div>
      </main>

      {/* Mobile Bottom iOS Tab Bar */}
      <nav
        aria-label="底部导航"
        className="ios-chrome fixed inset-x-0 bottom-0 z-30 border-t border-[var(--ios-border)] px-1 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-6 gap-0.5">
          {ROUTES.map((route) => {
            const Icon = NAV_ICONS[route.id]
            const active = route.id === currentPage
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onNavigate(route.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 transition active:scale-95 ${
                  active ? 'text-[var(--ios-accent)]' : 'text-[var(--ios-fg-tertiary)]'
                }`}
              >
                <div className="relative">
                  <Icon className="h-[20px] w-[20px]" strokeWidth={active ? 2.25 : 1.8} />
                  {route.id === 'containers' && updatable > 0 && (
                    <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--ios-orange)] px-1 text-[9px] font-bold text-white tabular-nums">
                      {updatable}
                    </span>
                  )}
                </div>
                <span className="text-[10px] leading-tight font-medium">{route.shortLabel}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
