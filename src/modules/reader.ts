import { marked, Renderer } from 'marked';
import DOMPurify from 'dompurify';
import '../styles/reader.css';
import { resolveWorkspaceAsset } from '../kernel/fsCore';
import { escapeHtml, parseFrontMatter, slugifyHeading } from '../kernel/mdLite';
import type { QmxModule, ReaderHooks } from '../kernel/types';

export function renderFullReaderHtml(markdown: string, hooks: ReaderHooks[]): string {
  const fm = parseFrontMatter(markdown);
  const usedIds = new Set<string>();

  let pipe = { markdown: fm.body, blocks: [] as string[] };
  for (const h of hooks) {
    if (h.preprocessMarkdown) pipe = h.preprocessMarkdown(pipe);
  }

  const renderer = new Renderer();
  renderer.heading = ({ tokens, depth }) => {
    const inner = renderer.parser.parseInline(tokens);
    const plain = inner.replace(/<[^>]+>/g, '');
    const id = slugifyHeading(plain, usedIds);
    return `<h${depth} id="${escapeHtml(id)}">${inner}</h${depth}>\n`;
  };

  renderer.code = ({ text, lang }) => {
    const language = (lang || '').trim().split(/\s+/)[0].toLowerCase();
    let rendered: string | null = null;
    for (const h of hooks) {
      if (h.highlightCode) {
        rendered = h.highlightCode(text, language);
        if (rendered !== null) break;
      }
    }
    const content = rendered ?? escapeHtml(text);
    const badge = language ? `<span class="qmx-code-lang">${escapeHtml(language)}</span>` : '';
    return `<div class="qmx-code-wrap"><div class="qmx-code-bar">${badge}<button type="button" class="qmx-code-copy" data-copy-code>复制</button></div><pre><code class="hljs">${content}</code></pre></div>\n`;
  };

  renderer.link = ({ href, title, tokens }) => {
    const inner = renderer.parser.parseInline(tokens);
    const ext = /^https?:\/\//i.test(href || '') ? ' target="_blank" rel="noopener noreferrer"' : '';
    const tAttr = title ? ` title="${escapeHtml(title)}"` : '';
    return `<a href="${escapeHtml(href || '#')}"${tAttr}${ext}>${inner}</a>`;
  };

  let rawHtml = marked.parse(pipe.markdown, { gfm: true, breaks: false, renderer }) as string;
  rawHtml = rawHtml.replace(/\uE002BLOCK(\d+)\uE003/g, (_, i: string) => pipe.blocks[Number(i)] || '');

  let taskIdx = 0;
  rawHtml = rawHtml.replace(/<input([^>]*type="checkbox"[^>]*)>/gi, (tag) => {
    const clean = tag.replace(/\sdisabled=""|\sdisabled/gi, '');
    return clean.replace('<input', `<input data-task-index="${taskIdx++}"`);
  });

  let fmCard = '';
  const entries = Object.entries(fm.data);
  if (entries.length > 0) {
    const title = fm.data.title;
    const chips = entries
      .filter(([k]) => k !== 'title' && k !== 'summary')
      .map(([k, v]) => `<span class="qmx-fm-chip"><em>${escapeHtml(k)}</em>${escapeHtml(v)}</span>`)
      .join('');
    fmCard = `<header class="qmx-fm-card">${
      title ? `<h1 class="qmx-fm-title">${escapeHtml(title)}</h1>` : ''
    }${fm.data.summary ? `<p class="qmx-fm-summary">${escapeHtml(fm.data.summary)}</p>` : ''}${
      chips ? `<div class="qmx-fm-chips">${chips}</div>` : ''
    }</header>\n`;
  }

  return DOMPurify.sanitize(fmCard + rawHtml, {
    ADD_ATTR: ['target', 'rel', 'data-task-index', 'data-copy-code', 'aria-hidden'],
    ADD_TAGS: [
      'semantics', 'annotation', 'mrow', 'mi', 'mo', 'mn', 'msup', 'msub',
      'mfrac', 'msqrt', 'mover', 'munder', 'mtable', 'mtr', 'mtd', 'mspace', 'mtext'
    ]
  });
}

const readerModule: QmxModule = {
  manifest: {
    id: 'reader',
    name: '纯净阅读模式',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '一键切入书籍级无干扰精读视图（Ctrl+E），支持代码块复制与交互勾选任务同步回源码。',
    category: 'reading',
    weightHint: '懒加载 marked + DOMPurify'
  },
  setup(ctx) {
    const modeBtn = document.createElement('button');
    modeBtn.type = 'button';
    modeBtn.className = 'qmx-mode-btn';
    modeBtn.dataset.stageView = 'reader';
    modeBtn.setAttribute('role', 'tab');
    modeBtn.setAttribute('aria-selected', 'false');
    modeBtn.textContent = '阅读';
    modeBtn.addEventListener('click', () => ctx.setActiveView('reader'));

    ctx.registerSlot('topCenter', modeBtn, 20);

    let proseEl: HTMLElement | null = null;

    const paint = (md: string) => {
      if (!proseEl) return;
      const hooks = ctx.getReaderHooks();
      proseEl.innerHTML = renderFullReaderHtml(md, hooks);

      const wsRoot = ctx.getWorkspaceRoot();
      if (wsRoot) {
        proseEl.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
          const src = img.getAttribute('src') || '';
          if (src && !/^(https?:|data:|blob:)/i.test(src)) {
            resolveWorkspaceAsset(src, wsRoot).then((url) => {
              if (url) img.src = url;
            });
          }
        });
      }

      proseEl.querySelectorAll<HTMLButtonElement>('[data-copy-code]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const code = btn.closest('.qmx-code-wrap')?.querySelector('pre code')?.textContent || '';
          try {
            await navigator.clipboard.writeText(code);
            btn.textContent = '已复制';
            setTimeout(() => (btn.textContent = '复制'), 1300);
          } catch {
            ctx.toast('复制失败，请手动选中复制');
          }
        });
      });

      proseEl.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-task-index]').forEach((box) => {
        box.addEventListener('change', () => {
          const idx = Number(box.dataset.taskIndex);
          let seen = 0;
          const cur = ctx.getMarkdown();
          const next = cur.replace(/^(\s*[-*+]\s+)\[([ xX])\]/gm, (m, p1: string) =>
            seen++ === idx ? `${p1}[${box.checked ? 'x' : ' '}]` : m
          );
          if (next !== cur) {
            ctx.setMarkdown(next, { markDirty: true });
          }
        });
      });

      for (const h of hooks) h.postRenderDom?.(proseEl);
    };

    ctx.registerStageView({
      id: 'reader',
      title: '纯净阅读',
      shortcut: 'Ctrl+E',
      mount(container) {
        const host = document.createElement('div');
        host.className = 'qmx-reader-host';
        proseEl = document.createElement('article');
        proseEl.className = 'qmx-reader-prose';
        host.appendChild(proseEl);
        container.appendChild(host);
        paint(ctx.getMarkdown());
        return () => {
          proseEl = null;
        };
      },
      onMarkdownChange: paint,
      onJumpToHeading(headingId) {
        const target = proseEl?.querySelector(`[id="${CSS.escape(headingId)}"]`) as HTMLElement | null;
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    ctx.registerShortcut('mod+e', () => {
      ctx.setActiveView(ctx.getActiveView() === 'reader' ? 'live' : 'reader');
    });

    ctx.registerCommand({
      id: 'mod-reader:toggle',
      title: '切换纯净阅读模式',
      shortcut: 'Ctrl+E',
      run: () => ctx.setActiveView(ctx.getActiveView() === 'reader' ? 'live' : 'reader')
    });
  }
};

export default readerModule;
