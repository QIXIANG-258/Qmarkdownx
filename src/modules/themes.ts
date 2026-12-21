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

interface BgConfig {
  mode: 'none' | 'preset' | 'custom';
  presetId: string;
  src: string;
  wash: number;
  blur: number;
  fit: 'cover' | 'contain' | 'tile';
  paperCard: boolean;
}

interface SavedState {
  themeId: string;
  fontPreset: string;
  monoPreset: string;
  customFont: string;
  fontSize: number;
  lineHeight: number;
  maxWidth: number;
  customCss: string;
  customThemes: ThemePack[];
  bg: BgConfig;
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

const CJK_FALLBACK = '"PingFang SC", "Hiragino Sans GB", "Segoe UI", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif';
const MONO_CJK_FALLBACK = 'Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", monospace';

const BODY_FONTS: Record<string, { label: string; hint: string; stack: string }> = {
  maple: {
    label: 'Maple Mono 混排（默认）',
    hint: '温润圆角开源等宽 × 中文清晰无衬线',
    stack: `"Maple Mono", ${CJK_FALLBACK}`
  },
  jetbrains: {
    label: 'JetBrains Mono 混排',
    hint: '硬朗精准的开发者排版气质',
    stack: `"JetBrains Mono", ${CJK_FALLBACK}`
  },
  geist: {
    label: 'Geist Mono 混排',
    hint: '现代几何极简风，数字与英文利落克制',
    stack: `"Geist Mono", ${CJK_FALLBACK}`
  },
  iosevka: {
    label: 'Iosevka 混排',
    hint: '修长紧凑高密度，适合技术笔记与代码文档',
    stack: `"Iosevka", ${CJK_FALLBACK}`
  },
  sans: {
    label: '现代无衬线（系统原生）',
    hint: '纯净中文无衬线阅读观感',
    stack: CJK_FALLBACK
  },
  serif: {
    label: '经典书籍衬线',
    hint: '长篇随笔与书稿风格',
    stack: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif'
  }
};

const MONO_FONTS: Record<string, { label: string; stack: string }> = {
  maple: { label: 'Maple Mono（默认）', stack: `"Maple Mono", ${MONO_CJK_FALLBACK}` },
  jetbrains: { label: 'JetBrains Mono', stack: `"JetBrains Mono", ${MONO_CJK_FALLBACK}` },
  geist: { label: 'Geist Mono', stack: `"Geist Mono", ${MONO_CJK_FALLBACK}` },
  iosevka: { label: 'Iosevka', stack: `"Iosevka", ${MONO_CJK_FALLBACK}` },
  system: { label: '系统默认等宽', stack: `ui-monospace, SFMono-Regular, ${MONO_CJK_FALLBACK}` }
};

interface BgPreset {
  id: string;
  label: string;
  fit: 'cover' | 'tile';
  defaultWash: number;
  defaultBlur: number;
  cssImage: string;
  swatchStyle: string;
}

const DOT_SVG = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="2" cy="2" r="1.2" fill="#7a847e" fill-opacity="0.34"/></svg>'
);
const GRID_SVG = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><path d="M28 0H0V28" fill="none" stroke="#7a847e" stroke-opacity="0.24" stroke-width="1"/></svg>'
);

const BG_PRESETS: BgPreset[] = [
  {
    id: 'none',
    label: '纯色底面',
    fit: 'cover',
    defaultWash: 1,
    defaultBlur: 0,
    cssImage: 'none',
    swatchStyle: 'background: var(--qmx-bg);'
  },
  {
    id: 'dot-paper',
    label: '手账点阵',
    fit: 'tile',
    defaultWash: 0.32,
    defaultBlur: 0,
    cssImage: `url("data:image/svg+xml,${DOT_SVG}")`,
    swatchStyle: `background-color: var(--qmx-bg); background-image: url("data:image/svg+xml,${DOT_SVG}"); background-size: 14px 14px;`
  },
  {
    id: 'fine-grid',
    label: '方格稿纸',
    fit: 'tile',
    defaultWash: 0.35,
    defaultBlur: 0,
    cssImage: `url("data:image/svg+xml,${GRID_SVG}")`,
    swatchStyle: `background-color: var(--qmx-bg); background-image: url("data:image/svg+xml,${GRID_SVG}"); background-size: 16px 16px;`
  },
  {
    id: 'mist-wash',
    label: '柔光晕染',
    fit: 'cover',
    defaultWash: 0.42,
    defaultBlur: 0,
    cssImage:
      'radial-gradient(62% 52% at 14% 12%, rgba(45, 122, 95, 0.28), transparent 70%), radial-gradient(56% 50% at 88% 82%, rgba(196, 134, 82, 0.24), transparent 72%), linear-gradient(135deg, rgba(120, 146, 138, 0.16), rgba(182, 160, 134, 0.12))',
    swatchStyle:
      'background: radial-gradient(circle at 22% 24%, rgba(45,122,95,0.42), transparent 65%), radial-gradient(circle at 80% 78%, rgba(196,134,82,0.38), transparent 65%), var(--qmx-bg);'
  }
];

const TOKEN_CSS_MAP: Record<string, string> = {
  bg: '--qmx-bg', bgSurface: '--qmx-bg-surface', bgElevated: '--qmx-bg-elevated', bgCode: '--qmx-bg-code',
  ink: '--qmx-ink', inkMuted: '--qmx-ink-muted', inkFaint: '--qmx-ink-faint',
  accent: '--qmx-accent', accentSoft: '--qmx-accent-soft', border: '--qmx-border',
  borderStrong: '--qmx-border-strong', selection: '--qmx-selection',
  quoteBar: '--qmx-quote-bar', quoteBg: '--qmx-quote-bg', syntaxMuted: '--qmx-syntax-muted'
};

const ICON_PALETTE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="9.5" cy="9.5" r="1"/><circle cx="14.5" cy="9.5" r="1"/><circle cx="8.5" cy="14" r="1"/><path d="M15 14.5a1.5 1.5 0 0 0 0 3h1a4 4 0 0 0 3.5-5.5"/></svg>';
const ICON_CLOSE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

const DEFAULT_BG: BgConfig = {
  mode: 'none',
  presetId: 'none',
  src: '',
  wash: 0.76,
  blur: 4,
  fit: 'cover',
  paperCard: true
};

/** Compress uploaded local image cleanly to WebP (max 1920px) so it fits safely in localStorage. */
async function compressImageToDataUrl(file: File): Promise<string> {
  const objUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('无法解码图片文件'));
      el.src = objUrl;
    });
    const maxEdge = 1920;
    const scale = Math.min(1, maxEdge / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) throw new Error('浏览器不支持 Canvas 压缩');
    ctx2d.drawImage(img, 0, 0, w, h);

    // Prefer WebP for crisp small payload (~120-350 KB), fallback JPEG
    let dataUrl = canvas.toDataURL('image/webp', 0.82);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    }
    if (dataUrl.length > 2_400_000) {
      dataUrl = canvas.toDataURL('image/webp', 0.65);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

function escapeCssUrl(src: string): string {
  return src.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n|\r/g, '');
}

const themesModule: QmxModule = {
  manifest: {
    id: 'themes',
    name: '主题、背景与字体',
    version: '1.2.0',
    author: 'Qmarkdownx Core',
    description: '4 套纯色主题与自定义背景图自由叠色组合，内置 Maple / JetBrains / Geist / Iosevka 开源字体、排版滑块与自定义 CSS。',
    category: 'appearance',
    weightHint: '零依赖 ~7 KB'
  },
  setup(ctx) {
    const saved = ctx.storage.get<Partial<SavedState>>('state', {});
    const st: SavedState = {
      themeId: saved.themeId || 'paper',
      fontPreset: saved.fontPreset || 'maple',
      monoPreset: saved.monoPreset || 'maple',
      customFont: saved.customFont || '',
      fontSize: saved.fontSize ?? 16,
      lineHeight: saved.lineHeight ?? 1.78,
      maxWidth: saved.maxWidth ?? 760,
      customCss: saved.customCss || '',
      customThemes: saved.customThemes || [],
      bg: { ...DEFAULT_BG, ...(saved.bg || {}) }
    };
    // Migrate legacy 'mono' body preset smoothly to 'maple'
    if (st.fontPreset === 'mono') st.fontPreset = 'jetbrains';

    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-qmx-theme-css', '1');
    document.head.appendChild(styleEl);

    const allThemes = () => [...BUILTIN_THEMES, ...(st.customThemes || [])];
    const currentTheme = () => allThemes().find((t) => t.id === st.themeId) || BUILTIN_THEMES[0];

    const persist = () => {
      try {
        ctx.storage.set('state', st);
      } catch {
        ctx.toast('图片体积超出本地存储限额，建议改用图片 URL 或更小尺寸图片');
      }
    };

    const apply = () => {
      const th = currentTheme();
      const root = document.documentElement;
      root.setAttribute('data-qmx-dark', th.isDark ? '1' : '0');
      for (const [k, cssVar] of Object.entries(TOKEN_CSS_MAP)) {
        if (th.tokens[k]) root.style.setProperty(cssVar, th.tokens[k]);
      }

      const bodyFont =
        st.fontPreset === 'custom' && st.customFont.trim()
          ? `${st.customFont.trim()}, ${CJK_FALLBACK}`
          : st.fontPreset === 'sans' && th.fontBody
            ? th.fontBody
            : BODY_FONTS[st.fontPreset]?.stack || BODY_FONTS.maple.stack;

      const monoFont = MONO_FONTS[st.monoPreset]?.stack || MONO_FONTS.maple.stack;

      root.style.setProperty('--qmx-font-body', bodyFont);
      root.style.setProperty(
        '--qmx-font-heading',
        st.fontPreset === 'serif' || (st.fontPreset === 'sans' && th.fontBody) ? bodyFont : `${CJK_FALLBACK}`
      );
      root.style.setProperty('--qmx-font-mono', monoFont);
      root.style.setProperty('--qmx-font-size', `${st.fontSize}px`);
      root.style.setProperty('--qmx-line-height', String(st.lineHeight));
      root.style.setProperty('--qmx-max-width', `${st.maxWidth}px`);

      // Background Image × Solid Theme composition
      const hasCustom = st.bg.mode === 'custom' && Boolean(st.bg.src.trim());
      const preset = st.bg.mode === 'preset' ? BG_PRESETS.find((p) => p.id === st.bg.presetId && p.id !== 'none') : undefined;
      const activeBg = hasCustom || Boolean(preset);

      if (activeBg) {
        const bgImageVal = hasCustom ? `url("${escapeCssUrl(st.bg.src.trim())}")` : preset!.cssImage;
        const fit = hasCustom ? st.bg.fit : preset!.fit;
        root.setAttribute('data-qmx-has-bg', '1');
        root.setAttribute('data-qmx-paper-card', st.bg.paperCard ? '1' : '0');
        root.style.setProperty('--qmx-bg-image', bgImageVal);
        root.style.setProperty('--qmx-bg-wash', String(st.bg.wash));
        root.style.setProperty('--qmx-bg-blur', `${hasCustom ? st.bg.blur : 0}px`);
        root.style.setProperty('--qmx-bg-size', fit === 'tile' ? 'auto' : fit);
        root.style.setProperty('--qmx-bg-repeat', fit === 'tile' ? 'repeat' : 'no-repeat');
      } else {
        root.removeAttribute('data-qmx-has-bg');
        root.removeAttribute('data-qmx-paper-card');
        root.style.setProperty('--qmx-bg-image', 'none');
        root.style.setProperty('--qmx-bg-wash', '1');
        root.style.setProperty('--qmx-bg-blur', '0px');
      }

      styleEl.textContent = [th.extraCss || '', st.customCss || ''].filter(Boolean).join('\n\n');
      persist();
      ctx.emit('theme:change', { isDark: th.isDark, themeId: th.id });
    };

    apply();

    // Drawer overlay managed solely by this module
    const overlay = document.createElement('div');
    overlay.innerHTML = `
      <div class="qmx-drawer-backdrop" data-td-bg></div>
      <aside class="qmx-drawer" data-td-panel aria-label="主题、背景与字体定制">
        <div class="qmx-drawer-head">
          <div>
            <h2>主题、背景与字体</h2>
            <div class="qmx-drawer-sub">纯色主题可与自定义背景图自由叠色搭配</div>
          </div>
          <button type="button" class="qmx-icon-btn qmx-drawer-close" data-td-close aria-label="关闭" title="关闭 (Esc)">${ICON_CLOSE}</button>
        </div>
        <div class="qmx-drawer-body" data-td-body></div>
      </aside>
    `;
    ctx.registerSlot('overlay', overlay, 20);

    const bg = overlay.querySelector('[data-td-bg]') as HTMLElement;
    const panel = overlay.querySelector('[data-td-panel]') as HTMLElement;
    const body = overlay.querySelector('[data-td-body]') as HTMLElement;

    let panelOpen = false;
    const setOpen = (open: boolean) => {
      panelOpen = open;
      bg.classList.toggle('is-open', open);
      panel.classList.toggle('is-open', open);
      if (open) renderPanel();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelOpen) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    bg.addEventListener('click', () => setOpen(false));
    overlay.querySelector('[data-td-close]')?.addEventListener('click', () => setOpen(false));

    const renderPanel = () => {
      const hasCustomImg = st.bg.mode === 'custom' && Boolean(st.bg.src.trim());
      const hasAnyBg = hasCustomImg || (st.bg.mode === 'preset' && st.bg.presetId !== 'none');

      body.innerHTML = `
        <div class="qmx-field">
          <div class="qmx-field-row">
            <label>纯色主题底盘（可与背景图组合）</label>
            <div class="qmx-row-gap">
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-exp>导出</button>
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-imp>导入</button>
            </div>
          </div>
          <div class="qmx-theme-grid" data-grid></div>
        </div>

        <div class="qmx-field qmx-bg-panel">
          <div class="qmx-field-row">
            <label>背景图层与纯色融合</label>
            ${hasAnyBg ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-bg-clear>恢复纯色</button>' : '<span class="qmx-val-badge">当前纯色</span>'}
          </div>

          <div class="qmx-bg-preset-row" data-bg-presets>
            ${BG_PRESETS.map((p) => {
              const active =
                (p.id === 'none' && st.bg.mode === 'none') ||
                (st.bg.mode === 'preset' && st.bg.presetId === p.id);
              return `
                <button type="button" class="qmx-bg-chip${active ? ' is-active' : ''}" data-bg-preset="${p.id}">
                  <span class="qmx-bg-chip-thumb" style="${p.swatchStyle}"></span>
                  <span>${escapeHtml(p.label)}</span>
                </button>
              `;
            }).join('')}
          </div>

          <div class="qmx-row-gap" style="margin-top:4px;">
            <button type="button" class="qmx-btn qmx-btn-outline" style="flex:1;" data-bg-upload>上传本地图片</button>
            <input type="url" class="qmx-input" style="flex:1.5;" data-bg-url placeholder="或粘贴 https:// 图片直链" value="${hasCustomImg && !st.bg.src.startsWith('data:') ? escapeHtml(st.bg.src) : ''}" />
            <button type="button" class="qmx-btn qmx-btn-outline" data-bg-apply-url>应用</button>
          </div>

          ${
            hasCustomImg
              ? `<div class="qmx-bg-preview">
                  <img src="${escapeHtml(st.bg.src)}" alt="当前背景预览" />
                  <div class="qmx-bg-preview-meta">
                    <span>${st.bg.src.startsWith('data:') ? '本地已压缩 WebP 背景图' : '远程背景图'}</span>
                    <small>切换上方纯色主题即可同步变色调和</small>
                  </div>
                </div>`
              : ''
          }

          ${
            hasAnyBg
              ? `<div class="qmx-bg-sliders">
                  <div class="qmx-field">
                    <div class="qmx-field-row">
                      <label>纯色遮罩浓度（主题色调融合）</label>
                      <span class="qmx-val-badge" data-vwash>${Math.round(st.bg.wash * 100)}%</span>
                    </div>
                    <input type="range" class="qmx-range" data-rwash min="0.12" max="0.95" step="0.02" value="${st.bg.wash}" />
                  </div>
                  ${
                    hasCustomImg
                      ? `<div class="qmx-field">
                          <div class="qmx-field-row">
                            <label>背景模糊度</label>
                            <span class="qmx-val-badge" data-vblur>${st.bg.blur}px</span>
                          </div>
                          <input type="range" class="qmx-range" data-rblur min="0" max="20" step="1" value="${st.bg.blur}" />
                        </div>
                        <div class="qmx-field-row">
                          <label style="font-size:12px;">图片适配</label>
                          <div class="qmx-row-gap">
                            ${(['cover', 'contain', 'tile'] as const)
                              .map(
                                (m) => `<button type="button" class="qmx-btn qmx-btn-sm ${st.bg.fit === m ? 'qmx-btn-primary' : 'qmx-btn-outline'}" data-bg-fit="${m}">${m === 'cover' ? '铺满' : m === 'contain' ? '完整' : '平铺'}</button>`
                              )
                              .join('')}
                          </div>
                        </div>`
                      : ''
                  }
                  <label class="qmx-field-row" style="cursor:pointer;padding-top:2px;">
                    <span style="font-size:12px;font-weight:500;">居中纸面衬底（提升背景图上的文字清晰度）</span>
                    <input type="checkbox" data-bg-card ${st.bg.paperCard ? 'checked' : ''} />
                  </label>
                </div>`
              : ''
          }
        </div>

        <div class="qmx-field">
          <label>正文字体</label>
          <select class="qmx-select" data-font>
            ${Object.entries(BODY_FONTS)
              .map(([k, v]) => `<option value="${k}" ${st.fontPreset === k ? 'selected' : ''}>${escapeHtml(v.label)}</option>`)
              .join('')}
            <option value="custom" ${st.fontPreset === 'custom' ? 'selected' : ''}>自定义本机字体…</option>
          </select>
          <input class="qmx-input" data-cfont placeholder='如 "LXGW WenKai"' value="${escapeHtml(st.customFont)}" ${st.fontPreset === 'custom' ? '' : 'hidden'} />
        </div>

        <div class="qmx-field">
          <label>代码与源码等宽字体（开源自托管）</label>
          <div class="qmx-font-pills" data-mono-pills>
            ${Object.entries(MONO_FONTS)
              .map(
                ([k, v]) =>
                  `<button type="button" class="qmx-font-pill${st.monoPreset === k ? ' is-active' : ''}" data-mono="${k}" style="font-family:${escapeHtml(v.stack)}">${escapeHtml(v.label.replace('（默认）', ''))}</button>`
              )
              .join('')}
          </div>
          <div class="qmx-font-specimen">
            <div class="qmx-specimen-body">素纸轻写 Qmarkdownx — 0123456789</div>
            <div class="qmx-specimen-code">const fim = (prefix, suffix) =&gt; prefix != null;</div>
          </div>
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

        <details class="qmx-css-fold">
          <summary>高级：实时自定义 CSS</summary>
          <div class="qmx-field" style="margin-top:8px;">
            <div class="qmx-field-row">
              <span style="font-size:11.5px;color:var(--qmx-ink-faint);">覆写任意 --qmx-* 变量或排版规则</span>
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-clear-css>清空</button>
            </div>
            <textarea class="qmx-textarea" data-css spellcheck="false" placeholder=":root { --qmx-accent: #9e472a; }">${escapeHtml(st.customCss)}</textarea>
          </div>
        </details>
      `;

      // Theme grid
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

      // Theme JSON import / export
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

      // Background presets & custom image handlers
      body.querySelectorAll<HTMLButtonElement>('[data-bg-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.bgPreset || 'none';
          const p = BG_PRESETS.find((x) => x.id === id);
          if (!p || id === 'none') {
            st.bg.mode = 'none';
            st.bg.presetId = 'none';
          } else {
            st.bg.mode = 'preset';
            st.bg.presetId = id;
            st.bg.wash = p.defaultWash;
            st.bg.blur = p.defaultBlur;
            st.bg.fit = p.fit;
          }
          apply();
          renderPanel();
        });
      });

      body.querySelector('[data-bg-clear]')?.addEventListener('click', () => {
        st.bg.mode = 'none';
        st.bg.presetId = 'none';
        st.bg.src = '';
        apply();
        renderPanel();
        ctx.toast('已恢复纯色主题背景');
      });

      body.querySelector('[data-bg-upload]')?.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = 'image/png,image/jpeg,image/webp,image/avif,image/gif';
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return;
          try {
            const dataUrl = await compressImageToDataUrl(f);
            st.bg.mode = 'custom';
            st.bg.src = dataUrl;
            if (st.bg.wash > 0.9 || st.bg.wash < 0.2) st.bg.wash = 0.74;
            apply();
            renderPanel();
            ctx.toast('自定义背景图已应用，可调节遮罩浓度与纯色主题搭配');
          } catch (err) {
            ctx.toast(`读取图片失败：${(err as Error).message}`);
          }
        };
        inp.click();
      });

      body.querySelector('[data-bg-apply-url]')?.addEventListener('click', () => {
        const urlInp = body.querySelector('[data-bg-url]') as HTMLInputElement;
        const val = urlInp.value.trim();
        if (!val) {
          st.bg.mode = 'none';
          st.bg.src = '';
          apply();
          renderPanel();
          return;
        }
        if (!/^https?:\/\//i.test(val) && !val.startsWith('data:image/')) {
          ctx.toast('请输入以 https:// 开头的图片直链');
          return;
        }
        st.bg.mode = 'custom';
        st.bg.src = val;
        if (st.bg.wash > 0.9) st.bg.wash = 0.74;
        apply();
        renderPanel();
        ctx.toast('已应用背景图片 URL');
      });

      body.querySelectorAll<HTMLButtonElement>('[data-bg-fit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          st.bg.fit = (btn.dataset.bgFit as BgConfig['fit']) || 'cover';
          apply();
          renderPanel();
        });
      });

      body.querySelector<HTMLInputElement>('[data-bg-card]')?.addEventListener('change', (e) => {
        st.bg.paperCard = (e.target as HTMLInputElement).checked;
        apply();
      });

      const washRange = body.querySelector('[data-rwash]') as HTMLInputElement | null;
      const washVal = body.querySelector('[data-vwash]') as HTMLElement | null;
      washRange?.addEventListener('input', () => {
        st.bg.wash = Number(washRange.value);
        if (washVal) washVal.textContent = `${Math.round(st.bg.wash * 100)}%`;
        apply();
      });

      const blurRange = body.querySelector('[data-rblur]') as HTMLInputElement | null;
      const blurVal = body.querySelector('[data-vblur]') as HTMLElement | null;
      blurRange?.addEventListener('input', () => {
        st.bg.blur = Number(blurRange.value);
        if (blurVal) blurVal.textContent = `${st.bg.blur}px`;
        apply();
      });

      // Body font selector
      const sel = body.querySelector('[data-font]') as HTMLSelectElement;
      const cf = body.querySelector('[data-cfont]') as HTMLInputElement;
      sel.addEventListener('change', () => {
        st.fontPreset = sel.value;
        cf.hidden = sel.value !== 'custom';
        // Sync mono automatically when picking one of the 4 curated open-source mono families
        if (sel.value in MONO_FONTS) {
          st.monoPreset = sel.value;
        }
        apply();
        renderPanel();
      });
      cf.addEventListener('input', () => {
        st.customFont = cf.value;
        apply();
      });

      // Mono font pills
      body.querySelectorAll<HTMLButtonElement>('[data-mono]').forEach((btn) => {
        btn.addEventListener('click', () => {
          st.monoPreset = btn.dataset.mono || 'maple';
          apply();
          renderPanel();
        });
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
    topBtn.title = '主题、背景与字体';
    topBtn.setAttribute('aria-label', '主题、背景与字体');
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
      title: '打开主题、背景图与字体定制面板',
      run: () => setOpen(true)
    });

    // Clean unmount: restore pure default Paper tokens cleanly!
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      styleEl.remove();
      const root = document.documentElement;
      root.removeAttribute('data-qmx-dark');
      root.removeAttribute('data-qmx-has-bg');
      root.removeAttribute('data-qmx-paper-card');
      for (const cssVar of Object.values(TOKEN_CSS_MAP)) root.style.removeProperty(cssVar);
      root.style.removeProperty('--qmx-font-body');
      root.style.removeProperty('--qmx-font-heading');
      root.style.removeProperty('--qmx-font-mono');
      root.style.removeProperty('--qmx-font-size');
      root.style.removeProperty('--qmx-line-height');
      root.style.removeProperty('--qmx-max-width');
      root.style.removeProperty('--qmx-bg-image');
      root.style.removeProperty('--qmx-bg-wash');
      root.style.removeProperty('--qmx-bg-blur');
      root.style.removeProperty('--qmx-bg-size');
      root.style.removeProperty('--qmx-bg-repeat');
    };
  }
};

export default themesModule;
