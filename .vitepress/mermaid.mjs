import { createHash } from 'node:crypto'
import { createMermaid } from 'mermaid'

export function mermaidMarkdown(md) {
  const mermaid = createMermaid()
  mermaid.initialize({
    deterministic: true,
    securityLevel: 'strict',
    theme: 'classic',
    flowchart: { curve: 'basis' },
  })

  const diagrams = Symbol('mermaidDiagrams')
  const renderFence = md.renderer.rules.fence
  md.renderer.rules.fence = (tokens, index, options, env, renderer) => {
    const token = tokens[index]
    if (env[diagrams] && /^mermaid(?:\s|$)/.test(token.info.trim())) {
      const diagramIndex = env[diagrams].push(token.content) - 1
      return `<!--mermaid-diagram:${diagramIndex}-->\n`
    }
    return renderFence(tokens, index, options, env, renderer)
  }

  // Markdown-it 的代码块规则是同步的，收集源码后在 VitePress 的异步渲染阶段生成 SVG。
  const renderAsync = md.renderAsync.bind(md)
  md.renderAsync = async (source, env = {}) => {
    const pending = env[diagrams] = []
    const html = await renderAsync(source, env).finally(() => {
      delete env[diagrams]
    })
    if (pending.length === 0) return html

    const page = env.relativePath ?? 'Markdown'
    const pageId = createHash('sha256').update(page).digest('hex').slice(0, 12)
    const svgs = await Promise.all(pending.map(async (diagram, index) => {
      try {
        const { svg } = await mermaid.render(`mermaid-${pageId}-${index}`, diagram)
        const expression = md.utils.escapeHtml(JSON.stringify(svg))
        return `<div class="mermaid-diagram" v-html="${expression}"></div>`
      } catch (cause) {
        throw new Error(`${page} 的第 ${index + 1} 张 Mermaid 图渲染失败\n${cause.message}`, { cause })
      }
    }))
    return html.replace(/<!--mermaid-diagram:(\d+)-->/g, (marker, index) => svgs[index] ?? marker)
  }
}
