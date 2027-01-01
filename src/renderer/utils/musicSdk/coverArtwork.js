// Use artwork already supplied by the source; no per-row lookup or guessed URLs.
const allowed = {
  kg: /(?:^|\.)(kugou\.com|kgimg\.com)$/i,
  kw: /(?:^|\.)(kuwo\.cn|koowo\.com)$/i,
}
export function artwork(source, image) {
  if (typeof image !== 'string' || image.length > 2048) return null
  const value = image.trim().replace(/\{size\}|%7bsize%7d/gi, '160')
  if (/[\s\\{}]/.test(value)) return null
  const m = /^(?:https?:)?\/\/([a-z0-9.-]+)(\/[^\s]+)$/i.exec(value)
  if (!m || !allowed[source]?.test(m[1])) return null
  return 'https://' + m[1] + m[2]
}
export const firstArtwork = (source, ...candidates) => {
  for (const candidate of candidates) {
    const url = artwork(source, candidate)
    if (url) return url
  }
  return null
}
