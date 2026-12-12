// Windows replaces only the async convolution scheduling. Android keeps its source/bridge.
function replaceOnce(source, pattern, replacement) {
  const matches = source.match(pattern)
  if (!matches || matches.length !== 1) throw new Error('Windows convolution adapter expected one source hook: ' + pattern)
  return source.replace(pattern, replacement)
}
module.exports = function windowsImpulseLoader(source) {
  source = replaceOnce(source, /^export default \(\) => \{$/gm,
    "import { latestImpulse } from '@renderer/windows/settings/latestImpulse'\n\nexport default () => {")
  source = replaceOnce(source,
    /  if \(appSetting\['player\.soundEffect\.convolution\.fileName'\]\) \{\r?\n    void loadBuffer[\s\S]*?\r?\n  \}/g,
    `  const impulseName = () => appSetting['player.soundEffect.convolution.fileName'] ?? ''
  const switchImpulse = latestImpulse({
    load: loadBuffer,
    getName: impulseName,
    gains: () => [appSetting['player.soundEffect.convolution.mainGain'] / 10,
      appSetting['player.soundEffect.convolution.sendGain'] / 10],
    set: setConvolver,
    failed: error => console.warn('Could not use impulse response', error),
  })
  if (impulseName()) void switchImpulse(impulseName())`)
  return replaceOnce(source, /  watch\(\(\) => appSetting\['player\.soundEffect\.convolution\.fileName'\][\s\S]*?\r?\n  \}\)/g,
    '  watch(impulseName, switchImpulse)')
}
