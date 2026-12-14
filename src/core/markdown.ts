import { marked, Renderer } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import yaml from 'highlight.js/lib/languages/yaml';
import rust from 'highlight.js/lib/languages/rust';
import markdownLang from 'highlight.js/lib/languages/markdown';
import katex from 'katex';
import type { DocStats, FrontMatterResult, OutlineItem, QmxExportHook, ThemePack } from './types';

hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('rs', rust);
hljs.registerLanguage('markdown', markdownLang);
hljs.registerLanguage('md', markdownLang);

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugifyHeading(text: string, used: Set<string>): string {
  const base =
    text
      .replace(/[`*_~[\]()]/g, '')
      .replace(/[^\w\u4e00-\u9fff-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'section';
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${n++}`;
  }
  used.add(candidate);
  return candidate;
}

export function parseFrontMatter(markdown: string): FrontMatterResult {
  const normalized = markdown.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return { raw: null, data: {}, body: normalized, endLine: 0 };
  }
  let endIdx = -1;
  for (let i = 1; i < Math.min(lines.length, 80); i++) {
    if (lines[i].trim() === '---') {
      endIdx = i;
      break;
    }
  }
  if (endIdx < 1) {
    return { raw: null, data: {}, body: normalized, endLine: 0 };
  }

  const data: Record<string, string> = {};
  for (let i = 1; i < endIdx; i++) {
    const m = lines[i].match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (m) {
      data[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }

  return {
    raw: lines.slice(1, endIdx).join('\n'),
    data,
    body: lines.slice(endIdx + 1).join('\n'),
    endLine: endIdx + 1
  };
}

export function extractOutline(markdown: string): OutlineItem[] {
  const fm = parseFrontMatter(markdown);
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const items: OutlineItem[] = [];
  const used = new Set<string>();
  let inFence = false;

  for (let i = fm.endLine; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (m) {
      const level = m[1].length;
      const text = m[2].replace(/[`*_~]/g, '').trim();
      if (text) {
        items.push({
          level,
          text,
          id: slugifyHeading(text, used),
          line: i + 1
        });
      }
    }
  }
  return items;
}

export function computeDocStats(markdown: string): DocStats {
  const fm = parseFrontMatter(markdown);
  const body = fm.body;
  const cjkMatches = body.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
  const cjkChars = cjkMatches ? cjkMatches.length : 0;
  const withoutCjk = body
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ');
  const latinMatches = withoutCjk.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  const latinWords = latinMatches ? latinMatches.length : 0;
  const words = cjkChars + latinWords;
  const chars = body.replace(/\s/g, '').length;
  const lines = markdown ? markdown.split(/\r?\n/).length : 0;
  const readMinutes = Math.max(1, Math.ceil(words / 360));
  return { words, cjkChars, latinWords, chars, lines, readMinutes };
}

export function renderKatexSafe(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), {
      displayMode,
      throwOnError: false,
      strict: false
    });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

function preprocessMath(md: string): { text: string; blocks: string[] } {
  const blocks: string[] = [];
  // Protect fenced code blocks and inline code first so $ inside code is untouched
  const codePlaceholders: string[] = [];
  let text = md.replace(/(^|\n)(```|~~~)[\s\S]*?\n\2[ \t]*(?=\n|$)/g, (m) => {
    const idx = codePlaceholders.push(m) - 1;
    return `\uE000CODE${idx}\uE001`;
  });
  text = text.replace(/`[^`\n]+`/g, (m) => {
    const idx = codePlaceholders.push(m) - 1;
    return `\uE000CODE${idx}\uE001`;
  });

  // Block math $$...$$
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
    const html = `<div class="qmx-math-block">${renderKatexSafe(expr, true)}</div>`;
    const idx = blocks.push(html) - 1;
    return `\n\n\uE002MATH${idx}\uE003\n\n`;
  });

  // Inline math $...$
  text = text.replace(/(^|[^\\$])\$([^\n$]+?)\$/g, (full, prefix: string, expr: string) => {
    if (/^\s|\s$/.test(expr)) return full;
    const html = `<span class="qmx-math-inline">${renderKatexSafe(expr, false)}</span>`;
    const idx = blocks.push(html) - 1;
    return `${prefix}\uE002MATH${idx}\uE003`;
  });

  // Restore code
  text = text.replace(/\uE000CODE(\d+)\uE001/g, (_, i: string) => codePlaceholders[Number(i)]);
  return { text, blocks };
}

export function renderMarkdownToHtml(markdown: string): {
  html: string;
  frontMatter: FrontMatterResult;
} {
  const fm = parseFrontMatter(markdown);
  const usedIds = new Set<string>();
  const { text: mathProtected, blocks } = preprocessMath(fm.body);

  const renderer = new Renderer();
  renderer.heading = ({ tokens, depth }) => {
    const inner = renderer.parser.parseInline(tokens);
    const plain = inner.replace(/<[^>]+>/g, '');
    const id = slugifyHeading(plain, usedIds);
    return `<h${depth} id="${escapeHtml(id)}">${inner}</h${depth}>\n`;
  };

  renderer.code = ({ text, lang }) => {
    const language = (lang || '').trim().split(/\s+/)[0].toLowerCase();
    let highlighted = '';
    if (language && hljs.getLanguage(language)) {
      highlighted = hljs.highlight(text, { language }).value;
    } else {
      highlighted = escapeHtml(text);
    }
    const badge = language ? `<span class="qmx-code-lang">${escapeHtml(language)}</span>` : '';
    return `<div class="qmx-code-wrap"><div class="qmx-code-bar">${badge}<button type="button" class="qmx-code-copy" data-copy-code>复制</button></div><pre><code class="hljs">${highlighted}</code></pre></div>\n`;
  };

  renderer.link = ({ href, title, tokens }) => {
    const inner = renderer.parser.parseInline(tokens);
    const isExternal = /^https?:\/\//i.test(href || '');
    const attrs = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
    const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return `<a href="${escapeHtml(href || '#')}"${titleAttr}${attrs}>${inner}</a>`;
  };

  let rawHtml = marked.parse(mathProtected, {
    gfm: true,
    breaks: false,
    renderer
  }) as string;

  // Restore rendered KaTeX math blocks
  rawHtml = rawHtml.replace(/\uE002MATH(\d+)\uE003/g, (_, i: string) => blocks[Number(i)]);

  // Attach task-index attributes to checkboxes so Reader mode can toggle them live
  let taskIdx = 0;
  rawHtml = rawHtml.replace(/<input([^>]*type="checkbox"[^>]*)>/gi, (tag) => {
    const clean = tag.replace(/\sdisabled=""|\sdisabled/gi, '');
    return clean.replace('<input', `<input data-task-index="${taskIdx++}"`);
  });

  // Render subtle front-matter metadata card at top if present
  let fmCard = '';
  const entries = Object.entries(fm.data);
  if (entries.length > 0) {
    const title = fm.data.title;
    const metaChips = entries
      .filter(([k]) => k !== 'title' && k !== 'summary')
      .map(([k, v]) => `<span class="qmx-fm-chip"><em>${escapeHtml(k)}</em>${escapeHtml(v)}</span>`)
      .join('');
    fmCard = `<header class="qmx-fm-card">${
      title ? `<h1 class="qmx-fm-title">${escapeHtml(title)}</h1>` : ''
    }${fm.data.summary ? `<p class="qmx-fm-summary">${escapeHtml(fm.data.summary)}</p>` : ''}${
      metaChips ? `<div class="qmx-fm-chips">${metaChips}</div>` : ''
    }</header>\n`;
  }

  const sanitized = DOMPurify.sanitize(fmCard + rawHtml, {
    ADD_ATTR: ['target', 'rel', 'data-task-index', 'data-copy-code', 'aria-hidden'],
    ADD_TAGS: ['semantics', 'annotation', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub', 'mfrac', 'msqrt', 'mover', 'munder', 'mtable', 'mtr', 'mtd', 'mspace', 'mtext']
  });

  return { html: sanitized, frontMatter: fm };
}

export function buildStandaloneHtmlExport(
  title: string,
  markdown: string,
  theme: ThemePack,
  customCss: string,
  hooks: QmxExportHook[]
): string {
  const { html } = renderMarkdownToHtml(markdown);
  let ctx = { title, markdown, html };
  for (const hook of hooks) {
    ctx = hook(ctx);
  }
  const t = theme.tokens;
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(ctx.title)}</title>
<style>
  :root {
    color-scheme: ${theme.isDark ? 'dark' : 'light'};
    --bg: ${t.bg}; --ink: ${t.ink}; --muted: ${t.inkMuted};
    --accent: ${t.accent}; --code: ${t.bgCode}; --border: ${t.border};
    --qbar: ${t.quoteBar}; --qbg: ${t.quoteBg};
  }
  body {
    margin: 0; padding: 48px 24px 72px;
    background: var(--bg); color: var(--ink);
    font: 16px/1.8 "PingFang SC", "Microsoft YaHei UI", system-ui, sans-serif;
  }
  article { max-width: 760px; margin: 0 auto; }
  h1, h2, h3, h4 { line-height: 1.32; margin-top: 1.6em; }
  h1 { font-size: 2em; border-bottom: 1px solid var(--border); padding-bottom: .3em; }
  a { color: var(--accent); }
  code { font-family: "JetBrains Mono", Consolas, monospace; background: var(--code); padding: .15em .4em; border-radius: 4px; font-size: .9em; }
  pre { background: var(--code); padding: 14px 16px; border-radius: 8px; overflow-x: auto; border: 1px solid var(--border); }
  pre code { background: transparent; padding: 0; }
  blockquote { margin: 1.2em 0; padding: .7em 1.1em; border-left: 3px solid var(--qbar); background: var(--qbg); border-radius: 0 6px 6px 0; color: var(--muted); }
  table { width: 100%; border-collapse: collapse; margin: 1.2em 0; }
  th, td { border: 1px solid var(--border); padding: 8px 12px; text-align: left; }
  th { background: var(--code); }
  img { max-width: 100%; border-radius: 8px; }
  .qmx-code-copy { display: none; }
  .qmx-fm-card { margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px dashed var(--border); }
  .qmx-fm-chips { display: flex; flex-wrap: wrap; gap: 8px; font-size: 13px; color: var(--muted); }
  .qmx-fm-chip em { font-style: normal; opacity: .65; margin-right: 4px; }
  ${theme.extraCss || ''}
  ${customCss || ''}
</style>
</head>
<body>
<article>${ctx.html}</article>
</body>
</html>`;
}
