// A portable backup cannot select executable code or change local subscription trust.
const protectedKeys = ['common.apiSource', 'common.sourceRepos', 'common.sourceRepoAuto', 'common.sourceInstallOrigins', 'player.hoverPreload']
function withoutSourceSettings(settings) {
  const result = { ...settings }
  for (const key of protectedKeys) delete result[key]
  return result
}
module.exports = { withoutSourceSettings }
