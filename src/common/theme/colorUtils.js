// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
// Sonar Hub: only the two operations used by the active theme system.
function parse(color) {
  const values = color.slice(color.indexOf('(') + 1, color.lastIndexOf(')')).split(',').map(Number)
  if (values.length < 3 || values.length > 4 || values.some(value => !Number.isFinite(value))) throw new TypeError('Invalid RGB value')
  return values
}
const clamp = n => Math.max(0, Math.min(1, n))
exports.RGB_Linear_Shade = (amount, color) => {
  const v = parse(color)
  const scale = 1 - clamp(Math.abs(amount))
  const offset = clamp(amount) * 255
  const channels = v.slice(0, 3).map(n => Math.round(Math.trunc(n) * scale + offset))
  return v.length === 4 ? 'rgba(' + channels.join(',') + ',' + v[3] + ')' : 'rgb(' + channels.join(',') + ')'
}
exports.RGB_Alpha_Shade = (amount, color) => {
  const [r, g, b, a = 1] = parse(color)
  const alpha = amount < 0 ? a + clamp(-amount) * (1 - a) : a - a * clamp(amount)
  return 'rgba(' + [r, g, b].map(Math.trunc).join(', ') + ', ' + clamp(alpha).toFixed(2) + ')'
}
