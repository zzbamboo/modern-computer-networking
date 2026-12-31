import { pageUrl } from './routes.mjs'

// 此时 Markdown 已剥离 frontmatter。占位页保留在目录中，但不参与搜索。
export function pageMetadata(md) {
  md.core.ruler.push('book-metadata', ({ src, env, tokens, inlineMode }) => {
    if (inlineMode) return
    const { frontmatter } = env
    if (!src.replace(/<!--[\s\S]*?-->/g, '').replace(/^#{1,6}[ \t]+.*$/gm, '').trim()) {
      frontmatter.placeholder = true
      frontmatter.search = false
    } else if (!frontmatter.description) {
      // 未写描述时提取首段纯文本，排除标题、链接地址和 Markdown 标记。
      const first = tokens.findIndex(token => token.type === 'paragraph_open')
      if (first < 0) return
      const text = tokens[first + 1].children
        .filter(token => ['text', 'code_inline'].includes(token.type))
        .map(token => token.content).join('').trim()
      if (text) frontmatter.description = text.length > 120 ? text.slice(0, 120) + '…' : text
    }
  })
}

function structuredData(page, pages, origin, title, url, image) {
  const book = { '@type': 'Book', '@id': origin + '/#book', name: title, url: origin + '/', inLanguage: 'zh-CN' }
  if (page.filePath === 'index.md') {
    const alternateName = page.frontmatter.hero.text
    const site = { '@type': 'WebSite', name: title, alternateName, url, inLanguage: 'zh-CN' }
    return [site, { ...book, alternateName, description: page.description, image, mainEntityOfPage: url }]
  }

  const summary = page.filePath === 'SUMMARY.md'
  const trail = pages.get(page.relativePath)?.trail ?? [{ text: page.title, link: pageUrl(page.filePath) }]
  const crumbs = [{ text: title, link: '/' }, ...trail]
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map(({ text, link }, i) => ({
      '@type': 'ListItem', position: i + 1, name: text, item: origin + link,
    })),
  }
  const article = {
    '@type': summary ? 'CollectionPage' : 'TechArticle',
    url, name: page.title, headline: page.title, description: page.description,
    inLanguage: 'zh-CN', isPartOf: book, image,
  }
  if (page.lastUpdated) article.dateModified = new Date(page.lastUpdated).toISOString()
  return [article, breadcrumb]
}

export function bookSeo(pages, origin, title) {
  const excluded = new Set()
  return {
    sitemap: {
      hostname: origin,
      transformItems: items => items.filter(item => !excluded.has('/' + item.url)),
    },
    // 写入页面数据，确保静态 HTML 和站内切换页面后的 head 一致。
    transformPageData(page) {
      const { frontmatter } = page
      const path = pageUrl(page.filePath)
      const url = origin + path
      const image = new URL(frontmatter.image || '/og-image.png', origin).href
      if (page.filePath === 'SUMMARY.md') {
        page.description = `《${title}》全书目录按计算机网络基础、Linux 网络与内核网络子系统、Linux 高级网络和 Linux 网络实验四篇编排，可按协议、内核子系统或工程专题查找章节。`
      }
      if (frontmatter.placeholder) {
        page.description = `《${title}》的「${page.title}」正在编写中，可从全书目录查阅其他章节。`
      }
      const noindex = frontmatter.placeholder || frontmatter.noindex
      const head = (frontmatter.head ??= [])
      head.push(['link', { rel: 'canonical', href: url }])
      if (noindex) {
        excluded.add(path)
        head.push(['meta', { name: 'robots', content: 'noindex' }])
      } else {
        excluded.delete(path)
        const graph = structuredData(page, pages, origin, title, url, image)
        const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
        head.push(['script', { type: 'application/ld+json' }, json.replace(/</g, '\\u003c')])
      }
      const og = {
        title: page.title, description: page.description, site_name: title,
        type: pages.has(page.relativePath) && !noindex ? 'article' : 'website',
        locale: 'zh_CN', url, image,
      }
      for (const [key, content] of Object.entries(og)) {
        head.push(['meta', { property: 'og:' + key, content }])
      }
    },
    transformHead({ page }) {
      return page === '404.md' ? [['meta', { name: 'robots', content: 'noindex' }]] : []
    },
  }
}
