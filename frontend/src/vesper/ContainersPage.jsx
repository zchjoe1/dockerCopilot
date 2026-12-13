import React from 'react'
import { Ico } from './icons'
import { useContainers, useFleetHistory, fmtBytes, fmtDuration, STATUS_CLASS, STATUS_TEXT, statusOf } from './data'
import { Drawer } from './Drawer'
import { ConfirmDialog } from './Confirm'

// 指标区：墨绿折线（CPU 均值）+ 灰绿柱（内存合计）叠在一张卡，照设计稿画法。
function TrendChart({ points }) {
  const W = 900, H = 96
  const data = points.length ? points : [{ at: 0, cpu: 0, mem: 0 }]
  const maxCpu = Math.max(10, ...data.map((p) => p.cpu || 0)) * 1.15
  const maxMem = Math.max(1, ...data.map((p) => p.mem || 0))
  const px = (i) => (i / Math.max(1, data.length - 1)) * W
  const py = (v) => H - 6 - (v / maxCpu) * (H - 14)
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)},${py(p.cpu || 0).toFixed(1)}`).join(' ')
  const bw = W / Math.max(1, data.length) * 0.5
  const bars = data.map((p, i) => {
    const h = (p.mem / maxMem) * (H - 14)
    return <rect key={i} x={(px(i) - bw / 2).toFixed(1)} y={(H - 6 - h).toFixed(1)} width={bw.toFixed(1)} height={Math.max(0, h).toFixed(1)} fill="#dfe7dd" />
  })
  return <div className="chart">
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="CPU 均值折线与内存合计柱状图">
      {bars}
      <path d={line} fill="none" stroke="#2f7d5b" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>
}

export function ContainersPage({ onAction, onLogs }) {
  const { items, isLoading, error, refresh } = useContainers()
  const points = useFleetHistory(items)
  const [selected, setSelected] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [tab, setTab] = React.useState('all')
  const [q, setQ] = React.useState('')

  const running = items.filter((c) => c.status === 'running').length
  const attention = items.filter((c) => c.haveUpdate || c.status !== 'running').length
  const validCpu = items.map((c) => c.cpuPercent).filter((v) => typeof v === 'number')
  const avgCpu = validCpu.length ? validCpu.reduce((a, b) => a + b, 0) / validCpu.length : 0
  const totalMem = items.reduce((a, c) => a + (c.memUsed || 0), 0)
  const prev = points.length > 6 ? points[points.length - 7] : null
  const latest = points[points.length - 1]
  const delta = prev && latest ? latest.running - prev.running : null

  const shown = items.filter((c) => {
    if (tab === 'attention' && !(c.haveUpdate || c.status !== 'running')) return false
    if (q && !`${c.name} ${c.usingImage}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })

  const doAction = (key, c) => {
    if (key === 'stop' || key === 'restart') {
      setConfirm({
        title: `${key === 'stop' ? '停止' : '重启'}容器 ${c.name}？`,
        message: key === 'stop' ? '容器内进程会收到停止信号，服务将短暂中断。此操作需要二次确认。' : '容器将先停止再启动，服务短暂中断。此操作需要二次确认。',
        confirmText: key === 'stop' ? '确认停止' : '确认重启',
        danger: key === 'stop',
        run: () => onAction?.(key, c),
      })
    } else onAction?.(key, c)
  }

  return (
    <>
      <div className="top">
        <h1>容器概览</h1><span className="live"><i />Live</span><span className="sp" />
        <span className="chip"><Ico.calendar />最近 30 分钟</span>
        <button className="btn green" onClick={refresh}>刷新</button>
      </div>

      <div className="metrics">
        <div className="left">
          <div className="metric-k">运行中容器 <span className="q">?</span></div>
          <div className="big">{running} <span style={{ fontSize: 15, color: 'var(--muted)', fontWeight: 400 }}>/ {items.length}</span></div>
          <div className="delta">{delta === null ? '↑ 较 5 分钟前' : `${delta >= 0 ? '↑' : '↓'} ${Math.abs(delta)} · 较 5 分钟前`}</div>
          <div className="minis">
            <div className="mini"><div className="k">平均 CPU</div><div className="v">{avgCpu.toFixed(1)}%</div></div>
            <div className="mini"><div className="k">内存合计</div><div className="v">{fmtBytes(totalMem)}</div></div>
            <div className="mini"><div className="k">需关注</div><div className="v warn">{attention}</div></div>
          </div>
        </div>
        <div className="right">
          <div className="legend"><span><i />CPU 均值</span><span><i className="bar" />内存合计</span></div>
          <TrendChart points={points} />
          <div className="smooth-note" style={{ textAlign: 'right' }}>峰值 {Math.max(0, ...points.map((p) => p.cpu || 0)).toFixed(1)}%</div>
          <div className="axis"><span>30 分钟前</span><span>20 分钟前</span><span>10 分钟前</span><span>现在</span></div>
        </div>
      </div>

      <div className="tabs">
        <span className={`tab${tab === 'all' ? ' on' : ''}`} onClick={() => setTab('all')}>容器 <span className="cnt">{items.length}</span></span>
        <span className={`tab warn${tab === 'attention' ? ' on' : ''}`} onClick={() => setTab('attention')}>需关注 <span className="cnt">{attention}</span></span>
      </div>
      <div className="toolrow">
        <span className="chip"><Ico.filter />状态 ⌄</span>
        <span className="chip"><Ico.sort />资源 ⌄</span>
        <span className="sp" />
        <span className="search"><Ico.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索容器…" aria-label="搜索容器" style={{ border: 0, outline: 0, background: 'transparent', width: '100%', color: 'var(--ink)' }} /></span>
      </div>

      {isLoading ? <div className="card"><div className="cb" style={{ padding: 24, color: 'var(--muted)' }}>正在加载容器…</div></div> : null}
      {error ? <div className="card"><div className="cb" style={{ padding: 24, color: 'var(--red)' }}>加载失败：{error.message}<button className="btn" onClick={refresh}>重试</button></div></div> : null}

      <div className="tblwrap"><table className="tbl">
        <colgroup><col style={{ width: '16%' }} /><col style={{ width: '17%' }} /><col style={{ width: '10%' }} /><col style={{ width: '14%' }} /><col style={{ width: '7%' }} /><col style={{ width: '9%' }} /><col style={{ width: '9%' }} /><col style={{ width: '18%' }} /></colgroup>
        <thead><tr><th>容器</th><th>镜像</th><th>状态</th><th>用量 / 配额</th><th className="r">CPU</th><th className="r">内存</th><th>已运行</th><th>操作</th></tr></thead>
        <tbody>
          {shown.map((c) => {
            const st = statusOf(c)
            const pct = typeof c.memPercent === 'number' ? Math.min(100, c.memPercent) : 0
            return <tr key={c.id}>
              <td><div className="avatar-row"><span className="ava">{(c.name || '?').slice(0, 1).toUpperCase()}</span><span className="ell" role="button" onClick={() => setSelected(c)}>{c.name}</span></div></td>
              <td className="ell mono">{c.usingImage || c.createImage}</td>
              <td><span className={`st ${STATUS_CLASS[st]}`}>{STATUS_TEXT[st]}</span></td>
              <td><span className="usebar"><span className={`b${pct > 90 ? ' warn' : ''}`}><i style={{ width: `${pct}%` }} /></span><span className="pct">{typeof c.memPercent === 'number' ? `${c.memPercent}%` : '—'}</span></span></td>
              <td className="r num">{typeof c.cpuPercent === 'number' ? `${c.cpuPercent.toFixed(1)}%` : '—'}</td>
              <td className="r num">{fmtBytes(c.memUsed)}</td>
              <td className="num">{fmtDuration(c.runningTimeSec)}</td>
              <td><div className="rowacts-v3">
                {c.status === 'running'
                  ? <button className="mini-btn danger" onClick={() => doAction('stop', c)}>停止</button>
                  : <button className="mini-btn green" onClick={() => doAction('start', c)}>启动</button>}
                <button className="mini-btn" onClick={() => doAction('restart', c)}>重启</button>
                {st === 'update' ? (
                  <button className="mini-btn warn" onClick={() => doAction('update', c)}>更新</button>
                ) : null}
                <button className="mini-btn green" onClick={() => onLogs?.(c)}>日志</button>
                <button className="mini-btn" title="更多" onClick={() => setSelected(c)}>⋯</button>
              </div></td>
            </tr>
          })}
        </tbody>
      </table></div>
      <div className="tblfoot"><span>共 {shown.length} 个容器</span><span className="sp" /><span className="kbd">⌘ K</span></div>

      {selected ? <Drawer container={selected} onClose={() => setSelected(null)} onAction={doAction} onLogs={onLogs} /> : null}
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger}
        confirmText={confirm?.confirmText} onCancel={() => setConfirm(null)}
        onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
