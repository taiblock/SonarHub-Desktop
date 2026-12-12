// Modified by lx-optimize on 2026-11-24
// P38 舞台动效：把 Folia 那套「按拍推镜 + 粒子闭式解」的语法搬过来，改用 Canvas 2D 自己画。
//
// 这里只有纯函数，不碰 DOM。核心约束：**任一时刻的画面完全由 time 决定**——
// 星的运动是阻尼方程的解析解而不是逐帧积分，所以拖进度条、暂停、seek 到任意位置都能算对，
// 探针也能对任意时刻断言（见 lx-optimize/tools/_p38-fx.mjs）。
//
// 坐标约定：位置一律 0..1 的相对坐标（乘绘制区的宽/高），尺寸一律相对「短边」，
// 这样窗口缩放时整套图形等比跟着变，不会跳位。

const TAU = Math.PI * 2

// 颜色解析 / 相对亮度：舞台与动效层都要判「这块底是暗的还是亮的」。
// 舞台的配色（未唱/已唱）和粒子的混合方式都挂在同一个判定上，所以只留一份实现。
// 注意判定对象必须是**画布色**（--color-main-background、--color-content-background）：
// --color-1000 是文字色，浅色主题下它是深灰，拿它判会把白底当成黑底。
export const parseCssColor = (text) => {
  if (!text) return null
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim())
  if (hex) {
    const v = hex[1]
    if (v.length === 3) return [parseInt(v[0] + v[0], 16), parseInt(v[1] + v[1], 16), parseInt(v[2] + v[2], 16)]
    return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
  }
  const rgb = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(text)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

export const luminance = (rgb) => (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255

// 星的运动参数：阻尼 2.6/s、终端下落 46px/短边每秒。
// 这两个数不是随手取的——阻尼太小会让爆炸像静止的放射线，太大又缩成一团；
// 下落太快则整朵花在 1 秒内就掉出画面。
const DRAG = 2.1
const FALL = 0.075
// 尾迹回看多久（秒）：0.16 秒的轨迹画出来刚好是一道有速度感的短划，
// 再长尾巴会和相邻的星连成一片
const TAIL = 0.16

export const hashString = (value) => {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** mulberry32：同一种子每次给出同一串随机数，画面才能复现。 */
export const createRng = (seed) => {
  let state = typeof seed === 'string' ? hashString(seed) : (seed >>> 0)
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp01 = (value) => (value < 0 ? 0 : value > 1 ? 1 : value)

/* ──────────────────────────── 漂浮装饰 ──────────────────────────── */

// 描边几何：Folia 的每个模式背后都铺着这种「几乎看不见但一直在动」的图形，
// 它不抢字，但画面「活」着就是靠它。
const SHAPES = ['ring', 'triangle', 'cross', 'diamond', 'arc', 'line']

export const planOrnaments = (seed, count = 9) => {
  const rng = createRng(seed)
  const items = []
  for (let i = 0; i < count; i++) {
    items.push({
      shape: SHAPES[i % SHAPES.length],
      x: 0.05 + rng() * 0.9,
      y: 0.07 + rng() * 0.82,
      // 相对短边：0.04~0.12（再大就是一个压在画面上的 UI 图形了）
      size: 0.04 + rng() * 0.08,
      rot: rng() * TAU,
      // 自转 rad/s，方向随机：整体是「慢慢地转」，一圈要一分钟以上
      spin: (rng() - 0.5) * 0.055,
      // 漂移振幅（相对单位）与相位：两个不同频率的正弦叠出非周期的游动
      ax: 0.006 + rng() * 0.016,
      ay: 0.006 + rng() * 0.02,
      px: rng() * TAU,
      py: rng() * TAU,
      sx: 0.09 + rng() * 0.11,
      sy: 0.07 + rng() * 0.09,
      // 视差深度：越「远」越暗越小
      depth: 0.35 + rng() * 0.65,
    })
  }
  return items
}

/** 某个装饰在 time 时刻的姿态（全部相对坐标，绘制时乘宽高/短边）。 */
export const ornamentAt = (item, time, beat) => {
  const drift = 1 + beat * 0.6
  return {
    x: item.x + Math.sin(time * item.sx + item.px) * item.ax * drift,
    y: item.y + Math.sin(time * item.sy + item.py) * item.ay * drift,
    rot: item.rot + time * item.spin,
    size: item.size * (0.6 + item.depth * 0.5) * (1 + beat * 0.06),
    alpha: (0.07 + item.depth * 0.1) * (1 + beat * 0.7),
    shape: item.shape,
  }
}

/* ──────────────────────────── 上浮光尘 ──────────────────────────── */

export const planMotes = (seed, count = 54) => {
  const rng = createRng(seed)
  const items = []
  for (let i = 0; i < count; i++) {
    items.push({
      x: rng(),
      y: rng(),
      // 上浮速度（相对高度/秒）：慢，一分钟才穿一遍画面
      rise: 0.004 + rng() * 0.012,
      // 左右摆
      ax: 0.004 + rng() * 0.014,
      sx: 0.2 + rng() * 0.5,
      px: rng() * TAU,
      size: 0.0045 + rng() * 0.011,
      alpha: 0.14 + rng() * 0.34,
      // 自身明灭
      tw: 0.4 + rng() * 1.6,
      ptw: rng() * TAU,
    })
  }
  return items
}

export const moteAt = (mote, time) => ({
  // y 减去上浮量后取模，保证一直在 0..1 里循环，不会飘出去
  x: mote.x + Math.sin(time * mote.sx + mote.px) * mote.ax,
  y: ((mote.y - time * mote.rise) % 1 + 1) % 1,
  size: mote.size,
  alpha: mote.alpha * (0.65 + 0.35 * Math.sin(time * mote.tw + mote.ptw)),
})

/* ──────────────────────────── 流星 ──────────────────────────── */

export const planMeteors = (seed, count = 3) => {
  const rng = createRng(seed)
  const items = []
  for (let i = 0; i < count; i++) {
    items.push({
      // 每一道隔多久来一次（秒），互相错开
      period: 7 + rng() * 9,
      phase: rng() * 24,
      y0: 0.04 + rng() * 0.34,
      // 向右下斜：正斜率的流星看起来像「掉下来的雨」，斜一点才像流星
      slope: 0.22 + rng() * 0.3,
      len: 0.1 + rng() * 0.09,
      bright: 0.3 + rng() * 0.45,
    })
  }
  return items
}

/** 流星在 time 时刻的位置；不在飞行窗口里就返回 null。 */
export const meteorAt = (meteor, time) => {
  const cycle = (time + meteor.phase) % meteor.period
  const flight = 1.15
  if (cycle > flight) return null
  const p = cycle / flight
  return {
    // 从画面左上外侧飞进来，一路划过
    x: -0.08 + p * 1.16,
    y: meteor.y0 + p * meteor.slope,
    // 亮度走正弦包络：进来时是暗的，中间最亮，出去时再暗掉
    alpha: Math.sin(p * Math.PI) * meteor.bright,
    len: meteor.len,
    slope: meteor.slope,
  }
}

/* ──────────────────────────── 烟花 ──────────────────────────── */

/**
 * 一朵烟花：在 (x, y) 于 at 时刻炸开，count 颗星向四周飞出。
 * power 是当量（行首 / 重音更大），只改初速和寿命，不改结构。
 */
export const planBurst = ({ seed, x, y, at, count = 18, power = 1 }) => {
  const rng = createRng(seed)
  const stars = []
  for (let i = 0; i < count; i++) {
    // 黄金角错开：等分角度会形成明显的「放射线」，用黄金角散开更像真花
    const angle = i * 2.399963229728653 + rng() * 0.35
    // 初速决定花瓣张开多大：v0/k 就是最终半径。
    // 两个要点：① 窄带（±0.05）——宽了每颗星落在不同的圈上，看起来是「满天的星点」
    // 而不是「一朵炸开的花」；② 三成星走内圈，才有真烟花的双层结构
    const ring = i % 4 === 0 ? 0.55 : 1
    const speed = (0.58 + rng() * 0.16) * ring * power
    stars.push({
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      // 每颗星起飞有微小时差，整朵花才「炸」得开而不是一次弹开
      start: rng() * 0.09,
      life: (1.15 + rng() * 0.45) * (0.85 + power * 0.15),
      // 点要小：靠数量和张开度做体积。大了就互相叠成一片雾（实测 0.003 以上就糊）
      size: 0.0016 + rng() * 0.003,
      // 0 = 主色，1 = 亮色（近白），按这个比例混
      hue: rng() * rng(),
      tw: 2 + rng() * 5,
      ptw: rng() * TAU,
      // 末段闪烁：只有一部分星闪，全闪就成了噪点
      twinkle: rng() < 0.45 ? rng() : 0,
    })
  }
  return { x, y, at, power, stars }
}

/**
 * 把一朵花在 time 时刻还活着的星写进 out（复用数组，避免每帧新建上百个对象）。
 * 位置用阻尼 + 终端速度的解析解：
 *   p(τ) = v0·(1−e^{−kτ})/k + vt·(τ − (1−e^{−kτ})/k)
 * 所以不需要逐帧积分，seek 到哪一帧算出来都一样。
 */
export const writeStars = (burst, time, out) => {
  const tau = time - burst.at
  if (tau < 0) return out
  for (let i = 0; i < burst.stars.length; i++) {
    const star = burst.stars[i]
    const t = tau - star.start
    if (t <= 0) continue
    if (t >= star.life) continue
    const e = (1 - Math.exp(-DRAG * t)) / DRAG
    const fadeIn = clamp01(t / 0.1)
    const fadeOut = clamp01((star.life - t) / 0.5)
    let alpha = fadeIn * fadeOut * fadeOut
    if (star.twinkle) alpha *= 1 - star.twinkle * 0.7 * (0.5 + 0.5 * Math.sin(t * star.tw + star.ptw))
    // 拖尾：沿轨迹往回取两个更早的位置，绘制端画成「大亮 → 中 → 小暗」三段。
    // 一个点加一个暗点是看不出方向的，三段才有「划过」的速度感
    const e1 = (1 - Math.exp(-DRAG * (t - TAIL))) / DRAG
    const e2 = (1 - Math.exp(-DRAG * (t - TAIL * 0.5))) / DRAG
    out.push({
      x: burst.x + star.vx * e,
      y: burst.y + star.vy * e + FALL * (t - e),
      size: star.size * (0.55 + 0.45 * fadeOut),
      alpha: alpha * 0.95,
      hue: star.hue,
      tx: burst.x + star.vx * e1,
      ty: burst.y + star.vy * e1 + FALL * (t - TAIL - e1),
      qx: burst.x + star.vx * e2,
      qy: burst.y + star.vy * e2 + FALL * (t - TAIL * 0.5 - e2),
    })
  }
  return out
}

/** 升空尾迹：从起爆点下方升上来的一道细光，正好在 at 时刻抵达。 */
export const writeLaunch = (burst, time, out) => {
  const lead = 0.45
  const tau = time - burst.at
  if (tau > 0.12 || tau < -lead) return out
  const progress = clamp01((tau + lead) / lead)
  const y0 = burst.y + 0.2
  out.push({
    x: burst.x,
    y: y0 + (burst.y - y0) * progress,
    size: 0.0035,
    alpha: (1 - progress) * 0.75,
    hue: 0.7,
    tail: 0,
    launch: true,
    progress,
  })
  return out
}

/**
 * 节拍脉冲：给一个 onset 列表和当前时刻，返回最近那一拍的衰减强度与序号。
 * index 用来左右交替（推镜的方向），env 是强度。
 * 用指数衰减而不是线性——耳朵听到的余韵本来就是对数的。
 */
export const beatPulse = (onsets, time, decay = 5.5) => {
  if (!onsets.length) return { env: 0, index: -1, power: 0 }
  let low = 0
  let high = onsets.length - 1
  let hit = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (onsets[mid].t <= time) {
      hit = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  if (hit < 0) return { env: 0, index: -1, power: 0 }
  const dt = time - onsets[hit].t
  if (dt > 1.4) return { env: 0, index: hit, power: onsets[hit].power }
  const power = onsets[hit].power
  return { env: Math.exp(-dt * decay) * (0.55 + power * 0.45), index: hit, power }
}

export const beatEnvelope = (onsets, time, decay = 5.5) => beatPulse(onsets, time, decay).env

/** 二分：第一个 t > time 的下标，用来只取还在燃烧的花。 */
export const firstAfter = (list, time) => {
  let low = 0
  let high = list.length
  while (low < high) {
    const mid = (low + high) >> 1
    if (list[mid].at <= time) low = mid + 1
    else high = mid
  }
  return low
}
