// Original, algorithmic ISRs for the public Windows build. No recorded material.
// The legacy filenames are setting identifiers, never downloaded or loaded from disk.
const rooms: Record<string, [number, number, number]> = {
  's2_r4_bd.wav': [2.32, 43, 0.26],
  'bright-hall.wav': [1.68, 26, 0.74],
  'cinema-diningroom.wav': [1.02, 19, 0.44],
  'dining-living-true-stereo.wav': [0.76, 16, 0.5],
  'living-bedroom-leveled.wav': [0.46, 10, 0.28],
  'medium-room1.wav': [0.86, 13, 0.39],
  's3_r1_bd.wav': [2.84, 52, 0.19],
  'matrix-reverb1.wav': [1.17, 21, 0.61],
  'matrix-reverb2.wav': [1.43, 32, 0.36],
  'cardiod-35-10-spread.wav': [0.56, 8, 0.65],
  'tim-omni-35-10-magnetic.wav': [0.31, 6, 0.33],
  'feedback-spring.wav': [1.24, 12, 0.72],
}

export function buildImpulse(ctx: BaseAudioContext, name: string): AudioBuffer {
  const telephone = name === 'filter-telephone.wav'
  const spread = name === 'spreader50-65ms.wav'
  if (!telephone && !spread && !Object.hasOwn(rooms, name)) throw new Error('Unsupported effect')
  const [duration, delay, damping] = rooms[name] ?? [0.11, 0, 0]
  const rate = ctx.sampleRate
  const result = ctx.createBuffer(2, Math.ceil(rate * duration), rate)
  for (let channel = 0; channel < 2; channel++) {
    const data = result.getChannelData(channel)
    if (spread) {
      data[Math.round(rate * (channel ? 0.065 : 0.05))] = 1
    } else if (telephone) {
      const width = Math.min(Math.round(rate * 0.004), (data.length >> 1) - 1)
      const pass = (x: number) => x === 0 ? 2 * (3300 - 340) / rate :
        (Math.sin(2 * Math.PI * 3300 * x / rate) - Math.sin(2 * Math.PI * 340 * x / rate)) / (Math.PI * x)
      for (let i = -width; i <= width; i++) data[i + width] = pass(i) * (0.5 + 0.5 * Math.cos(i * Math.PI / width))
    } else {
      const start = Math.round(rate * (delay + channel * 0.85) / 1000)
      let state = Math.round(duration * 1234567) ^ ((channel + 1) * 19631)
      let lp = 0
      const decay = Math.exp(-6.91 / (data.length - start))
      let gain = 0.042
      for (let i = start; i < data.length; i++) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        lp += damping * (state / 2147483648 - 1 - lp)
        data[i] = lp * gain
        gain *= decay
      }
      data[start] += 0.52
      data[start + Math.round(rate * (0.013 + channel * 0.003))] -= 0.26
      if (name === 'feedback-spring.wav') {
        for (let i = 1; i < 25; i++) data[start + Math.round(rate * 0.037 * i)] += Math.pow(-0.82, i) * 0.19
      }
    }
  }
  return result
}

// Two seconds of digital silence to initialise Media Session, not a music sample.
export function silentWave(): ArrayBuffer {
  const bytes = 2 * 8000 * 2
  const raw = new ArrayBuffer(bytes + 44)
  const view = new DataView(raw)
  const tag = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  tag(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  tag(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 8000, true)
  view.setUint32(28, 16000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  tag(36, 'data')
  view.setUint32(40, bytes, true)
  return raw
}
