import type { CSSProperties, ReactNode } from 'react'
import { hasAnyStyle, parseAnsi, type AnsiSegment } from '@/utils/ansi'

function highlightMatches(text: string, keyword: string): ReactNode {
  const q = keyword.trim()
  if (!q) return text

  const lowerText = text.toLowerCase()
  const lowerQ = q.toLowerCase()
  const nodes: ReactNode[] = []
  let cursor = 0
  let matchIndex = lowerText.indexOf(lowerQ, cursor)
  let partKey = 0

  while (matchIndex !== -1) {
    if (matchIndex > cursor) {
      nodes.push(text.slice(cursor, matchIndex))
    }
    nodes.push(
      <mark
        key={partKey++}
        className="rounded-[3px] bg-amber-400/35 px-0.5 text-amber-100 ring-1 ring-amber-400/40"
      >
        {text.slice(matchIndex, matchIndex + q.length)}
      </mark>,
    )
    cursor = matchIndex + q.length
    matchIndex = lowerText.indexOf(lowerQ, cursor)
  }

  if (cursor < text.length) {
    nodes.push(text.slice(cursor))
  }

  return nodes.length > 0 ? nodes : text
}

function toInlineStyle(seg: AnsiSegment): CSSProperties {
  const s: CSSProperties = {}
  if (seg.style.fg) s.color = seg.style.fg
  if (seg.style.bg) {
    s.backgroundColor = seg.style.bg
    s.borderRadius = '2px'
    s.paddingInline = '2px'
  }
  if (seg.style.bold) s.fontWeight = 600
  if (seg.style.dim) s.opacity = 0.65
  if (seg.style.italic) s.fontStyle = 'italic'

  if (seg.style.underline && seg.style.strikethrough) {
    s.textDecoration = 'underline line-through'
  } else if (seg.style.underline) {
    s.textDecoration = 'underline'
  } else if (seg.style.strikethrough) {
    s.textDecoration = 'line-through'
  }
  return s
}

interface AnsiLineProps {
  text: string
  plainText?: string
  keyword?: string
  ansiEnabled?: boolean
}

export function AnsiLine({
  text,
  plainText,
  keyword = '',
  ansiEnabled = true,
}: AnsiLineProps) {
  if (!ansiEnabled) {
    return <>{highlightMatches(plainText ?? text, keyword)}</>
  }

  const segments = parseAnsi(text)
  if (segments.length === 0) return null
  if (segments.length === 1 && !hasAnyStyle(segments[0].style)) {
    return <>{highlightMatches(segments[0].text, keyword)}</>
  }

  return (
    <>
      {segments.map((seg, idx) => {
        const content = highlightMatches(seg.text, keyword)
        if (!hasAnyStyle(seg.style)) {
          return <span key={idx}>{content}</span>
        }
        return (
          <span key={idx} style={toInlineStyle(seg)}>
            {content}
          </span>
        )
      })}
    </>
  )
}
