// LedgerPulse 稿里的 SVG 图标，一比一照抄。
import React from 'react'
const S = ({ children, w = 1.8, size = 15, ...rest }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} width={size} height={size} {...rest}>{children}</svg>
)
export const Ico = {
  mark: (p) => <S w={2} {...p}><path d="M4 17l5-6 4 3 7-8" /></S>,
  refresh: (p) => <S w={2} {...p}><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5" /></S>,
  search: (p) => <S w={2} {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></S>,
  overview: (p) => <S {...p}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></S>,
  containers: (p) => <S {...p}><rect x="3" y="4" width="18" height="7" rx="1" /><rect x="3" y="13" width="18" height="7" rx="1" /></S>,
  images: (p) => <S {...p}><path d="M12 3 21 8v8l-9 5-9-5V8z" /></S>,
  logs: (p) => <S {...p}><path d="M4 6h16M4 12h16M4 18h10" /></S>,
  compose: (p) => <S {...p}><path d="M8 3H5v18h3M16 3h3v18h-3" /></S>,
  settings: (p) => <S {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></S>,
  backup: (p) => <S {...p}><path d="M4 7h16v13H4z" /><path d="M4 7l2-3h12l2 3M9 12h6M9 16h4" /></S>,
  copy: (p) => <S {...p}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h8" /></S>,
  command: (p) => <S {...p}><path d="M18 6 6 18M6 6l12 12" /></S>,
}
