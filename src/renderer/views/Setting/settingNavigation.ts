// Sonar Hub contributors, 2026-12-13. See NOTICE.
interface SettingAnchor {
  id: string
  top: number
}

/** The most recently crossed row wins. A clicked card wins ties in a row or at a clamped scroll edge. */
export const currentSetting = (anchors: SettingAnchor[], scrollTop: number, maxScroll: number, preferred = '') => {
  let current = anchors[0]?.id ?? ''
  let best = -Infinity
  for (const { id, top } of anchors) {
    // Fractional CSS pixels are common with Windows display scaling.
    const target = Math.max(0, Math.min(top, maxScroll))
    // Use the same two-pixel tolerance for a clicked anchor and the clamped bottom row.
    if (id === preferred && Math.abs(target - scrollTop) <= 2) return id
    if (target > scrollTop + 2) continue
    if (target > best + 1 || (id === preferred && Math.abs(target - best) <= 1)) {
      current = id
      best = target
    }
  }
  return current
}
