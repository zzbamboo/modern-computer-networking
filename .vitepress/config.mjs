import { copyFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { defineConfig } from 'vitepress'
import project from '../package.json' with { type: 'json' }
import { mermaidMarkdown } from './mermaid.mjs'
import { bookLinks, rewrite, writeRedirects } from './routes.mjs'
import { bookSeo, pageMetadata } from './seo.mjs'
import { bookNavigation } from './sidebar.mjs'

const repository = `https://github.com/zzbamboo/${project.name}`
const origin = 'https://' + readFileSync(new URL('../CNAME', import.meta.url), 'utf8').trim()
const title = '现代计算机网络'
const { sidebar, pages } = bookNavigation()

export default defineConfig({
  lang: 'zh-CN',
  title,
  description: project.description,
  base: '/',
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
    // Google、Bing 和百度的站点所有权验证
    ['meta', { name: 'google-site-verification', content: '8OfXsv0DvfkIsoKzQKlA8j-aBSZzCc3gWbnEmhMirtA' }],
    ['meta', { name: 'msvalidate.01', content: '18832039A426F0EB67DF16ACC6ADF01D' }],
    ['meta', { name: 'baidu-site-verification', content: 'codeva-shN7etWWOT' }],
  ],
  lastUpdated: true,
  srcExclude: ['README.md', 'AGENTS.md', 'downloads/**', 'assets/**', 'labs/**', 'examples/**', 'scripts/**'],

  cleanUrls: true,
  rewrites: rewrite,
  ...bookSeo(pages, origin, title),
  buildEnd({ root, outDir }) {
    copyFileSync(join(root, 'CNAME'), join(outDir, 'CNAME'))
    writeFileSync(join(outDir, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`)
    writeRedirects(outDir, origin)
  },
  vite: {
    server: { watch: { ignored: ['**/downloads/**'] } },
    plugins: [{
      name: 'book-summary',
      apply: 'serve',
      // 目录也是站点配置的输入，修改时让 VitePress 重新加载导航。
      configureServer({ config }) {
        config.vitepress.configDeps.push(posix.join(config.vitepress.srcDir, 'SUMMARY.md'))
      },
    }],
  },

  markdown: {
    config(md) {
      mermaidMarkdown(md)
      pageMetadata(md)
      bookLinks(md, pages, repository)
    },
  },

  themeConfig: {
    nav: [
      { text: '首页', link: '/' },
      { text: '全书目录', link: '/summary' },
      { text: '关于本书', link: '/#关于本书' },
    ],
    sidebar,
    socialLinks: [{ icon: 'github', link: repository }],
    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    lastUpdated: { text: '最后更新于' },
    sidebarMenuLabel: '全书目录',
    returnToTopLabel: '返回顶部',
    darkModeSwitchLabel: '外观',
    search: { provider: 'local' },
    editLink: {
      pattern: `${repository}/edit/main/:path`,
      text: '在 GitHub 上编辑此页',
    },
  },
})
