export interface AnsiStyle {
  fg?: string
  bg?: string
  bold?: boolean
  dim?: boolean
  italic?: boolean
  underline?: boolean
  strikethrough?: boolean
}

export interface AnsiSegment {
  text: string
  style: AnsiStyle
}

// Tuned ANSI 16-color palette for dark terminal surfaces (#0b0f17)
const ANSI_STANDARD_COLORS: string[] = [
  '#4b5563', // 0 black (lifted slightly so it stays legible on dark bg)
  '#f87171', // 1 red
  '#4ade80', // 2 green
  '#facc15', // 3 yellow
  '#60a5fa', // 4 blue
  '#c084fc', // 5 magenta
  '#22d3ee', // 6 cyan
  '#e2e8f0', // 7 white
]

const ANSI_BRIGHT_COLORS: string[] = [
  '#94a3b8', // 8 bright black (gray)
  '#fca5a5', // 9 bright red
  '#86efac', // 10 bright green
  '#fde047', // 11 bright yellow
  '#93c5fd', // 12 bright blue
  '#d8b4fe', // 13 bright magenta
  '#67e8f9', // 14 bright cyan
  '#f8fafc', // 15 bright white
]

// Matches SGR CSI (\x1b[...m or \u009b...m), other CSI sequences, OSC sequences, and stray ESC codes
const ANSI_TOKEN_RE =
  // eslint-disable-next-line no-control-regex
  /(?:\x1b|\u009b)\[([0-9;:]*)m|(?:\x1b|\u009b)\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g

// eslint-disable-next-line no-control-regex
const ANSI_DETECT_RE = /(?:\x1b|\u009b)\[[0-9;:?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/

function xterm256ToHex(index: number): string | undefined {
  if (index < 0 || index > 255) return undefined
  if (index < 8) return ANSI_STANDARD_COLORS[index]
  if (index < 16) return ANSI_BRIGHT_COLORS[index - 8]
  if (index < 232) {
    const n = index - 16
    const r = Math.floor(n / 36)
    const g = Math.floor((n % 36) / 6)
    const b = n % 6
    const levels = [0, 95, 135, 175, 215, 255]
    return `rgb(${levels[r]}, ${levels[g]}, ${levels[b]})`
  }
  const gray = 8 + (index - 232) * 10
  return `rgb(${gray}, ${gray}, ${gray})`
}

function clampChannel(n: number): number {
  return Math.max(0, Math.min(255, Number.isFinite(n) ? n : 0))
}

export function hasAnsi(input: string): boolean {
  if (!input) return false
  return ANSI_DETECT_RE.test(input)
}

export function stripAnsi(input: string): string {
  if (!input) return ''
  if (!ANSI_DETECT_RE.test(input)) return input
  return input.replace(ANSI_TOKEN_RE, '')
}

interface InternalState extends AnsiStyle {
  inverse?: boolean
}

function resolveVisualStyle(state: InternalState): AnsiStyle {
  const out: AnsiStyle = {}
  if (state.inverse) {
    out.fg = state.bg ?? '#0b0f17'
    out.bg = state.fg ?? '#e2e8f0'
  } else {
    if (state.fg) out.fg = state.fg
    if (state.bg) out.bg = state.bg
  }
  if (state.bold) out.bold = true
  if (state.dim) out.dim = true
  if (state.italic) out.italic = true
  if (state.underline) out.underline = true
  if (state.strikethrough) out.strikethrough = true
  return out
}

function applySgrParams(state: InternalState, rawParams: string): void {
  const parts = rawParams === '' ? [0] : rawParams.split(/[;:]/).map((s) => (s === '' ? 0 : Number(s)))

  for (let i = 0; i < parts.length; i++) {
    const code = parts[i]
    if (!Number.isFinite(code)) continue

    if (code === 0) {
      state.fg = undefined
      state.bg = undefined
      state.bold = undefined
      state.dim = undefined
      state.italic = undefined
      state.underline = undefined
      state.strikethrough = undefined
      state.inverse = undefined
    } else if (code === 1) {
      state.bold = true
    } else if (code === 2) {
      state.dim = true
    } else if (code === 3) {
      state.italic = true
    } else if (code === 4) {
      state.underline = true
    } else if (code === 7) {
      state.inverse = true
    } else if (code === 9) {
      state.strikethrough = true
    } else if (code === 21 || code === 22) {
      state.bold = undefined
      state.dim = undefined
    } else if (code === 23) {
      state.italic = undefined
    } else if (code === 24) {
      state.underline = undefined
    } else if (code === 27) {
      state.inverse = undefined
    } else if (code === 29) {
      state.strikethrough = undefined
    } else if (code >= 30 && code <= 37) {
      state.fg = ANSI_STANDARD_COLORS[code - 30]
    } else if (code === 39) {
      state.fg = undefined
    } else if (code >= 40 && code <= 47) {
      state.bg = ANSI_STANDARD_COLORS[code - 40]
    } else if (code === 49) {
      state.bg = undefined
    } else if (code >= 90 && code <= 97) {
      state.fg = ANSI_BRIGHT_COLORS[code - 90]
    } else if (code >= 100 && code <= 107) {
      state.bg = ANSI_BRIGHT_COLORS[code - 100]
    } else if (code === 38 || code === 48) {
      const isFg = code === 38
      const mode = parts[i + 1]
      if (mode === 5 && i + 2 < parts.length) {
        const color = xterm256ToHex(parts[i + 2])
        if (color) {
          if (isFg) state.fg = color
          else state.bg = color
        }
        i += 2
      } else if (mode === 2 && i + 4 < parts.length) {
        const r = clampChannel(parts[i + 2])
        const g = clampChannel(parts[i + 3])
        const b = clampChannel(parts[i + 4])
        const color = `rgb(${r}, ${g}, ${b})`
        if (isFg) state.fg = color
        else state.bg = color
        i += 4
      }
    }
  }
}

export function parseAnsi(input: string): AnsiSegment[] {
  if (!input) return []
  if (!ANSI_DETECT_RE.test(input)) {
    return [{ text: input, style: {} }]
  }

  const segments: AnsiSegment[] = []
  const state: InternalState = {}
  let lastIndex = 0

  ANSI_TOKEN_RE.lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = ANSI_TOKEN_RE.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const text = input.slice(lastIndex, match.index)
      if (text) {
        segments.push({ text, style: resolveVisualStyle(state) })
      }
    }

    // match[1] is defined only for SGR sequences (\x1b[...m)
    if (match[1] !== undefined) {
      applySgrParams(state, match[1])
    }

    lastIndex = ANSI_TOKEN_RE.lastIndex
  }

  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex)
    if (tail) {
      segments.push({ text: tail, style: resolveVisualStyle(state) })
    }
  }

  return segments
}

export function hasAnyStyle(style: AnsiStyle): boolean {
  return Boolean(
    style.fg ||
      style.bg ||
      style.bold ||
      style.dim ||
      style.italic ||
      style.underline ||
      style.strikethrough,
  )
}
