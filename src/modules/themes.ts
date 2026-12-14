import { downloadBlob } from '../kernel/fsCore';
import { escapeHtml } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

interface ThemePack {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  fontBody?: string;
  tokens: Record<string, string>;
  extraCss?: string;
}

const BUILTIN_THEMES: ThemePack[] = [
  {
    id: 'paper',
    name: '素纸 Paper',
    description: '暖白纸面 × 松林绿点缀，长文写作久看不累',
    isDark: false,
    tokens: {
      bg: '#faf8f4', bgSurface: '#f3efe6', bgElevated: '#ffffff', bgCode: '#f1ede4',
      ink: '#1f2421', inkMuted: '#545e58', inkFaint: '#8c9690',
      accent: '#1d5642', accentSoft: 'rgba(29,86,66,0.10)',
      border: 'rgba(31,36,33,0.11)', borderStrong: 'rgba(31,36,33,0.22)',
      selection: 'rgba(29,86,66,0.18)', quoteBar: '#1d5642', quoteBg: 'rgba(29,86,66,0.045)', syntaxMuted: '#9ea8a2'
    }
  },
  {
    id: 'ink-night',
    name: '墨夜 Ink Night',
    description: '低眩光深炭纸面 × 象牙字色，夜间沉浸',
    isDark: true,
    tokens: {
      bg: '#151817', bgSurface: '#1c201e', bgElevated: '#232826', bgCode: '#1e2421',
      ink: '#e7e3da', inkMuted: '#a2aba5', inkFaint: '#6c7570',
      accent: '#6dc4a2', accentSoft: 'rgba(109,196,162,0.14)',
      border: 'rgba(231,227,218,0.10)', borderStrong: 'rgba(231,227,218,0.22)',
      selection: 'rgba(109,196,162,0.24)', quoteBar: '#6dc4a2', quoteBg: 'rgba(109,196,162,0.07)', syntaxMuted: '#5b6660'
    }
  },
  {
    id: 'newsprint',
    name: '报刊 Newsprint',
    description: '古典衬线排版 × 赤陶红标记，书卷气息',
    isDark: false,
    fontBody: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif',
    tokens: {
      bg: '#f4efe6', bgSurface: '#ebe4d6', bgElevated: '#fbf8f2', bgCode: '#e8e0d1',
      ink: '#221e1a', inkMuted: '#5d554d', inkFaint: '#92887d',
      accent: '#b44c2c', accentSoft: 'rgba(180,76,44,0.11)',
      border: 'rgba(34,30,26,0.12)', borderStrong: 'rgba(34,30,26,0.26)',
      selection: 'rgba(180,76,44,0.18)', quoteBar: '#b44c2c', quoteBg: 'rgba(180,76,44,0.05)', syntaxMuted: '#a09588'
    }
  },
  {
    id: 'slate',
    name: '冷灰 Slate',
    description: '极简工作室冷白灰调，代码与技术文档清晰利落',
    isDark: false,
    tokens: {
      bg: '#f7f8fa', bgSurface: '#eef1f5', bgElevated: '#ffffff', bgCode: '#edf0f5',
      ink: '#181c22', inkMuted: '#525c6b', inkFaint: '#8b95a5',
      accent: '#2759a8', accentSoft: 'rgba(39,89,168,0.10)',
      border: 'rgba(24,28,34,0.10)', borderStrong: 'rgba(24,28,34,0.22)',
      selection: 'rgba(39,89,168,0.18)', quoteBar: '#2759a8', quoteBg: 'rgba(39,89,168,0.045)', syntaxMuted: '#98a2b2'
    }
  }
];

const FONTS: Record<string, string> = {
  sans: '"PingFang SC", "Microsoft YaHei UI", "Inter", system-ui, sans-serif',
  serif: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif',
  mono: '"JetBrains Mono", "Cascadia Code", Consolas, monospace'
};

const TOKEN_CSS_MAP: Record<string, string> = {
  bg: '--qmx-bg', bgSurface: '--qmx-bg-surface', bgElevated: '--qmx-bg-elevated', bgCode: '--qmx-bg-code',
  ink: '--qmx-ink', inkMuted: '--qmx-ink-muted', inkFaint: '--qmx-ink-faint',
  accent: '--qmx-accent', accentSoft: '--qmx-accent-soft', border: '--qmx-border',
  borderStrong: '--qmx-border-strong', selection: '--qmx-selection',
  quoteBar: '--qmx-quote-bar', quoteBg: '--qmx-quote-bg', syntaxMuted: '--qmx-syntax-muted'
};

const ICON_PALETTE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="9.5" r="1"/><circle cx="14.5" cy="9.5" r="1"/><circle cx="8.5" cy="14" r="1"/><path d="M15 14.5a1.5 1.5 0 0 0 0 3h1a4 4 0 0 0 3.5-5.5"/></svg>';

const themesModule: QmxModule = {
  manifest: {
    id: 'themes',
    name: '主题与排版定制',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '4 套高质感主题、字号/行高/栏宽微调、JSON 主题包导入导出与实时自定义 CSS。',
    category: 'appearance',
    weightHint: '零依赖 ~5 KB'
  },
  setup(ctx) {
    interface SavedState {
      themeId: string;
      fontPreset: string;
      customFont: string;
      fontSize: number;
      lineHeight: number;
      maxWidth: number;
      customCss: string;
      customThemes: ThemePack[];
    }

    const st: SavedState = ctx.storage.get<SavedState>('state', {
      themeId: 'paper',
      fontPreset: 'sans',
      customFont: '',
      fontSize: 16,
      lineHeight: 1.78,
      maxWidth: 760,
      customCss: '',
      customThemes: []
    });

    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-qmx-theme-css', '1');
    document.head.appendChild(styleEl);

    const allThemes = () => [...BUILTIN_THEMES, ...(st.customThemes || [])];
    const currentTheme = () => allThemes().find((t) => t.id === st.themeId) || BUILTIN_THEMES[0];

    const apply = () => {
      const th = currentTheme();
      const root = document.documentElement;
      root.setAttribute('data-qmx-dark', th.isDark ? '1' : '0');
      for (const [k, cssVar] of Object.entries(TOKEN_CSS_MAP)) {
        if (th.tokens[k]) root.style.setProperty(cssVar, th.tokens[k]);
      }
      const bodyFont =
        st.fontPreset === 'custom' && st.customFont.trim()
          ? `${st.customFont.trim()}, ${FONTS.sans}`
          : st.fontPreset === 'sans' && th.fontBody
            ? th.fontBody
            : FONTS[st.fontPreset] || FONTS.sans;
      root.style.setProperty('--qmx-font-body', bodyFont);
      root.style.setProperty('--qmx-font-heading', bodyFont);
      root.style.setProperty('--qmx-font-size', `${st.fontSize}px`);
      root.style.setProperty('--qmx-line-height', String(st.lineHeight));
      root.style.setProperty('--qmx-max-width', `${st.maxWidth}px`);
      styleEl.textContent = [th.extraCss || '', st.customCss || ''].filter(Boolean).join('\n\n');
      ctx.storage.set('state', st);
      ctx.emit('theme:change', { isDark: th.isDark, themeId: th.id });
    };

    apply();

    // Drawer overlay managed solely by this module
    const overlay = document.createElement('div');
    overlay.innerHTML = `
      <div class="qmx-drawer-backdrop" data-td-bg></div>
      <aside class="qmx-drawer" data-td-panel aria-label="主题与排版定制">
        <div class="qmx-drawer-head">
          <h2>主题与排版定制</h2>
          <button type="button" class="qmx-icon-btn" data-td-close aria-label="关闭">×</button>
        </div>
        <div class="qmx-drawer-body" data-td-body></div>
      </aside>
    `;
    ctx.registerSlot('overlay', overlay, 20);

    const bg = overlay.querySelector('[data-td-bg]') as HTMLElement;
    const panel = overlay.querySelector('[data-td-panel]') as HTMLElement;
    const body = overlay.querySelector('[data-td-body]') as HTMLElement;

    const setOpen = (open: boolean) => {
      bg.classList.toggle('is-open', open);
      panel.classList.toggle('is-open', open);
      if (open) renderPanel();
    };
    bg.addEventListener('click', () => setOpen(false));
    overlay.querySelector('[data-td-close]')?.addEventListener('click', () => setOpen(false));

    const renderPanel = () => {
      body.innerHTML = `
        <div class="qmx-field">
          <div class="qmx-field-row">
            <label>主题预设（支持 JSON 导入/导出）</label>
            <div class="qmx-row-gap">
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-exp>导出</button>
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-imp>导入</button>
            </div>
          </div>
          <div class="qmx-theme-grid" data-grid></div>
        </div>
        <div class="qmx-field">
          <label>正文字体</label>
          <select class="qmx-select" data-font>
            <option value="sans" ${st.fontPreset === 'sans' ? 'selected' : ''}>现代无衬线</option>
            <option value="serif" ${st.fontPreset === 'serif' ? 'selected' : ''}>经典书籍衬线</option>
            <option value="mono" ${st.fontPreset === 'mono' ? 'selected' : ''}>等宽技术风</option>
            <option value="custom" ${st.fontPreset === 'custom' ? 'selected' : ''}>自定义本机字体…</option>
          </select>
          <input class="qmx-input" data-cfont placeholder='如 "LXGW WenKai"' value="${escapeHtml(st.customFont)}" ${st.fontPreset === 'custom' ? '' : 'hidden'} />
        </div>
        <div class="qmx-field">
          <div class="qmx-field-row"><label>字号</label><span class="qmx-val-badge" data-vfs>${st.fontSize}px</span></div>
          <input type="range" class="qmx-range" data-rfs min="14" max="22" step="1" value="${st.fontSize}" />
        </div>
        <div class="qmx-field">
          <div class="qmx-field-row"><label>行高</label><span class="qmx-val-badge" data-vlh>${st.lineHeight}</span></div>
          <input type="range" class="qmx-range" data-rlh min="1.45" max="2.15" step="0.05" value="${st.lineHeight}" />
        </div>
        <div class="qmx-field">
          <div class="qmx-field-row"><label>正文栏宽</label><span class="qmx-val-badge" data-vmw>${st.maxWidth}px</span></div>
          <input type="range" class="qmx-range" data-rmw min="600" max="980" step="20" value="${st.maxWidth}" />
        </div>
        <div class="qmx-field">
          <div class="qmx-field-row">
            <label>实时自定义 CSS</label>
            <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-clear-css>清空</button>
          </div>
          <textarea class="qmx-textarea" data-css spellcheck="false" placeholder=":root { --qmx-accent: #9e472a; }">${escapeHtml(st.customCss)}</textarea>
        </div>
      `;

      const grid = body.querySelector('[data-grid]')!;
      for (const th of allThemes()) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'qmx-theme-card' + (th.id === st.themeId ? ' is-active' : '');
        card.innerHTML = `
          <div class="qmx-swatch-row">
            <span class="qmx-swatch" style="background:${th.tokens.bg}"></span>
            <span class="qmx-swatch" style="background:${th.tokens.ink}"></span>
            <span class="qmx-swatch" style="background:${th.tokens.accent}"></span>
          </div>
          <div class="qmx-theme-name">${escapeHtml(th.name)}</div>
          <div class="qmx-theme-desc">${escapeHtml(th.description)}</div>
        `;
        card.addEventListener('click', () => {
          st.themeId = th.id;
          apply();
          renderPanel();
        });
        grid.appendChild(card);
      }

      body.querySelector('[data-exp]')?.addEventListener('click', () => {
        const cur = currentTheme();
        downloadBlob(JSON.stringify(cur, null, 2), `qmarkdownx-theme-${cur.id}.json`, 'application/json');
        ctx.toast(`已导出主题包：${cur.name}`);
      });
      body.querySelector('[data-imp]')?.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.json,application/json';
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return;
          try {
            const p = JSON.parse(await f.text()) as ThemePack;
            if (!p?.id || !p?.name || !p?.tokens?.bg || !p?.tokens?.ink) throw new Error('字段不完整');
            st.customThemes = [...(st.customThemes || []).filter((x) => x.id !== p.id), p];
            st.themeId = p.id;
            apply();
            renderPanel();
            ctx.toast(`已导入并启用主题：${p.name}`);
          } catch {
            ctx.toast('主题 JSON 格式无效');
          }
        };
        inp.click();
      });

      const sel = body.querySelector('[data-font]') as HTMLSelectElement;
      const cf = body.querySelector('[data-cfont]') as HTMLInputElement;
      sel.addEventListener('change', () => {
        st.fontPreset = sel.value;
        cf.hidden = sel.value !== 'custom';
        apply();
      });
      cf.addEventListener('input', () => {
        st.customFont = cf.value;
        apply();
      });

      const bind = (sSel: string, vSel: string, suf: string, fn: (v: number) => void) => {
        const r = body.querySelector(sSel) as HTMLInputElement;
        const v = body.querySelector(vSel) as HTMLElement;
        r.addEventListener('input', () => {
          const n = Number(r.value);
          v.textContent = `${n}${suf}`;
          fn(n);
          apply();
        });
      };
      bind('[data-rfs]', '[data-vfs]', 'px', (n) => (st.fontSize = n));
      bind('[data-rlh]', '[data-vlh]', '', (n) => (st.lineHeight = n));
      bind('[data-rmw]', '[data-vmw]', 'px', (n) => (st.maxWidth = n));

      const cssEl = body.querySelector('[data-css]') as HTMLTextAreaElement;
      cssEl.addEventListener('input', () => {
        st.customCss = cssEl.value;
        apply();
      });
      body.querySelector('[data-clear-css]')?.addEventListener('click', () => {
        st.customCss = '';
        cssEl.value = '';
        apply();
        ctx.toast('已清空自定义 CSS');
      });
    };

    const topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'qmx-icon-btn';
    topBtn.title = '主题与排版定制';
    topBtn.setAttribute('aria-label', '主题与排版定制');
    topBtn.innerHTML = ICON_PALETTE;
    topBtn.addEventListener('click', () => setOpen(true));
    ctx.registerSlot('topRight', topBtn, 10);

    for (const th of BUILTIN_THEMES) {
      ctx.registerCommand({
        id: `mod-themes:use-${th.id}`,
        title: `切换主题：${th.name}`,
        subtitle: th.description,
        run: () => {
          st.themeId = th.id;
          apply();
          ctx.toast(`已切换主题：${th.name}`);
        }
      });
    }
    ctx.registerCommand({
      id: 'mod-themes:open',
      title: '打开主题与自定义 CSS 面板',
      run: () => setOpen(true)
    });

    // Clean unmount: restore pure default Paper tokens cleanly!
    return () => {
      styleEl.remove();
      const root = document.documentElement;
      root.removeAttribute('data-qmx-dark');
      for (const cssVar of Object.values(TOKEN_CSS_MAP)) root.style.removeProperty(cssVar);
      root.style.removeProperty('--qmx-font-body');
      root.style.removeProperty('--qmx-font-heading');
      root.style.removeProperty('--qmx-font-size');
      root.style.removeProperty('--qmx-line-height');
      root.style.removeProperty('--qmx-max-width');
    };
  }
};

export default themesModule;
