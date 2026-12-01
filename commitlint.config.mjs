/** @type {import('@commitlint/types').UserConfig} */
const config = {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'subject-chinese': (parsed) => {
          const subject = parsed.subject ?? ''
          if (!/[\u3400-\u9fff]/.test(subject)) {
            return [false, '提交标题必须使用中文']
          }
          if (/[。．.]$/.test(subject)) {
            return [false, '提交标题结尾不要加句号']
          }
          return [true]
        },
        'body-chinese': (parsed) => {
          const body = (parsed.body ?? '').trim()
          if (!body) return [true]
          return [/[\u3400-\u9fff]/.test(body), '提交正文必须使用中文']
        },
      },
    },
  ],
  rules: {
    'header-max-length': [2, 'always', 100],
    'scope-case': [2, 'always', 'lower-case'],
    'subject-case': [0],
    'subject-chinese': [2, 'always'],
    'body-chinese': [2, 'always'],
    'type-enum': [
      2,
      'always',
      ['feat', 'fix', 'docs', 'chore', 'refactor', 'test', 'ci', 'style', 'perf', 'build', 'revert'],
    ],
  },
}

export default config
