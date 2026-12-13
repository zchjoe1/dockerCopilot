import React from 'react'

// 资源趋势：灰柱（内存合计）+ 蓝折线（CPU 均值），照 v2-02 稿画法。
// overview 与 containers 共用同一组件，都用完整历史序列，画满到当前时间。
// 修4（贴底细线）：折线按 CPU 实际值域自适应（min..max），不再从 0 起把小波动压成贴底细线；
// 灰柱按内存实际值域自适应；上方标注 CPU 峰值，读数一眼可见。
export function TrendChart({ points, height = 170 }) {
  const W = 900, H = height
  const data = points.length > 1 ? points : points.length === 1 ? [points[0], points[0]] : []
  if (!data.length) {
    return <div className="bar-chart" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 12 }}>正在累积采样…</div>
  }
  const cpus = data.map((p) => p.cpu || 0)
  const mems = data.map((p) => p.mem || 0)
  const cpuMax = Math.max(...cpus)
  const cpuMin = Math.min(...cpus)
  const memMax = Math.max(...mems)
  const memMin = Math.min(...mems)
  const top = 18, bottom = H - 24
  const span = Math.max(top + 1, bottom - top)
  // 折线值域留 10% 余量；全平时给个最小跨度，避免除零画成直线贴底。
  const cpuLo = Math.max(0, cpuMin - Math.max(0.5, (cpuMax - cpuMin) * 0.15))
  const cpuHi = cpuMax + Math.max(0.5, (cpuMax - cpuMin) * 0.15)
  const cpuRange = Math.max(0.5, cpuHi - cpuLo)
  const memRange = Math.max(1, memMax - memMin)
  const n = data.length
  const bw = (W / n) * 0.5

  const bars = data.map((p, i) => {
    const x = i * (W / n) + (W / n - bw) / 2
    // 柱高按内存值域自适应：最低点也留一点可见高度。
    const h = 6 + ((p.mem - memMin) / memRange) * (span - 6)
    const hot = i === n - 1
    return <rect key={i} x={x.toFixed(1)} y={(bottom - h).toFixed(1)} width={bw.toFixed(1)} height={h.toFixed(1)} rx="3"
      fill={hot ? 'var(--accent)' : 'var(--bg-surface-strong)'} />
  })
  let d = ''
  data.forEach((p, i) => {
    const x = n === 1 ? W : (i / (n - 1)) * W
    const y = bottom - ((p.cpu - cpuLo) / cpuRange) * span
    d += `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `
  })
  const peak = cpuMax.toFixed(1)
  return (
    <div className="bar-chart" style={{ height, position: 'relative' }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="CPU 均值折线与内存合计柱状图">
        {bars}
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span style={{ position: 'absolute', top: 0, right: 2, fontSize: 11, color: 'var(--accent)', fontWeight: 600 }}>峰值 {peak}%</span>
    </div>
  )
}
