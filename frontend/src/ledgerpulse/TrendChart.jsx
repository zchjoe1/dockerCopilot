import React from 'react'

// 资源趋势：灰柱（内存合计）+ 蓝折线（CPU 均值），照 v2-02 稿画法。
// overview 与 containers 共用同一个组件 —— 都用完整历史序列，画满到当前时间（修掉稿里概览缺后段的瑕疵）。
export function TrendChart({ points, height = 170 }) {
  const W = 900, H = height
  const data = points.length > 1 ? points : points.length === 1 ? [points[0], points[0]] : []
  if (!data.length) {
    return <div className="bar-chart" style={{ alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 12 }}>正在累积采样…</div>
  }
  const peakMem = Math.max(1, ...data.map((p) => p.mem || 0))
  const peakCpu = Math.max(1, ...data.map((p) => p.cpu || 0)) * 1.15
  const n = data.length
  const bw = (W / n) * 0.5
  const bars = data.map((p, i) => {
    const x = i * (W / n) + (W / n - bw) / 2
    const h = (p.mem / peakMem) * (H - 26)
    const hot = i === n - 1
    return <rect key={i} x={x.toFixed(1)} y={(H - h).toFixed(1)} width={bw.toFixed(1)} height={Math.max(0, h).toFixed(1)} rx="3"
      fill={hot ? 'var(--accent)' : 'var(--bg-surface-strong)'} />
  })
  // 折线用完整序列（每点都画），末端到 W —— 不再只画 24 点导致后段空白。
  let d = ''
  data.forEach((p, i) => {
    const x = n === 1 ? W : (i / (n - 1)) * W
    const y = H - 30 - (p.cpu / peakCpu) * (H - 46)
    d += `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)} `
  })
  return (
    <div className="bar-chart" style={{ height }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="CPU 均值折线与内存合计柱状图">
        {bars}
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  )
}
