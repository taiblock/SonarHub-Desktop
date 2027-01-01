// The unsuffixed keys retain the previous Windows choice and exact original artwork.
const SHAPES = {
  '01': { id: '01', label: '回槽', en: 'Groove' },
  '02': { id: '02', label: '偏心单曲', en: 'Off-centre single' },
  '05': { id: '05', label: '双盘混音', en: 'Twin Records' },
  '11': { id: '11', label: '断拍', en: 'Broken beat' },
  '15': { id: '15', label: '声瓣', en: 'Sound petals' },
} as const

export const APPLICATION_ICONS = Object.freeze(Object.values(SHAPES).sort((a, b) => Number(a.id) - Number(b.id)))
export const APPLICATION_ICON_COLORS = Object.freeze([
  { id: 'original', label: '原版', en: 'Original' },
  { id: 'A', label: '暖瓷松绿', en: 'Porcelain Pine' },
  { id: 'B', label: '蓝调唱片店', en: 'Record Shop Blue' },
  { id: 'C', label: '银盐黑白', en: 'Silver Gelatin' },
  { id: 'E', label: '极地电台', en: 'Polar Radio' },
] as const)

export type ApplicationIconShapeId = keyof typeof SHAPES
export type ApplicationIconColorId = typeof APPLICATION_ICON_COLORS[number]['id']
export type ApplicationIconId = ApplicationIconShapeId | `${ApplicationIconShapeId}-${Exclude<ApplicationIconColorId, 'original'>}`
export type ApplicationIconVariant = 'window' | 'tray' | 'ink' | 'paper'
export const DEFAULT_APPLICATION_ICON = '05' as const

const colorIds = new Set<string>(APPLICATION_ICON_COLORS.map(color => color.id))
const iconIds = new Set<string>(APPLICATION_ICONS.flatMap(shape =>
  APPLICATION_ICON_COLORS.map(color => color.id === 'original' ? shape.id : shape.id + '-' + color.id)))

export function composeApplicationIconId(shape: unknown, color: unknown): ApplicationIconId {
  if (typeof shape !== 'string' || !Object.prototype.hasOwnProperty.call(SHAPES, shape)) return DEFAULT_APPLICATION_ICON
  return (typeof color === 'string' && color !== 'original' && colorIds.has(color)
    ? shape + '-' + color : shape) as ApplicationIconId
}

export function normalizeApplicationIcon(value: unknown): ApplicationIconId {
  return typeof value === 'string' && iconIds.has(value) ? value as ApplicationIconId : DEFAULT_APPLICATION_ICON
}

export function getApplicationIcon(value: unknown) {
  return SHAPES[normalizeApplicationIcon(value).slice(0, 2) as ApplicationIconShapeId]
}

export function getApplicationIconColor(value: unknown) {
  const color = normalizeApplicationIcon(value).slice(3)
  return APPLICATION_ICON_COLORS.find(item => item.id === color) ?? APPLICATION_ICON_COLORS[0]
}

export function applicationIconFileName(value: unknown, variant?: unknown): string {
  const safe = variant === 'tray' || variant === 'ink' || variant === 'paper' ? variant : 'window'
  return normalizeApplicationIcon(value) + '-' + safe + '.png'
}

export function applicationIconUrl(value: unknown): string {
  return './static/images/app-icons/' + applicationIconFileName(value)
}
