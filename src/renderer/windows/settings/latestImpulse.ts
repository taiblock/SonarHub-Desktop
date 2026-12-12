/** Only the newest reverb decoding request may mutate the audio graph. */
interface ImpulseOutput<T> {
  load: (name: string) => Promise<T>
  getName: () => string
  gains: () => [number, number]
  set: (buffer: T | null, dry: number, wet: number) => void
  failed: (failure: unknown) => void
}

export const latestImpulse = <T>({ load, getName, gains, set, failed }: ImpulseOutput<T>) => {
  let selection = 0
  return async(name: string) => {
    const id = ++selection
    if (!name) {
      set(null, 0, 0)
      return
    }
    try {
      const response = await load(name)
      if (id === selection && name === getName()) set(response, ...gains())
    } catch (error) {
      if (id !== selection || name !== getName()) return
      set(null, 0, 0)
      failed(error)
    }
  }
}
