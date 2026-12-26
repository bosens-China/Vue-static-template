/** Avatars at or below this pixel size are "compact": they show a single glyph so text never wraps or clips. */
export const AVATAR_COMPACT_MAX_SIZE = 26

export function getAvatarMaxChars(size: number): number {
  return size <= AVATAR_COMPACT_MAX_SIZE ? 1 : 2
}

export function getAvatarFontSize(size: number): number {
  if (size <= AVATAR_COMPACT_MAX_SIZE) {
    return Math.max(10, Math.round(size * 0.5))
  }
  return Math.max(11, Math.round(size * 0.36))
}

export function getAvatarInitials(name: string, maxChars = 2): string {
  const limit = Math.max(1, Math.floor(maxChars) || 1)
  const trimmed = name.trim()
  if (!trimmed) {
    return ''
  }
  const hasCjk = /\p{Script=Han}/u.test(trimmed)
  if (hasCjk) {
    const chars = Array.from(trimmed.replace(/\s+/g, ''))
    return chars.length <= limit ? chars.join('') : chars.slice(-limit).join('')
  }
  const words = trimmed.split(/[\s._-]+/).filter(Boolean)
  if (words.length >= 2 && limit >= 2) {
    const first = Array.from(words[0])[0] ?? ''
    const second = Array.from(words[1])[0] ?? ''
    return `${first}${second}`.toUpperCase()
  }
  return Array.from(words[0] ?? trimmed)
    .slice(0, limit)
    .join('')
    .toUpperCase()
}

export function formatBadgeCount(count: number | undefined, max = 99, showZero = false): string {
  if (count === undefined || !Number.isFinite(count)) {
    return ''
  }
  const n = Math.floor(count)
  if (n <= 0) {
    return showZero ? '0' : ''
  }
  if (n > max) {
    return `${max}+`
  }
  return String(n)
}
