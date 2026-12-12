// The playback toolbar and Settings must expose the same choices.
// Unknown or missing preferences render as classic without rewriting the user's file.
const layouts = ['classic', 'vinyl', 'immersive'] as const

export function resolvePlayerLayout(value: unknown): typeof layouts[number] {
  return layouts.find(id => id === value) ?? 'classic'
}

export function playerLayoutOptions(t: (key: string) => string) {
  return layouts.map(value => ({ value, label: t('setting__play_detail_layout_' + value) }))
}
