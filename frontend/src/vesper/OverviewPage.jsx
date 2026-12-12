import React from 'react'
import { useContainers, useFleetHistory, fmtBytes, fmtDuration } from './data'
import { Ico } from './icons'

// 概览页：Vesper「Billing overview」构图，指标区 + 趋势 + 最近容器简表。
export function OverviewPage({ onNav }) {
  const { items } = useContainers()
  const points = useFleetHistory(items)
  const running = items.filter((c) => c.status === 'running').length
  const attention = items.filter((c) => c.haveUpdate || c.status !== 'running').length
  const valid = items.map((c) => c.cpuPercent).filter((v) => typeof v === 'number')
  const avgCpu = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0
  const totalMem = items.reduce((a, c) => a + (c.memUsed || 0), 0)

  const W = 900, H = 96
  const maxCpu = Math.max(10, ...points.map((p) => p.cpu || 0)) * 1.15
  const maxMem = Math.max(1, ...points.map((p) => p.mem || 0))
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, points.length - 1) * W).toFixed(1)},${(H - 6 - (p.cpu / maxCpu) * (H - 14)).toFixed(1)}`).join(' ')
  const bw = W / Math.max(1, points.length) * 0.5
  const bars = points.map((p, i) => <rect key={i} x={((i / Math.max(1, points.length - 1) * W) - bw / 2).toFixed(1)} y={(H - 6 - (p.mem / maxMem) * (H - 14)).toFixed(1)} width={bw.toFixed(1)} height={Math.max(0, (p.mem / maxMem) * (H - 14)).toFixed(1)} fill="#dfe7dd" />)

  return (
    <>
      <div className="top"><h1>概览</h1><span className="live"><i />Live</span><span className="sp" />
        <span className="chip"><Ico.calendar />最近 30 分钟</span>
      </div>
      <div className="metrics">
        <div className="left">
          <div className="metric-k">运行中容器 <span className="q">?</span></div>
          <div className="big">{running} <span style={{ fontSize: 15, color: 'var(--muted)', fontWeight: 400 }}>/ {items.length}</span></div>
          <div className="delta">↑ {attention} · 需关注</div>
          <div className="minis">
            <div className="mini"><div className="k">平均 CPU</div><div className="v">{avgCpu.toFixed(1)}%</div></div>
            <div className="mini"><div className="k">内存合计</div><div className="v">{fmtBytes(totalMem)}</div></div>
            <div className="mini"><div className="k">需关注</div><div className="v warn">{attention}</div></div>
          </div>
        </div>
        <div className="right">
          <div className="legend"><span><i />CPU 均值</span><span><i className="bar" />内存合计</span></div>
          <div className="chart"><svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">{bars}<path d={line} fill="none" stroke="#2f7d5b" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></div>
          <div className="smooth-note" style={{ textAlign: 'right' }}>峰值 {Math.max(0, ...points.map((p) => p.cpu || 0)).toFixed(1)}%</div>
          <div className="axis"><span>30 分钟前</span><span>20 分钟前</span><span>10 分钟前</span><span>现在</span></div>
        </div>
      </div>
      <div className="card"><div className="ch"><span className="t">最近容器</span><span className="d">按内存占用排序</span><span className="acts"><button className="btn ghost" onClick={() => onNav('containers')}>查看全部 →</button></span></div>
        <div className="cb"><div className="tblwrap"><table className="tbl">
          <colgroup><col style={{ width: '30%' }} /><col style={{ width: '30%' }} /><col style={{ width: '12%' }} /><col style={{ width: '12%' }} /><col style={{ width: '16%' }} /></colgroup>
          <thead><tr><th>容器</th><th>镜像</th><th className="r">CPU</th><th className="r">内存</th><th>已运行</th></tr></thead>
          <tbody>{[...items].sort((a, b) => (b.memUsed || 0) - (a.memUsed || 0)).slice(0, 6).map((c) => <tr key={c.id}>
            <td><div className="avatar-row"><span className="ava">{(c.name || '?').slice(0, 1).toUpperCase()}</span><span className="ell">{c.name}</span></div></td>
            <td className="ell mono">{c.usingImage}</td>
            <td className="r num">{typeof c.cpuPercent === 'number' ? `${c.cpuPercent.toFixed(1)}%` : '—'}</td>
            <td className="r num">{fmtBytes(c.memUsed)}</td>
            <td className="num">{fmtDuration(c.runningTimeSec)}</td>
          </tr>)}</tbody>
        </table></div></div>
      </div>
    </>
  )
}
