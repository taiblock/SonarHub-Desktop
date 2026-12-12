// Sonar Hub contributors, 2026-12-12. See NOTICE.
interface Provider {
  search: (query: string) => Promise<string[]>
  cancelTipSearch?: () => void
}

/** Invalidate a pending lookup synchronously, including while its provider is still loading. */
export const createSuggestions = (getProvider: () => Promise<Provider | undefined>, publish: (items: string[]) => void, delay = 80) => {
  let version = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let provider: Provider | undefined

  const cancel = () => {
    version++
    clearTimeout(timer)
    provider?.cancelTipSearch?.()
    provider = undefined
    publish([])
  }
  const request = (text: string) => {
    cancel()
    const query = text.trim()
    if (!query) return
    const current = version
    timer = setTimeout(() => {
      void getProvider().then(async source => {
        if (current !== version || !source) return
        provider = source
        const result = await source.search(query)
        if (current !== version || !Array.isArray(result)) return
        provider = undefined
        publish([...new Set(result.filter(item => typeof item === 'string' && item.trim()))])
      }).catch(() => {
        if (current === version) provider = undefined
      })
    }, delay)
  }
  return { cancel, request }
}
