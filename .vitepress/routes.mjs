import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, posix } from 'node:path'
import redirects from './redirects.json' with { type: 'json' }

// 只去掉每段开头的章节编号，保留 ieee-802-1q、ipv6 等名称中的数字。
export function rewrite(file) {
  if (file === 'SUMMARY.md') return 'summary.md'
  return file.replace(/^docs\//, '').replace(/(^|\/)\d{2,}-/g, '$1').replace(/\/README\.md$/, '/index.md')
}

export function pageUrl(file) {
  return '/' + rewrite(file).replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
}

// Markdown 保留仓库相对链接。渲染正文时 relativePath 已重写，站内搜索时仍是源路径。
export function bookLinks(md, pages, repository) {
  const renderLink = md.renderer.rules.link_open
  md.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
    const token = tokens[index]
    const href = token.attrGet('href')
    if (href && !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)) {
      const path = href.replace(/[?#].*$/, '')
      const suffix = href.slice(path.length)
      const source = pages.get(env.relativePath)?.file ?? env.relativePath
      const target = posix.resolve('/', posix.dirname(source), path).slice(1)
      if (path.endsWith('.md')) {
        token.attrSet('href', pageUrl(target) + suffix)
      } else if (/\.(?:py|sh|mjs|json|ya?ml)$/.test(path)) {
        token.attrSet('href', `${repository}/blob/main/${target}${suffix}`)
      }
    }
    return renderLink(tokens, index, options, env, renderer)
  }
}

// 保存迁移时的旧网址，后续调整目录编号也不会使旧书签失效。
export function writeRedirects(outDir, origin) {
  for (const [from, to] of Object.entries(redirects)) {
    let file = join(outDir, from, from.endsWith('/') ? 'index.html' : '')
    // macOS 上不能覆盖 summary.html。预览服务器会按原大小写再尝试追加 .html。
    // GitHub Actions 的 Linux 构建直接生成 SUMMARY.html。
    if (from === '/SUMMARY.html' && existsSync(file)) file += '.html'
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <title>页面已迁移</title>
  <link rel="canonical" href="${origin}${to}">
  <script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
  <meta http-equiv="refresh" content="0;url=${to}">
</head>
<body><a href="${to}">前往新地址</a></body>
</html>
`, { flag: 'wx' })
  }
}
