// Vesper 稿里的 SVG 图标，一比一照抄，避免引入 lucide 造成视觉偏差。
import React from 'react'

const S = ({ children, w = 1.8, size, ...rest }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w}
    width={size} height={size} {...rest}>{children}</svg>
)

export const Ico = {
  grid: (p) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></S>,
 Overview: (p) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></S>,
  containers: (p) => <S {...p}><rect x="3" y="4" width="18" height="7" rx="1"/><rect x="3" y="13" width="18" height="7" rx="1"/></S>,
  logs: (p) => <S {...p}><path d="M4 6h16M4 12h16M4 18h10"/></S>,
  image: (p) => <S {...p}><path d="M12 3 21 8v8l-9 5-9-5V8z"/></S>,
  backup: (p) => <S {...p}><path d="M4 7h16v13H4z"/></S>,
  compose: (p) => <S {...p}><path d="M8 3H5v18h3M16 3h3v18h-3"/></S>,
  settings: (p) => <S {...p}><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></S>,
  search: (p) => <S {...p}><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></S>,
  filter: (p) => <S {...p}><path d="M4 6h16M7 12h10M10 18h4"/></S>,
  sort: (p) => <S {...p}><path d="M4 18V8M10 18V4M16 18v-6"/></S>,
  calendar: (p) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/></S>,
  copy: (p) => <S {...p}><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></S>,
  warn: (p) => <S {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16v.5"/></S>,
  down: (p) => <S {...p}><path d="M12 3v12M12 15l4-4M12 15l-4-4M4 19h16"/></S>,
  check: (p) => <S {...p}><path d="m5 12 4 4L19 6"/></S>,
  x: (p) => <S {...p}><path d="M6 6l12 12M18 6 6 18"/></S>,
  more: (p) => <S {...p}><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></S>,
  arrow: (p) => <S {...p}><path d="m9 6 6 6-6 6"/></S>,
  command: (p) => <S {...p}><path d="M18 6 6 18M6 6l12 12"/></S>,
}

export function Brand({ small = false }) {
  return <><span className="mk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4 12 20 20 4M8 4l4 8 4-8"/></svg></span><span className="nm">{small ? '' : 'docker copilot'}</span></>
}
