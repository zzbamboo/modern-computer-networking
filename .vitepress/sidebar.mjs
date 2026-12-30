import { readFileSync } from 'node:fs'

// SUMMARY.md 每两个空格缩进一级，侧栏和翻页沿用目录顺序。
export function bookSidebar() {
  const lines = readFileSync(new URL('../SUMMARY.md', import.meta.url), 'utf8').split(/\r?\n/)
  const parts = []
  const levels = [{ items: parts }]

  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('# ')) continue
    // 分类是同级的静态分隔标题，不进入子目录或上下页导航。
    const section = /^((?:  )*)- \*\*([^*<>]+)\*\*\s*$/.exec(line)
    if (section) {
      const depth = section[1].length / 2
      const parent = levels[depth]
      const label = section[2].trim()
      if (!label || !parent?.link?.endsWith('/')) {
        throw new Error(`SUMMARY.md:${index + 1} 请检查分类名称和缩进`)
      }
      levels.length = depth + 1
      parent.items ??= []
      parent.items.push({ text: `<span class="book-section-label">${label}</span>` })
      continue
    }
    const match = /^((?:  )*)- \[([^\]]+)\]\((docs\/[a-z0-9/-]+(?:\/README)?\.md)\)\s*$/.exec(line)
    if (!match || !levels[match[1].length / 2]) {
      throw new Error(`SUMMARY.md:${index + 1} 请检查目录链接和缩进`)
    }

    const [, indent, text, file] = match
    const depth = indent.length / 2
    const link = '/' + file.replace(/\/README\.md$/, '/').replace(/\.md$/, '.html')
    const item = { text, link }
    const parent = levels[depth]
    parent.items ??= []
    if (depth) parent.collapsed = true
    parent.items.push(item)
    levels.length = depth + 1
    levels.push(item)
  }
  if (!parts.length) throw new Error('SUMMARY.md 缺少目录项')
  return parts
}
