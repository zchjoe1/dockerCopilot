import React from 'react'
import { useContainers, useFleetHistory, fmtBytes, fmtUptime, STATUS_CLASS, STATUS_TEXT, statusOf } from '../vesper/data'
import { Ico } from './Icons'
import { KpiStrip } from './Shell'
import { TrendChart } from './TrendChart'
import { CopyChip } from './Common'
import { ConfirmDialog } from './Confirm'
import { Drawer } from './Drawer'

const PHASES = '准备中 → 拉取镜像 → 切换容器 → 完成'

// 行内进度区（1440 表格第4列）：蓝条 + 步骤 + 百分比 + 四阶段；完成转绿、失败转红。
function InlineProgress({ p }) {
  const pct = typeof p.percentage === 'number' ? p.percentage : p.done ? 100 : 18
  const tone = p.failed ? 'var(--status-due-fg)' : p.done ? 'var(--status-paid-fg)' : 'var(--accent)'
  const step = p.done ? '更新完成' : p.failed ? `更新失败${p.detailMsg ? ` · ${p.detailMsg}` : ''}` : (p.detailMsg || '处理中…')
  return (
    <div className="progress-cell">
      <div className="top">
        {p.done ? <span style={{ color: tone, fontWeight: 700 }}>✓</span> : p.failed ? <span style={{ color: tone, fontWeight: 700 }}>!</span> : <span className="spin" />}
        <span style={{ color: tone }}>{step}</span>
        <span className="pct">{pct}%</span>
      </div>
      <div className="track"><i style={{ width: `${pct}%`, background: tone }} /></div>
      <div className="sub">{PHASES}</div>
    </div>
  )
}

// 390 就地进度卡（横滚区外，占满宽）；完成整卡转绿、失败转红。
function MobileProgressCard({ p }) {
  const pct = typeof p.percentage === 'number' ? p.percentage : p.done ? 100 : 18
  const cls = `m-progress${p.done ? ' done' : ''}${p.failed ? ' failed' : ''}`
  const step = p.done ? '更新完成' : p.failed ? `更新失败${p.detailMsg ? ` · ${p.detailMsg}` : ''}` : (p.detailMsg || '处理中…')
  return (
    <div className={cls}>
      <div className="top">
        {p.done ? <span style={{ color: 'var(--status-paid-fg)', fontWeight: 700, width: 15, height: 15 }}>✓</span> : p.failed ? <span style={{ color: 'var(--status-due-fg)', fontWeight: 700, width: 15, height: 15 }}>!</span> : <span className="spin" />}
        <b>{p.done ? '更新完成' : p.failed ? '更新失败' : '正在更新'} · {p.name}</b>
        <span className="pct">{pct}%</span>
      </div>
      <div className="track"><i style={{ width: `${pct}%` }} /></div>
      <div className="step">{step}</div>
      <div className="phases">{PHASES}</div>
    </div>
  )
}

// LedgerPulse 方向02 容器页：四 KPI + 趋势/健康度 + 密集表格 + 行内操作（更新按钮保留）。
export function ContainersPage({ onAction, onLogs, updateMap = {} }) {
  const { items, isLoading, error, refresh } = useContainers()
  const points = useFleetHistory(items)
  const [selected, setSelected] = React.useState(null)
  const [confirm, setConfirm] = React.useState(null)
  const [tab, setTab] = React.useState('all')
  const [q, setQ] = React.useState('')

  const running = items.filter((c) => c.status === 'running').length
  const stopped = items.length - running
  // KPI 联动：更新中/完成中的容器从「待更新」里扣除（真数据口径，不硬编码）。
  const inProgressIds = Object.keys(updateMap).filter((id) => !updateMap[id].done)
  const updates = Math.max(0, items.filter((c) => c.haveUpdate).length - inProgressIds.length)
  const updatingCount = Object.keys(updateMap).length
  const validCpu = items.map((c) => c.cpuPercent).filter((v) => typeof v === 'number')
  const avgCpu = validCpu.length ? validCpu.reduce((a, b) => a + b, 0) / validCpu.length : 0
  const totalMem = items.reduce((a, c) => a + (c.memUsed || 0), 0)
  const peakCpu = Math.max(0, ...points.map((p) => p.cpu || 0))

  const shown = items.filter((c) => {
    if (tab === 'running' && c.status !== 'running') return false
    if (tab === 'update' && !c.haveUpdate) return false
    if (tab === 'stopped' && c.status === 'running') return false
    if (q && !`${c.name} ${c.usingImage} ${c.id}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  })

  const doAction = (key, c) => {
    if (key === 'stop' || key === 'restart') {
      setConfirm({
        title: `${key === 'stop' ? '停止' : '重启'}容器 ${c.name}？`,
        message: key === 'stop' ? '容器内进程会收到停止信号，服务将短暂中断。此操作需要二次确认。' : '容器将先停止再启动，服务短暂中断。此操作需要二次确认。',
        confirmText: key === 'stop' ? '确认停止' : '确认重启', danger: key === 'stop',
        run: () => onAction?.(key, c),
      })
    } else onAction?.(key, c) // update/log 等复用 VesperApp 的 doAction（含二次确认）
  }

  const kpis = [
    { label: '运行中容器', value: String(running), delta: `共 ${items.length} 个`, sub: `${stopped} 已停止` },
    { label: '平均 CPU 占用', value: `${avgCpu.toFixed(1)}%`, delta: '有效值平均', sub: '每 10 秒采样' },
    { label: '内存合计', value: fmtBytes(totalMem), sub: `${items.length} 个容器求和` },
    { label: '待更新', value: String(updates), delta: updatingCount > 0 ? `${updatingCount} 更新中` : `${updates} 个容器`, warn: updates > 0 || updatingCount > 0, sub: updatingCount > 0 ? '正在拉取新镜像' : '检测到新镜像摘要' },
  ]

  return (
    <>
      <div className="topbar-right" style={{ paddingBottom: 0, border: 0 }} />
      <KpiStrip items={kpis} />
      {/* 390 就地进度卡：横滚区外、KPI 与表格之间；1440 由 CSS display:none 隐藏 */}
      {Object.entries(updateMap).map(([id, p]) => <MobileProgressCard key={id} p={p} />)}
      <section className="analytics-band">
        <div className="surface-panel">
          <div className="panel-head"><span className="panel-title">资源趋势 · 最近 30 分钟</span><span className="panel-meta tabular">峰值 CPU {peakCpu.toFixed(1)}% · 内存 {fmtBytes(totalMem)}</span></div>
          <TrendChart points={points} height={170} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}><span>30 分钟前</span><span>20 分钟前</span><span>10 分钟前</span><span>现在</span></div>
          <div style={{ display: 'flex', gap: 18, marginTop: 14, fontSize: 12, color: 'var(--text-secondary)' }}>
            <span><i style={{ display: 'inline-block', width: 12, height: 2, background: 'var(--accent)', verticalAlign: 'middle', marginRight: 6 }} />CPU 均值</span>
            <span><i style={{ display: 'inline-block', width: 9, height: 9, background: 'var(--status-paid-fg)', opacity: .55, verticalAlign: 'middle', marginRight: 6, borderRadius: 2 }} />内存合计</span>
          </div>
        </div>
        <div className="dc-side">
          <div className="surface-panel">
            <div className="panel-head"><span className="panel-title">容器健康度</span><span className="panel-meta tabular">{items.length} 个</span></div>
            {/* 修5：运行中/已停止才互斥；待更新是运行中的子集，用文字层级表达，不当作第三段相加 */}
            <div className="health-stack">
              <i className="settled" style={{ width: `${items.length ? running / items.length * 100 : 0}%` }} />
              <i className="pending" style={{ width: `${items.length ? stopped / items.length * 100 : 0}%` }} />
            </div>
            <div className="health-rows">
              <div className="health-row"><span className="swatch" style={{ background: 'var(--text-primary)' }} /><span className="health-name">运行中 · 其中待更新 {updates}</span><span className="health-nums tabular"><span className="health-amount">{running}</span></span></div>
              <div className="health-row"><span className="swatch" style={{ background: 'var(--status-refund-fg)', opacity: .55 }} /><span className="health-name">已停止</span><span className="health-nums tabular"><span className="health-amount">{stopped}</span></span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="table-section">
        <div className="table-toolbar">
          <div className="search-wrap"><Ico.search /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜索容器、镜像或 ID…" aria-label="搜索容器" style={{ border: 0, outline: 0, background: 'transparent', width: '100%', color: 'var(--text-primary)' }} /></div>
          <div className="filter-pills">
            {[['all', '全部'], ['running', '运行中'], ['update', '待更新'], ['stopped', '已停止']].map(([id, label]) => (
              <button key={id} className={`filter-pill${tab === id ? ' is-active' : ''}`} onClick={() => setTab(id)}>{label}</button>
            ))}
          </div>
          <span className="table-count tabular">显示 {shown.length} / {items.length}</span>
        </div>
        {isLoading ? <div className="surface-panel" style={{ color: 'var(--text-muted)' }}>正在加载容器…</div> : null}
        {error ? <div className="surface-panel" style={{ color: 'var(--status-due-fg)' }}>加载失败：{error.message} <button className="row-btn" onClick={refresh}>重试</button></div> : null}
        <div className="tablewrap"><table className="data-table" id="lp-dt">
          <colgroup><col style={{ width: '22%' }} /><col style={{ width: '21%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /><col style={{ width: '10%' }} /><col style={{ width: '19%' }} /></colgroup>
          <thead><tr><th>容器</th><th>镜像</th><th>状态</th><th>CPU / 内存</th><th>已运行</th><th style={{ textAlign: 'right' }}>操作</th></tr></thead>
          <tbody>{shown.map((c) => {
            const st = statusOf(c)
            const cpu = typeof c.cpuPercent === 'number' ? `${c.cpuPercent.toFixed(1)}%` : '—'
            const mem = fmtBytes(c.memUsed)
            // 整行可点弹抽屉（模板手感）；行内操作按钮各自 stopPropagation，避免点按钮同时弹抽屉。
            // 容器名与「···」入口保留（同样弹抽屉），但容器名不再单独绑 onClick——整行已覆盖。
            const stop = (e, fn) => { e.stopPropagation(); fn() }
            const upd = updateMap[c.id]
            const upPct = upd ? (typeof upd.percentage === 'number' ? upd.percentage : upd.done ? 100 : 18) : 0
            const statusLabel = upd ? (upd.done ? '已更新' : upd.failed ? '更新失败' : '更新中') : STATUS_TEXT[st].replace(/^[✓⊗]\s*/, '')
            const statusTone = upd ? (upd.done ? 'sp-ok' : upd.failed ? 'sp-due' : 'sp-due') : (STATUS_CLASS[st] === 'g' ? 'sp-ok' : STATUS_CLASS[st] === 'r' ? 'sp-due' : 'sp-trial')
            return <tr key={c.id} className={`row-clickable${upd ? ' row-updating' : ''}`} onClick={() => setSelected(c)}>
              <td><div className="ident"><span className="ava">{(c.name || '?').slice(0, 1).toUpperCase()}</span><div style={{ minWidth: 0 }}><div className="nm">{c.name}</div><div className="sub mono">{(c.id || '').slice(0, 8)}</div></div><button className="row-act-entry" title="打开容器详情" onClick={(e) => stop(e, () => setSelected(c))}>操作 ›</button></div></td>
              <td className="ell mono">{c.usingImage || c.createImage}</td>
              <td><span className={`status-pill ${statusTone}`}><i className="d" />{statusLabel}</span></td>
              <td>{upd ? (
                <>
                  <InlineProgress p={upd} />
                  <span className={`m-tag${upd.done ? ' done' : ''}`}>{upd.done ? '已更新' : '更新中'} {upPct}%</span>
                </>
              ) : (
                <div className="duo"><div className="r"><b>{cpu}</b><span className="bar"><i style={{ width: `${Math.min(100, c.cpuPercent || 0)}%` }} /></span></div><div className="r"><b>{mem}</b><span className="bar mem"><i style={{ width: `${Math.min(100, c.memPercent || 0)}%` }} /></span></div></div>
              )}</td>
              <td className="tabular">{fmtUptime(c.runningTime, c.startedAt)}</td>
              <td style={{ textAlign: 'right' }}><div className="row-actions">
                {upd ? (
                  <button className="row-btn" disabled style={{ opacity: .5 }}>更新中</button>
                ) : (
                  <>
                    {c.status === 'running'
                      ? <button className="row-btn danger" onClick={(e) => stop(e, () => doAction('stop', c))}>停止</button>
                      : <button className="row-btn" onClick={(e) => stop(e, () => doAction('start', c))}>启动</button>}
                    <button className="row-btn" onClick={(e) => stop(e, () => doAction('restart', c))}>重启</button>
                    {st === 'update' ? <button className="row-btn primary" onClick={(e) => stop(e, () => doAction('update', c))}>更新</button> : null}
                  </>
                )}
                <button className="row-btn" onClick={(e) => stop(e, () => onLogs?.(c))}>日志</button>
                <button className="row-btn" title="详情" onClick={(e) => stop(e, () => setSelected(c))}>···</button>
              </div></td>
            </tr>
          })}</tbody>
        </table></div>
      </section>

      {selected ? <Drawer container={selected} onClose={() => setSelected(null)} onAction={doAction} onLogs={onLogs} /> : null}
      <ConfirmDialog title={confirm?.title} message={confirm?.message} danger={confirm?.danger} confirmText={confirm?.confirmText}
        onCancel={() => setConfirm(null)} onConfirm={() => { confirm?.run?.(); setConfirm(null) }} />
    </>
  )
}
