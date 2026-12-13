import React from 'react'
import { useContainers, useFleetHistory, fmtBytes } from '../vesper/data'
import { Ico } from './Icons'
import { KpiStrip } from './Shell'
import { TrendChart } from './TrendChart'

// 概览：KPI + 趋势 + 健康度 + 最近事件 + 三入口卡；不做明细表（与容器页分工）。
export function OverviewPage({ onNav }) {
  const { items } = useContainers()
  const points = useFleetHistory(items)
  const running = items.filter((c) => c.status === 'running').length
  const updates = items.filter((c) => c.haveUpdate).length
  const valid = items.map((c) => c.cpuPercent).filter((v) => typeof v === 'number')
  const avgCpu = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : 0
  const totalMem = items.reduce((a, c) => a + (c.memUsed || 0), 0)
  const peakCpu = Math.max(0, ...points.map((p) => p.cpu || 0))
  const kpis = [
    { label: '运行中容器', value: String(running), delta: `共 ${items.length} 个`, sub: `${items.length - running} 已停止` },
    { label: '平均 CPU 占用', value: `${avgCpu.toFixed(1)}%`, sub: '有效值平均 · 每 10 秒采样' },
    { label: '内存合计', value: fmtBytes(totalMem), sub: `${items.length} 个容器求和` },
    { label: '待更新', value: String(updates), delta: `${updates} 个容器`, warn: true, sub: '检测到新镜像摘要' },
  ]
  const quick = [
    ['containers', '容器', Ico.containers, `${items.length} 个容器的启停、重启、更新与日志，逐行操作与详情。`],
    ['logs', '日志', Ico.logs, '实时 docker logs 流，按容器筛选、搜索、下载，不用开 SSH。'],
    ['images', '镜像', Ico.images, '本地镜像的摘要、占用与使用中状态，支持 Tag 与清理。'],
  ]
  return (
    <>
      <KpiStrip items={kpis} />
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
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="surface-panel">
            <div className="panel-head"><span className="panel-title">容器健康度</span><span className="panel-meta tabular">{items.length} 个</span></div>
            <div className="health-stack">
              <i className="settled" style={{ width: `${items.length ? running / items.length * 100 : 0}%` }} />
              <i className="pending" style={{ width: `${items.length ? (items.length - running) / items.length * 100 : 0}%` }} />
            </div>
            <div className="health-rows">
              <div className="health-row"><span className="swatch" style={{ background: 'var(--text-primary)' }} /><span className="health-name">运行中 · 其中待更新 {updates}</span><span className="health-nums tabular"><span className="health-amount">{running}</span></span></div>
              <div className="health-row"><span className="swatch" style={{ background: 'var(--status-refund-fg)', opacity: .55 }} /><span className="health-name">已停止</span><span className="health-nums tabular"><span className="health-amount">{items.length - running}</span></span></div>
            </div>
          </div>
          <div className="surface-panel">
            <div className="panel-head"><span className="panel-title">最近事件</span></div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}><span className="status-pill sp-due"><i className="d" />更新</span><span>{updates} 个容器有新摘要</span></div>
              <div style={{ display: 'flex', gap: 9, alignItems: 'center' }}><span className="status-pill sp-ok"><i className="d" />完成</span><span>全量采集成功</span></div>
            </div>
          </div>
        </div>
      </section>
      <div className="quick">
        {quick.map(([id, label, Icon, desc]) => (
          <div className="qcard" key={id} onClick={() => onNav(id)} role="button">
            <div className="h"><span className="ic"><Icon /></span><b>{label}</b></div>
            <div className="d">{desc}</div><div className="go">查看{label} →</div>
          </div>
        ))}
      </div>
    </>
  )
}
