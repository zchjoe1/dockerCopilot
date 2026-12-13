import React from 'react'
import { Ico } from './Icons'

const NAV = [
  ['overview', '概览', Ico.overview], ['containers', '容器', Ico.containers],
  ['images', '镜像', Ico.images], ['logs', '日志', Ico.logs],
  ['backups', '备份', Ico.backup], ['compose', '编排', Ico.compose],
  ['settings', '设置', Ico.settings],
]

export function CommandPalette({ open, onClose, onNav, onAction }) {
  const [q, setQ] = React.useState('')
  const [hi, setHi] = React.useState(0)
  React.useEffect(() => { if (open) { setQ(''); setHi(0) } }, [open])
  if (!open) return null
  const items = [
    ...NAV.map(([id, label, icon]) => ({ key: id, title: `切到${label}`, sub: '页面导航', icon, run: () => onNav(id) })),
    { key: 'backup', title: '创建备份', sub: '备份 · 立即备份全部容器', icon: Ico.backup, run: () => onNav('backups') },
  ]
  const shown = items.filter((it) => !q || `${it.title} ${it.sub}`.toLowerCase().includes(q.toLowerCase()))
  const onKey = (e) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((v) => Math.min(shown.length - 1, v + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi((v) => Math.max(0, v - 1)) }
    if (e.key === 'Enter') { shown[hi]?.run(); onClose() }
  }
  return (
    <div className="confirm-scrim" onClick={onClose} onKeyDown={onKey}>
      <div className="lp-cmd" onClick={(e) => e.stopPropagation()}>
        <div className="lp-cmd-s"><Ico.search /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="What would you like to do?" aria-label="命令搜索" /><span className="kbd">Esc</span></div>
        <div className="lp-cmd-gl">SUGGESTED ACTIONS</div>
        {shown.map((it, i) => { const Icon = it.icon; return (
          <div key={it.key} className={`lp-cmd-i${i === hi ? ' hi' : ''}`} onMouseEnter={() => setHi(i)} onClick={() => { it.run(); onClose() }}>
            <span className="lp-cmd-ic"><Icon /></span><span><b>{it.title}</b><small>{it.sub}</small></span>{i === hi ? <span style={{ marginLeft: 'auto', color: 'var(--text-muted)' }}>↵</span> : null}
          </div>
        )})}
        <div className="lp-cmd-f"><span><span className="kbd">↑↓</span> 导航</span><span><span className="kbd">↵</span> 选择</span><span><span className="kbd">Esc</span> 关闭</span></div>
      </div>
    </div>
  )
}
