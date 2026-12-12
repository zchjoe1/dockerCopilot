import React from 'react'
import { Ico } from './icons'
import { PAGES } from './Shell'

// 命令面板（view-4）：⌘K 打开，↑↓ 导航、↵ 选择、Esc 关闭。
export function CommandPalette({ open, onClose, onNav, onAction }) {
  const [q, setQ] = React.useState('')
  const [hi, setHi] = React.useState(0)
  React.useEffect(() => { if (open) { setQ(''); setHi(0) } }, [open])
  if (!open) return null

  const items = [
    ...PAGES.map((p) => ({ key: `nav-${p.id}`, title: `切到${p.label}`, sub: `${p.group} · 页面导航`, icon: p.icon, run: () => onNav(p.id) })),
    { key: 'update', title: '筛选有更新容器', sub: '容器 · 只看有更新', icon: Ico.warn, run: () => onNav('containers') },
    { key: 'backup', title: '创建备份', sub: '备份 · 立即备份全部容器', icon: Ico.backup, run: () => onNav('backups') },
    { key: 'logs', title: '查看容器日志', sub: '日志 · 实时 docker logs', icon: Ico.logs, run: () => onNav('logs') },
  ]
  const shown = items.filter((it) => !q || `${it.title} ${it.sub}`.toLowerCase().includes(q.toLowerCase()))

  const onKey = (e) => {
    if (e.key === 'Escape') onClose()
    if (e.key === 'ArrowDown') { e.preventDefault(); setHi((v) => Math.min(shown.length - 1, v + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setHi((v) => Math.max(0, v - 1)) }
    if (e.key === 'Enter') { shown[hi]?.run(); onClose() }
  }

  return (
    <div className="scrim" onClick={onClose} onKeyDown={onKey}>
      <div className="cmd" onClick={(e) => e.stopPropagation()} tabIndex={-1} ref={(el) => el?.focus()}>
        <div className="cs"><Ico.search /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="What would you like to do?" aria-label="命令搜索" /><span className="kbd">Esc</span></div>
        <div className="gl">SUGGESTED ACTIONS</div>
        {shown.map((it, i) => {
          const Icon = it.icon
          return <div key={it.key} className={`item${i === hi ? ' hi' : ''}`} onMouseEnter={() => setHi(i)} onClick={() => { it.run(); onClose() }}>
            <span className="ic"><Icon /></span><span className="tx"><b>{it.title}</b><small>{it.sub}</small></span>
            {i === hi ? <span className="rt">↵</span> : null}
          </div>
        })}
        <div className="cf"><span><span className="kbd">↑↓</span> to navigate</span><span><span className="kbd">↵</span> to select</span><span><span className="kbd">Esc</span> to close</span></div>
      </div>
    </div>
  )
}
