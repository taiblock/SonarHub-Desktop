// Modified by Sonar Hub contributors, 2026-12-12. See NOTICE.
/* eslint-env node */
const { base, typescript } = require('../../.eslintrc.base.cjs')

module.exports = {
  root: true,
  ...base,
  overrides: [
    {
      ...typescript,
      parserOptions: {
        project: './tsconfig.json',
      },
    },
    {
      // 冻结契约：platform/ports.ts 是 A-020 契约的逐字副本
      // （05-验证探针/android/a020-bridge-contract/ports.ts），a011 探针会做字节比对。
      // 豁免这两条风格规则的理由：
      //   1. 契约用方法签名（`load(...): Promise<void>`）才能与 Kotlin interface 一一对应，
      //      改成函数属性会丢掉「这是方法」的语义，逐字副本也不再成立；
      //   2. 想改契约就去改 a020 那份 master 再重新生成 —— 不是让 lint 顺手改掉。
      files: ['platform/ports.ts'],
      rules: {
        '@typescript-eslint/method-signature-style': 'off',
        '@typescript-eslint/member-delimiter-style': 'off',
      },
    },
  ],
}
