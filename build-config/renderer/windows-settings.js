const path = require('node:path')
const webpack = require('webpack')

// Deliberately not in webpack.config.base: the Android WebView uses that base.
const renderer = path.resolve(__dirname, '../../src/renderer')
const settings = path.join(renderer, 'views/Setting')
const components = path.join(renderer, 'components')

module.exports = () => process.platform !== 'win32' ? [] : [
  new webpack.NormalModuleReplacementPlugin(/(^\.\/components\/Setting(?:Audio|Account|Other)\.vue$)|(^\.\/common\/SoundEffectBtn\/index\.vue$)/, (module) => {
    const context = path.normalize(module.context || '')
    const request = module.request.replace(/\\/g, '/')
    if (context === settings && request.startsWith('./components/')) {
      const name = path.basename(request, '.vue')
      module.request = path.join(renderer, 'windows/settings', name + '.vue')
    } else if (context === components && request === './common/SoundEffectBtn/index.vue') {
      module.request = path.join(renderer, 'windows/settings/AudioShortcut.vue')
    }
  }),
]
