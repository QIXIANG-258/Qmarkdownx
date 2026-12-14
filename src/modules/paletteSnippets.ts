import { escapeHtml } from '../kernel/mdLite';
import type { QmxCommand, QmxModule, QmxSnippet } from '../kernel/types';

const ICON_CMD = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/></svg>';

const paletteSnippetsModule: QmxModule = {
  manifest: {
    id: 'palette-snippets',
    name: '命令面板与模板片段',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '提供 Ctrl+K 模糊搜索命令面板与自定义 Markdown 模板片段管理。',
    category: 'writing',
    weightHint: '零依赖 ~4 KB'
  },
  setup(ctx) {
    let customSnippets = ctx.storage.get<QmxSnippet[]>('customSnippets', []);
    let selIdx = 0;

    // Built-in general snippets
    ctx.registerSnippet({
      id: 'mod-ps:article-fm',
      name: '标准文章 Front-Matter',
      description: '通用静态博客文章头部字段',
      builtin: true,
      content: `---\ntitle: 未命名文章\ndate: ${new Date().toISOString().slice(0, 10)}\ntags: 随笔\n---\n\n# 未命名文章\n\n`
    });
    ctx.registerSnippet({
      id: 'mod-ps:callout',
      name: '强调提示引用块',
      description: '带加粗小标题的引用段',
      builtin: true,
      content: '> **要点提示**\n> 在这里补充需要注意的细节或参考信息。\n'
    });

    const overlay = document.createElement('div');
    overlay.innerHTML = `
      <div class="qmx-palette-backdrop" data-p-bg>
        <div class="qmx-palette" role="dialog" aria-label="命令面板">
          <input type="text" class="qmx-palette-input" data-p-inp placeholder="搜索命令、已安装模块功能或模板片段…" autocomplete="off" />
          <div class="qmx-palette-list" data-p-list></div>
          <div class="qmx-palette-foot">
            <span>↑↓ 选择 · Enter 执行 · Esc 关闭</span>
            <button type="button" class="qmx-link-btn" data-add-snp>+ 新建自定义片段</button>
          </div>
        </div>
      </div>
    `;
    ctx.registerSlot('overlay', overlay, 40);

    const bg = overlay.querySelector('[data-p-bg]') as HTMLElement;
    const inp = overlay.querySelector('[data-p-inp]') as HTMLInputElement;
    const list = overlay.querySelector('[data-p-list]') as HTMLElement;

    const collectAll = (): QmxCommand[] => {
      const cmds = ctx.getCommands();
      const allSnps = [...ctx.getSnippets(), ...customSnippets];
      const snpCmds: QmxCommand[] = allSnps.map((s) => ({
        id: `insert-snp:${s.id}`,
        title: `插入模板：${s.name}`,
        subtitle: s.description,
        run: () => {
          if (ctx.getActiveView() !== 'live' && ctx.getActiveView() !== 'source') ctx.setActiveView('live');
          ctx.insertText(s.content);
          ctx.toast(`已插入：${s.name}`);
        }
      }));
      return [...cmds, ...snpCmds];
    };

    const renderList = (q: string): QmxCommand[] => {
      const term = q.trim().toLowerCase();
      const filtered = collectAll().filter(
        (c) => !term || c.title.toLowerCase().includes(term) || (c.subtitle || '').toLowerCase().includes(term)
      );
      if (selIdx >= filtered.length) selIdx = 0;
      list.innerHTML = '';
      if (!filtered.length) {
        list.innerHTML = '<div class="qmx-empty-hint">未找到匹配命令</div>';
        return [];
      }
      filtered.forEach((c, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qmx-palette-item' + (idx === selIdx ? ' is-selected' : '');
        btn.innerHTML = `
          <div>
            <div class="qmx-palette-title">${escapeHtml(c.title)}</div>
            ${c.subtitle ? `<div class="qmx-palette-sub">${escapeHtml(c.subtitle)}</div>` : ''}
          </div>
          ${c.shortcut ? `<span class="qmx-kbd">${escapeHtml(c.shortcut)}</span>` : ''}
        `;
        btn.addEventListener('click', () => {
          close();
          c.run();
        });
        list.appendChild(btn);
      });
      return filtered;
    };

    const open = () => {
      bg.classList.add('is-open');
      inp.value = '';
      selIdx = 0;
      renderList('');
      inp.focus();
    };
    const close = () => bg.classList.remove('is-open');

    bg.addEventListener('click', (e) => {
      if (e.target === bg) close();
    });
    inp.addEventListener('input', () => {
      selIdx = 0;
      renderList(inp.value);
    });
    inp.addEventListener('keydown', (e) => {
      const items = renderList(inp.value);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selIdx = (selIdx + 1) % Math.max(1, items.length);
        renderList(inp.value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selIdx = (selIdx - 1 + Math.max(1, items.length)) % Math.max(1, items.length);
        renderList(inp.value);
      } else if (e.key === 'Enter' && items[selIdx]) {
        e.preventDefault();
        const cmd = items[selIdx];
        close();
        cmd.run();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });

    overlay.querySelector('[data-add-snp]')?.addEventListener('click', () => {
      close();
      const name = window.prompt('输入新片段名称：');
      if (!name?.trim()) return;
      const content = window.prompt('输入要插入的 Markdown 内容：', '');
      if (content === null) return;
      customSnippets = [
        ...customSnippets,
        { id: `u-${Date.now()}`, name: name.trim(), description: '用户自定义片段', content }
      ];
      ctx.storage.set('customSnippets', customSnippets);
      ctx.toast(`已保存片段「${name.trim()}」，按 Ctrl+K 即可插入`);
    });

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qmx-icon-btn';
    btn.title = '命令面板 (Ctrl+K)';
    btn.setAttribute('aria-label', '命令面板');
    btn.innerHTML = ICON_CMD;
    btn.addEventListener('click', open);
    ctx.registerSlot('topRight', btn, 5);
    ctx.registerShortcut('mod+k', () => (bg.classList.contains('is-open') ? close() : open()));
  }
};

export default paletteSnippetsModule;
