import antfu from '@antfu/eslint-config'

export default antfu({
  typescript: true,
  formatters: {
    css: true,
    html: true,
  },
  ignores: [
    'public/**',
    'source/**',
    'docs/**',
    '**/*.md',
    'pnpm-lock.yaml',
  ],
})
