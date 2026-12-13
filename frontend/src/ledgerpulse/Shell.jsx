import React from 'react'
import { Ico } from './Icons'

// 顶栏在每页都有；稿里 5 个 tab（概览/容器/镜像/日志/编排），设置走右上角或命令面板。
// 我们的应用七页：概览/容器/镜像/日志/备份/编排/设置。
const NAV = [
  ['overview', '概览', Ico.overview],
  ['containers', '容器', Ico.containers],
  ['images', '镜像', Ico.images],
  ['logs', '日志', Ico.logs],
  ['backups', '备份', Ico.backup],
  ['compose', '编排', Ico.compose],
  ['settings', '设置', Ico.settings],
]

// 窄屏（≤600px）标志：用于响应式文案（如环境选择器的短标签）。
function useNarrow() {
  const [narrow, setNarrow] = React.useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width:600px)').matches)
  React.useEffect(() => {
    const q = window.matchMedia('(max-width:600px)')
    const sync = () => setNarrow(q.matches)
    q.addEventListener('change', sync)
    return () => q.removeEventListener('change', sync)
  }, [])
  return narrow
}

export function Topbar({ page, onNav, onCommand, right }) {
  const narrow = useNarrow()
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand"><span className="mark"><Ico.mark /></span>Docker Copilot</div>
        <nav className="nav-tabs">
          {NAV.map(([id, label]) => (
            <button key={id} className={`nav-tab${page === id ? ' is-active' : ''}`} onClick={() => onNav(id)}>{label}</button>
          ))}
        </nav>
      </div>
      <div className="topbar-right">
        {/* 窄屏缩短文案，避免 select 里出现半截「本机 docke」 */}
        <select className="control-select" aria-label="环境"><option>{narrow ? '本机' : '本机 docker'}</option></select>
        {right}
        <button className="btn" onClick={onCommand} aria-label="命令面板"><Ico.command /> ⌘K</button>
      </div>
    </header>
  )
}

export function Shell({ page, onNav, onCommand, children }) {
  return <div className="app-shell"><Topbar page={page} onNav={onNav} onCommand={onCommand} />{children}</div>
}

// 四联 KPI（稿里每页都有），data: [{label, value, delta?, warn?, sub?}]
export function KpiStrip({ items }) {
  return (
    <section className="kpi-strip">
      {items.map((k, i) => (
        <div className="kpi-item" key={i}>
          <span className="kpi-label">{k.label}</span>
          <div className="kpi-value-row">
            <span className="kpi-value tabular">{k.value}</span>
            {k.delta ? <span className={`kpi-delta tabular${k.warn ? ' is-warn' : ''}`}>{k.delta}</span> : null}
          </div>
          <span className="kpi-sub">{k.sub}</span>
        </div>
      ))}
    </section>
  )
}
