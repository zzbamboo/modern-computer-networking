#!/usr/bin/env python3
"""检查 VitePress 构建产物中的公开网址、元数据、站内链接和旧址跳转。"""

from collections import defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / '.vitepress/dist'
ORIGIN = 'https://' + (ROOT / 'CNAME').read_text(encoding='utf-8').strip()


class Page(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.fields = defaultdict(list)
        self.ids = set()
        self.links = set()
        self.images = set()
        self.capture = None
        self.feed(path.read_text(encoding='utf-8'))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if 'id' in a:
            self.ids.add(a['id'])
        if tag == 'a' and 'href' in a:
            self.links.add(a['href'])
        elif tag == 'img' and 'src' in a:
            self.images.add(a['src'])
        elif tag == 'link' and a.get('rel') in ('canonical', 'icon'):
            self.fields[a['rel']].append(a.get('href'))
        elif tag == 'meta':
            key = a.get('name') or a.get('property') or a.get('http-equiv')
            self.fields[key].append(a.get('content', ''))
        elif tag == 'title' and 'title' not in self.fields:
            self.capture = 'title'
        elif tag == 'script' and a.get('type') == 'application/ld+json':
            self.capture = 'json'

    def handle_data(self, data):
        if self.capture:
            self.fields[self.capture].append(data)

    def handle_endtag(self, tag):
        if tag in ('title', 'script'):
            self.capture = None


def sources():
    yield '/', 'index.md', False
    yield '/summary', 'SUMMARY.md', False
    for file in sorted((ROOT / 'docs').rglob('*.md')):
        name = file.relative_to(ROOT).as_posix()
        url = re.sub(r'/\d{2,}-', '/', name[4:]).replace('/README.md', '/').removesuffix('.md')
        text = file.read_text(encoding='utf-8')
        meta = re.match(r'^---\n(.*?)\n---\n', text, re.S)
        body = text[meta.end():] if meta else text
        body = re.sub(r'<!--.*?-->', '', body, flags=re.S)
        empty = not re.sub(r'^#{1,6}[ \t]+.*$', '', body, flags=re.M).strip()
        hidden = meta and re.search(r'^noindex:\s*true\s*$', meta[1], re.M)
        yield url, name, empty or bool(hidden)


def output(url):
    return DIST / (url.lstrip('/') + ('index.html' if url.endswith('/') else '.html'))


def main():
    errors = []
    pages = {}
    unique = {}
    expected = set()
    for url, source, noindex in sources():
        if url in pages or not output(url).is_file():
            errors.append(f'{source} 网址冲突或缺少页面 {url}')
            continue
        page = pages[url] = Page(output(url))
        fields = page.fields
        for key in ('title', 'description', 'og:title', 'og:type', 'og:image', 'icon'):
            if len(fields[key]) != 1 or not fields[key][0]:
                errors.append(f'{url} 缺少或重复设置 {key}')
        for key in ('title', 'description'):
            for value in fields[key]:
                other = unique.setdefault((key, value), url)
                if other != url:
                    errors.append(f'{url} 与 {other} 的 {key} 重复')
        if fields['canonical'] != [ORIGIN + url] or fields['og:url'] != fields['canonical']:
            errors.append(f'{url} 的 canonical 或 og:url 错误')
        if fields['og:description'] != fields['description']:
            errors.append(f'{url} 的分享描述与页面描述不一致')
        if url != '/' and not any(h.endswith('/edit/main/' + source) for h in page.links):
            errors.append(f'{url} 没有指向 {source} 的编辑链接')
        if fields['robots'] != (['noindex'] if noindex else []):
            errors.append(f'{url} 的 robots 与正文状态不符')
        if noindex:
            continue
        expected.add(ORIGIN + url)
        try:
            graph = json.loads(fields['json'][0])['@graph']
            nodes = {item['@type']: item for item in graph}
            if url == '/':
                valid = nodes['WebSite']['url'] == nodes['Book']['url'] == ORIGIN + '/'
            else:
                kind = 'CollectionPage' if url == '/summary' else 'TechArticle'
                crumbs = nodes['BreadcrumbList']['itemListElement']
                valid = nodes[kind]['url'] == crumbs[-1]['item'] == ORIGIN + url
            if not valid:
                errors.append(f'{url} 的 JSON-LD 网址错误')
        except (ValueError, IndexError, KeyError, TypeError):
            errors.append(f'{url} 的 JSON-LD 缺失或格式错误')

    for url, page in pages.items():
        for href in page.links:
            link = urlsplit(urljoin(ORIGIN + url, href))
            if f'{link.scheme}://{link.netloc}' != ORIGIN:
                continue
            target = pages.get(link.path)
            if not target or (link.fragment and unquote(link.fragment) not in target.ids):
                errors.append(f'{url} 站内链接或锚点失效 {href}')
        for src in page.images.union(page.fields['og:image'], page.fields['icon']):
            asset = urlsplit(urljoin(ORIGIN + url, src))
            if f'{asset.scheme}://{asset.netloc}' == ORIGIN and not (DIST / asset.path[1:]).is_file():
                errors.append(f'{url} 找不到图片 {src}')

    urls = [node.text for node in ET.parse(DIST / 'sitemap.xml').findall('{*}url/{*}loc')]
    if expected != set(urls) or len(urls) != len(expected):
        errors.append(f'Sitemap 有重复或与可收录页面不符 {sorted(expected ^ set(urls))}')
    if f'Sitemap: {ORIGIN}/sitemap.xml' not in (DIST / 'robots.txt').read_text().splitlines():
        errors.append('robots.txt 缺少正确的 Sitemap 地址')
    if Page(DIST / '404.html').fields['robots'] != ['noindex']:
        errors.append('404 页面缺少 noindex')
    redirects = json.loads((ROOT / '.vitepress/redirects.json').read_text())
    for old, new in redirects.items():
        path = DIST / old[1:]
        if old.endswith('/'):
            path /= 'index.html'
        if old == '/SUMMARY.html' and path.exists() and path.samefile(DIST / 'summary.html'):
            path = output(old)
        if new not in pages or not path.is_file():
            errors.append(f'旧址或目标页面不存在 {old} → {new}')
        else:
            redirect = Page(path)
            if (redirect.fields['refresh'] != ['0;url=' + new] or
                    redirect.fields['canonical'] != [ORIGIN + new] or new not in redirect.links):
                errors.append(f'旧址跳转错误 {old} → {new}')

    if errors:
        print('\n'.join(errors), file=sys.stderr)
        return 1
    print(f'已核对 {len(pages)} 个页面，{len(expected)} 个可收录，'
          f'{len(pages) - len(expected)} 个 noindex，{len(redirects)} 个旧址。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
