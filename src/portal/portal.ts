import './portal.css';
import { BUILTIN_MODULES } from '../modules/registry';
import { escapeHtml } from '../kernel/mdLite';

export type PortalPage = 'home' | 'guide';

const CATEGORY_TEXT: Record<string, string> = {
  reading: '阅读与导航',
  writing: '写作增强',
  syntax: '扩展语法',
  appearance: '外观定制',
  io: '文件与导出'
};

/* Brand Mark: Scheme B — Microkernel Q + Pluggable Mineral-Teal Module */
const BRAND_MARK_SVG = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect x="0" y="0" width="64" height="64" rx="14" fill="#141514"/><rect x="1.25" y="1.25" width="61.5" height="61.5" rx="12.75" stroke="#faf9f5" stroke-opacity="0.18" stroke-width="1.5"/><rect x="13" y="15" width="32" height="32" rx="7" stroke="#faf9f5" stroke-width="5"/><rect x="40" y="10" width="13.5" height="13.5" rx="3" fill="#6fa394" stroke="#141514" stroke-width="2.5"/><path d="M36 39L49 52" stroke="#faf9f5" stroke-width="5.2" stroke-linecap="round"/></svg>`;

/* Unified 1.5px Linear SVG Icons (Lucide-style) */
const ICONS = {
  sun: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  moon: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/></svg>`,
  arrowRight: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`,
  arrowUpRight: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>`,
  download: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>`,
  pen: `<svg class="qp-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  check: `<svg class="qp-ico" style="width:11px;height:11px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`,
  copy: `<svg class="qp-ico" style="width:13px;height:13px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`
};

const FONT_SAMPLES: Record<string, { name: string; tag: string; stack: string; code: string }> = {
  maple: {
    name: 'Maple Mono',
    tag: '默认',
    stack: '"Maple Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const paper = "素纸轻写"; // 0123456789 != => ->\nexport default { manifest: { id: "themes" }, setup(ctx) {} };'
  },
  jetbrains: {
    name: 'JetBrains Mono',
    tag: '经典',
    stack: '"JetBrains Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const paper = "精确清晰"; // 0123456789 != => ->\nexport default { manifest: { id: "outline" }, setup(ctx) {} };'
  },
  geist: {
    name: 'Geist Mono',
    tag: '极简',
    stack: '"Geist Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const paper = "现代几何"; // 0123456789 != => ->\nexport default { manifest: { id: "reader" }, setup(ctx) {} };'
  },
  iosevka: {
    name: 'Iosevka',
    tag: '紧凑',
    stack: '"Iosevka", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const paper = "修长高密"; // 0123456789 != => ->\nexport default { manifest: { id: "fim-copilot" }, setup(ctx) {} };'
  }
};

const WASH_PRESETS = [
  {
    id: 'celadon',
    label: '黛青雾',
    dot: '#8eb5a8',
    bg: 'radial-gradient(64% 58% at 16% 18%, rgba(110, 166, 150, 0.34), transparent 72%), radial-gradient(56% 52% at 86% 80%, rgba(196, 168, 128, 0.24), transparent 72%)',
    note: '素纸 Paper × 黛青水墨晕染'
  },
  {
    id: 'ochre',
    label: '暖砂宣',
    dot: '#d1ad82',
    bg: 'radial-gradient(64% 58% at 20% 24%, rgba(212, 168, 118, 0.34), transparent 72%), radial-gradient(56% 52% at 82% 78%, rgba(192, 146, 140, 0.24), transparent 72%)',
    note: '报刊 Newsprint × 暖砂宣纸薄雾'
  },
  {
    id: 'iris',
    label: '雾紫烟',
    dot: '#9ba4c4',
    bg: 'radial-gradient(64% 58% at 18% 20%, rgba(144, 152, 192, 0.32), transparent 72%), radial-gradient(56% 52% at 84% 78%, rgba(124, 168, 158, 0.24), transparent 72%)',
    note: '冷灰 Slate × 雾紫烟岚晕染'
  }
];

const BENTO_MODULES = [
  { id: 'outline', name: '标题大纲', cat: '阅读与导航', on: true },
  { id: 'reader', name: '纯净阅读模式', cat: '阅读与导航', on: true },
  { id: 'fim', name: 'FIM 语法补全', cat: '写作增强', on: true },
  { id: 'math', name: 'LaTeX 数学公式', cat: '扩展语法', on: false },
  { id: 'themes', name: '主题与壁纸叠色', cat: '外观定制', on: true }
];

const BENTO_FIM_CASES = [
  {
    id: 'table',
    label: '表格',
    prefix: '| 快捷键 | 功能 |\n| --- | --- |\n| `Ctrl + S` | 原地保存 |\n| `Ctrl + K` | ',
    ghost: '打开命令面板 |',
    hint: '0ms 规则 + 1.5B 语义'
  },
  {
    id: 'math',
    label: '公式',
    prefix: '二次方程求根公式：\n$$\nx = ',
    ghost: '\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
    hint: '本地 GPU 毫秒续写'
  },
  {
    id: 'prose',
    label: '段落',
    prefix: '## 为什么采用微内核？\n\n未开启的模块不会被加载，',
    ghost: '既保持零依赖启动，又能随时按需装配。',
    hint: '分场景停笔防啰嗦'
  }
];

const BENTO_WASH_SWATCHES = [
  {
    id: 'paper',
    label: '素纸',
    dot: '#f5f2ea',
    bg: 'radial-gradient(60% 60% at 15% 20%, rgba(120, 166, 152, 0.22), transparent 74%), var(--qp-surface-soft)',
    desc: '素纸 Paper · 遮罩 82% · 衬底开'
  },
  {
    id: 'sand',
    label: '暖砂',
    dot: '#d4b48c',
    bg: 'radial-gradient(60% 60% at 84% 18%, rgba(210, 166, 118, 0.28), transparent 74%), var(--qp-surface-soft)',
    desc: '报刊 Newsprint · 遮罩 74% · 衬底开'
  },
  {
    id: 'slate',
    label: '雾岚',
    dot: '#98a3bf',
    bg: 'radial-gradient(60% 60% at 22% 82%, rgba(144, 152, 192, 0.28), transparent 74%), var(--qp-surface-soft)',
    desc: '冷灰 Slate · 遮罩 78% · 衬底开'
  },
  {
    id: 'ink',
    label: '墨夜',
    dot: '#202422',
    bg: 'linear-gradient(135deg, #151817 0%, #1d2220 100%)',
    desc: '墨夜 Ink Night · 低眩光深色纸面',
    isDarkCard: true
  }
];

const ECO_INDEX = [
  { title: '阅读与导航', items: '标题大纲 · 纯净阅读' },
  { title: '写作增强', items: 'FIM 补全 · 字数 · 打字机 · 命令面板' },
  { title: '扩展语法', items: 'LaTeX 公式 · 代码高亮 · 表格 · YAML' },
  { title: '外观定制', items: '纯色与壁纸叠色 · 自定义字体工坊 · 自定义 CSS' },
  { title: '文件与导出', items: '本地文件夹 · 防裂图 · HTML / PDF' },
  { title: '开放扩展', items: '第三方 ESM 热挂载 · 快照 · 安全模式' }
];

let activeCleanup: (() => void) | null = null;

function isDarkPortal(): boolean {
  try {
    return localStorage.getItem('qmarkdownx:portal-dark') === '1';
  } catch {
    return false;
  }
}

function setDarkPortal(root: HTMLElement, dark: boolean): void {
  root.setAttribute('data-portal-dark', dark ? '1' : '0');
  document.documentElement.setAttribute('data-portal-dark', dark ? '1' : '0');
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#090a0b' : '#faf9f5');
  try {
    localStorage.setItem('qmarkdownx:portal-dark', dark ? '1' : '0');
  } catch {
    // ignore
  }
}

export function renderPortal(
  root: HTMLElement,
  page: PortalPage,
  navigate: (path: string) => void,
  hasEditorMounted: boolean
): void {
  activeCleanup?.();
  activeCleanup = null;

  const cleanups: Array<() => void> = [];
  const dark = isDarkPortal();
  setDarkPortal(root, dark);

  const editorLabel = hasEditorMounted ? '返回写作' : '在线写作';

  const headerHtml = `
    <header class="qp-nav">
      <div class="qp-nav-inner">
        <a class="qp-brand" href="/" data-qp-nav="/">
          <span class="qp-brand-mark">${BRAND_MARK_SVG}</span>
          <span>Qmarkdownx</span>
          <span class="qp-ver">v0.4.0</span>
        </a>
        <nav class="qp-nav-links" aria-label="主导航">
          <a class="qp-nav-link${page === 'home' ? ' is-active' : ''}" href="/" data-qp-nav="/">产品概览</a>
          <a class="qp-nav-link${page === 'guide' ? ' is-active' : ''}" href="/guide" data-qp-nav="/guide">使用指南</a>
          <a class="qp-nav-link" href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener">FIM 模型</a>
          <a class="qp-nav-link" href="https://github.com/QIXIANG-258/Qmarkdownx" target="_blank" rel="noopener">GitHub</a>
        </nav>
        <div class="qp-nav-actions">
          <button type="button" class="qp-btn qp-icon-btn" id="qp-toggle-dark" aria-pressed="${dark ? 'true' : 'false'}" title="切换亮/暗外观" aria-label="切换亮/暗外观">${dark ? ICONS.sun : ICONS.moon}</button>
          <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">${editorLabel}</a>
        </div>
      </div>
    </header>
  `;

  const footerHtml = `
    <footer class="qp-footer">
      <div class="qp-container">
        <div class="qp-footer-grid">
          <div class="qp-footer-brand">
            <a class="qp-brand" href="/" data-qp-nav="/">
              <span class="qp-brand-mark">${BRAND_MARK_SVG}</span>
              <span>Qmarkdownx</span>
            </a>
            <p>微内核、模块化、开源的 Markdown 写作机器。文档与配置只存于你的设备本地。</p>
          </div>
          <div class="qp-footer-col">
            <h3>产品</h3>
            <ul>
              <li><a href="/editor" data-qp-nav="/editor">Web 在线编辑器</a></li>
              <li><a href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">Windows 桌面端 (v0.4.0)</a></li>
              <li><a href="/editor?safe=1" data-qp-nav="/editor?safe=1">纯裸核安全模式</a></li>
            </ul>
          </div>
          <div class="qp-footer-col">
            <h3>使用与文档</h3>
            <ul>
              <li><a href="/guide#g-editions" data-qp-nav="/guide#g-editions">Web 与桌面端区别</a></li>
              <li><a href="/guide#g-modules" data-qp-nav="/guide#g-modules">14 个官方模块清册</a></li>
              <li><a href="/guide#g-fim" data-qp-nav="/guide#g-fim">本地 FIM 补全配置</a></li>
              <li><a href="/guide#g-sdk" data-qp-nav="/guide#g-sdk">第三方扩展开发</a></li>
            </ul>
          </div>
          <div class="qp-footer-col">
            <h3>模型与开源</h3>
            <ul>
              <li><a href="https://github.com/QIXIANG-258/Qmarkdownx" target="_blank" rel="noopener">GitHub 仓库</a></li>
              <li><a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener">Qmarkdownx-FIM-1.5B</a></li>
              <li><a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B" target="_blank" rel="noopener">Qmarkdownx-FIM-0.5B</a></li>
              <li><a href="https://universe.qxtime.dev/">返回导航站点</a></li>
            </ul>
          </div>
        </div>
        <div class="qp-footer-bottom">
          <span>MIT License · Open Source Software</span>
          <a href="https://universe.qxtime.dev/">universe.qxtime.dev</a>
        </div>
      </div>
    </footer>
  `;

  const bodyHtml = page === 'guide' ? buildGuideHtml() : buildHomeHtml(hasEditorMounted);
  root.innerHTML = `<div class="qp-shell"><a class="qp-skip" href="#qp-main">跳到主要内容</a>${headerHtml}<main id="qp-main">${bodyHtml}</main>${footerHtml}</div>`;

  // SPA navigation bindings
  root.querySelectorAll<HTMLAnchorElement>('[data-qp-nav]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(a.getAttribute('data-qp-nav') || '/');
    });
  });

  // Theme switch (Stream B Light Flat <-> Stream A Dark Precision Flat)
  root.querySelector('#qp-toggle-dark')?.addEventListener('click', () => {
    const next = root.getAttribute('data-portal-dark') !== '1';
    setDarkPortal(root, next);
    const btn = root.querySelector('#qp-toggle-dark');
    if (btn) {
      btn.innerHTML = next ? ICONS.sun : ICONS.moon;
      btn.setAttribute('aria-pressed', next ? 'true' : 'false');
    }
  });

  if (page === 'home') {
    bindHomeInteractions(root, cleanups);
  } else {
    bindGuideInteractions(root, cleanups);
  }

  activeCleanup = () => {
    cleanups.forEach((fn) => {
      try {
        fn();
      } catch {
        // ignore
      }
    });
  };
}

function bindHomeInteractions(root: HTMLElement, cleanups: Array<() => void>): void {
  // 1. Subtle reveal observer for below-the-fold sections
  const reveals = Array.from(root.querySelectorAll<HTMLElement>('.qp-reveal'));
  if ('IntersectionObserver' in window && reveals.length > 0) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.04 }
    );
    reveals.forEach((el) => io.observe(el));
    cleanups.push(() => io.disconnect());
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  // 2. Hero Product-as-Hero Interactive Workbench
  let activeScene: 'live' | 'blend' | 'fim' | 'sdk' = 'live';
  const checklistState = [true, true, false];
  let blendPreset = 'celadon';
  let blendOpacity = 82;
  let fimAccepted = false;
  let sdkLines = ['# 写作日志', '', '点击上方「今日日期」扩展按钮，实时向文档光标写入内容。'];

  const stageBody = root.querySelector('#qp-stage-body') as HTMLElement | null;
  const stageFootL = root.querySelector('#qp-stage-foot-l') as HTMLElement | null;
  const stageFootR = root.querySelector('#qp-stage-foot-r') as HTMLElement | null;

  const renderHeroStage = () => {
    if (!stageBody) return;
    root.querySelectorAll<HTMLButtonElement>('[data-stage-tab]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.stageTab === activeScene);
    });

    if (activeScene === 'live') {
      const doneCount = checklistState.filter(Boolean).length;
      const items = [
        '本体只保留写作、实时渲染与本地读写',
        '其余 14 项能力按需懒加载，零冗余依赖',
        '点击这里亲自勾选一个任务试试手感'
      ];
      stageBody.innerHTML = `
        <div class="qp-demo-editor">
          <aside class="qp-demo-rail" aria-label="文档大纲示意">
            <div class="qp-rail-label">OUTLINE · 大纲</div>
            <ul class="qp-rail-tree">
              <li class="is-cur">1. 一张安静的素纸</li>
              <li class="is-sub">微内核约定</li>
              <li class="is-sub">热插拔清单</li>
            </ul>
            <div class="qp-rail-meta">
              模式 · 实时写作<br/>
              已装配 · 4 / 14 模块<br/>
              已完成 · ${doneCount} / ${items.length} 项
            </div>
          </aside>
          <div class="qp-demo-canvas">
            <div class="qp-mock-h1">一张安静的 Markdown 素纸</div>
            <p class="qp-mock-p">
              光标所至显露 <code>Markdown</code> 源码，移开即刻呈现排版。无需双栏分屏，专注眼前的每一行文字。
            </p>
            <ul class="qp-check-list">
              ${items
                .map(
                  (txt, idx) => `
                <li class="qp-check-item${checklistState[idx] ? ' is-done' : ''}" data-demo-check="${idx}" role="checkbox" aria-checked="${checklistState[idx] ? 'true' : 'false'}" tabindex="0">
                  <span class="qp-check-box">${checklistState[idx] ? ICONS.check : ''}</span>
                  <span>${escapeHtml(txt)}</span>
                </li>`
                )
                .join('')}
            </ul>
          </div>
        </div>
      `;
      stageBody.querySelectorAll<HTMLElement>('[data-demo-check]').forEach((el) => {
        const toggle = () => {
          const i = Number(el.dataset.demoCheck);
          checklistState[i] = !checklistState[i];
          renderHeroStage();
        };
        el.addEventListener('click', toggle);
        el.addEventListener('keydown', (e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            toggle();
          }
        });
      });
      if (stageFootL) stageFootL.textContent = '写作模式 · 极简裸核 · Maple Mono';
      if (stageFootR) stageFootR.textContent = '支持点击勾选实时体验';
      return;
    }

    if (activeScene === 'blend') {
      const p = WASH_PRESETS.find((x) => x.id === blendPreset) || WASH_PRESETS[0];
      stageBody.innerHTML = `
        <div class="qp-demo-blend" id="qp-blend-bg" style="background-image:${p.bg};">
          <div class="qp-blend-sheet" id="qp-blend-sheet" style="background:color-mix(in srgb, var(--qp-surface) ${blendOpacity}%, transparent);">
            <div class="qp-mock-h1" style="font-size:21px;">纯色纸墨 × 任意壁纸叠色</div>
            <p class="qp-mock-p" style="margin-bottom:0;">
              任意背景图或零外链水墨纹理与四套纸墨主题实时融合。调节下方纸面衬底浓度，既保住画面灵气，也守住阅读对比度。
            </p>
          </div>
          <div class="qp-blend-controls">
            <div class="qp-blend-swatches">
              ${WASH_PRESETS.map(
                (w) => `
                <button type="button" class="qp-swatch-btn${w.id === blendPreset ? ' is-active' : ''}" data-blend-pick="${w.id}">
                  <span class="qp-swatch-dot" style="background:${w.dot};"></span>${escapeHtml(w.label)}
                </button>`
              ).join('')}
            </div>
            <label class="qp-range-wrap">
              <span>纸面衬底</span>
              <input type="range" min="48" max="96" value="${blendOpacity}" id="qp-blend-range" aria-label="调节纸面衬底浓度" />
              <span id="qp-blend-val">${blendOpacity}%</span>
            </label>
          </div>
        </div>
      `;
      stageBody.querySelectorAll<HTMLButtonElement>('[data-blend-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          blendPreset = btn.dataset.blendPick || 'celadon';
          renderHeroStage();
        });
      });
      const range = stageBody.querySelector('#qp-blend-range') as HTMLInputElement | null;
      const sheet = stageBody.querySelector('#qp-blend-sheet') as HTMLElement | null;
      const valEl = stageBody.querySelector('#qp-blend-val') as HTMLElement | null;
      range?.addEventListener('input', () => {
        blendOpacity = Number(range.value);
        if (sheet) sheet.style.background = `color-mix(in srgb, var(--qp-surface) ${blendOpacity}%, transparent)`;
        if (valEl) valEl.textContent = `${blendOpacity}%`;
        if (stageFootL) stageFootL.textContent = `${p.note} · 纸面衬底 ${blendOpacity}%`;
      });
      if (stageFootL) stageFootL.textContent = `${p.note} · 纸面衬底 ${blendOpacity}%`;
      if (stageFootR) stageFootR.textContent = '拖动滑块与切换晕染';
      return;
    }

    if (activeScene === 'fim') {
      const completionHtml = fimAccepted
        ? `<span class="qp-ghost-accepted">切换纯净阅读模式 |</span>`
        : `<span class="qp-ghost">切换纯净阅读模式 |</span>`;
      stageBody.innerHTML = `
        <div class="qp-demo-fim">
          <div class="qp-mock-h1" style="font-size:21px;margin-bottom:4px;">不打扰的幽灵字补全</div>
          <p class="qp-mock-p" style="margin-bottom:4px;">
            规则 0ms 优先抢答表格分隔线与围栏闭合，自训本地 <code>0.5B</code> / <code>1.5B</code> 模型离线接管表格、公式与段落续写。
          </p>
          <pre class="qp-mock-code">| 快捷键 | 说明 |
| --- | --- |
| \`Ctrl + K\` | 打开命令面板 |
| \`Ctrl + E\` | ${completionHtml}</pre>
          <div class="qp-fim-actions">
            <span style="font-family:var(--qp-font-mono);font-size:12px;color:var(--qp-ink-muted);">
              ${fimAccepted ? '已采纳补全 · 可点右侧重置再试一次' : '点击按钮体验一键采纳（或保留不打扰继续打字）'}
            </span>
            <button type="button" class="qp-btn" id="qp-fim-accept-btn">
              ${fimAccepted ? '重置幽灵字' : `<span class="qp-kbd">Tab</span> 采纳补全`}
            </button>
          </div>
        </div>
      `;
      stageBody.querySelector('#qp-fim-accept-btn')?.addEventListener('click', () => {
        fimAccepted = !fimAccepted;
        renderHeroStage();
      });
      if (stageFootL) stageFootL.textContent = '桌面端本地 GPU (0.5B / 1.5B) · 块对齐 KV Cache';
      if (stageFootR) stageFootR.textContent = fimAccepted ? '已采纳' : '等待 Tab 采纳';
      return;
    }

    // Scene 4: SDK live button
    stageBody.innerHTML = `
      <div class="qp-demo-sdk">
        <div class="qp-demo-sdk-code">
          <div class="qp-rail-label">STANDARD ES MODULE CONTRACT</div>
          <pre class="qp-mock-code" style="font-size:12px;">export default {
  manifest: {
    id: 'insert-date',
    name: '快速插入日期',
    version: '1.0.0'
  },
  setup(ctx) {
    ctx.registerSlot('topRight', dateBtn);
  }
};</pre>
        </div>
        <div class="qp-demo-sdk-live">
          <div class="qp-rail-label">LIVE SLOT · 顶栏实时挂载</div>
          <div class="qp-sdk-slot-bar">
            <span>Qmarkdownx · 顶栏插槽</span>
            <button type="button" class="qp-btn" style="height:28px;padding:0 10px;font-size:12px;" id="qp-sdk-run">插入今日日期</button>
          </div>
          <div class="qp-sdk-output" id="qp-sdk-out">${sdkLines.map((l) => escapeHtml(l)).join('<br/>')}</div>
        </div>
      </div>
    `;
    stageBody.querySelector('#qp-sdk-run')?.addEventListener('click', () => {
      const d = new Date().toISOString().slice(0, 10);
      const t = new Date().toTimeString().slice(0, 8);
      sdkLines = [...sdkLines.slice(-3), `> ${d} ${t} · 已由第三方模块写入光标`];
      renderHeroStage();
    });
    if (stageFootL) stageFootL.textContent = '第三方 ESM 热挂载 · 支持 /editor?safe=1 安全模式';
    if (stageFootR) stageFootR.textContent = '点击按钮运行扩展';
  };

  root.querySelectorAll<HTMLButtonElement>('[data-stage-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = btn.dataset.stageTab as 'live' | 'blend' | 'fim' | 'sdk';
      if (next) {
        activeScene = next;
        renderHeroStage();
      }
    });
  });
  renderHeroStage();

  // 3. Bento Card A: Hot-Plug Module Toggles
  const modState = BENTO_MODULES.map((m) => ({ ...m }));
  const renderModList = () => {
    const listEl = root.querySelector('#qp-bento-mods') as HTMLElement | null;
    const countEl = root.querySelector('#qp-bento-mod-count') as HTMLElement | null;
    if (!listEl) return;
    const enabledCount = modState.filter((m) => m.on).length;
    if (countEl) countEl.textContent = `已装配 ${enabledCount} / ${modState.length} · 未选零加载`;
    listEl.innerHTML = modState
      .map(
        (m, idx) => `
        <button type="button" class="qp-mod-row" data-bento-mod="${idx}" aria-pressed="${m.on ? 'true' : 'false'}">
          <span class="qp-mod-info">
            <span class="qp-mod-name">${escapeHtml(m.name)}</span>
            <span class="qp-mod-cat">${escapeHtml(m.cat)}</span>
          </span>
          <span class="qp-switch" aria-hidden="true"></span>
        </button>`
      )
      .join('');
    listEl.querySelectorAll<HTMLButtonElement>('[data-bento-mod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.bentoMod);
        modState[idx].on = !modState[idx].on;
        renderModList();
      });
    });
  };
  renderModList();

  // 4. Bento Card B: Mini FIM Cases
  let activeFimCase = BENTO_FIM_CASES[0].id;
  const renderBentoFim = () => {
    const c = BENTO_FIM_CASES.find((x) => x.id === activeFimCase) || BENTO_FIM_CASES[0];
    const box = root.querySelector('#qp-bento-fim-box') as HTMLElement | null;
    const hint = root.querySelector('#qp-bento-fim-hint') as HTMLElement | null;
    if (box) {
      box.innerHTML = `${escapeHtml(c.prefix)}<span class="qp-ghost">${escapeHtml(c.ghost)}</span> <span class="qp-kbd">Tab</span>`;
    }
    if (hint) hint.textContent = c.hint;
    root.querySelectorAll<HTMLButtonElement>('[data-fim-case]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.fimCase === activeFimCase);
    });
  };
  root.querySelectorAll<HTMLButtonElement>('[data-fim-case]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFimCase = btn.dataset.fimCase || 'table';
      renderBentoFim();
    });
  });
  renderBentoFim();

  // 5. Bento Card C: Wash Swatches
  let activeWash = BENTO_WASH_SWATCHES[0].id;
  const renderBentoWash = () => {
    const s = BENTO_WASH_SWATCHES.find((x) => x.id === activeWash) || BENTO_WASH_SWATCHES[0];
    const box = root.querySelector('#qp-bento-wash-box') as HTMLElement | null;
    const paper = root.querySelector('#qp-bento-wash-paper') as HTMLElement | null;
    const desc = root.querySelector('#qp-bento-wash-desc') as HTMLElement | null;
    if (box) box.style.background = s.bg;
    if (paper) {
      paper.style.background = s.isDarkCard
        ? 'rgba(24, 28, 26, 0.92)'
        : 'color-mix(in srgb, var(--qp-surface) 90%, transparent)';
      paper.style.color = s.isDarkCard ? '#ece9e0' : 'var(--qp-ink)';
      paper.style.borderColor = s.isDarkCard ? 'rgba(255,255,255,0.12)' : 'var(--qp-border)';
    }
    if (desc) desc.textContent = s.desc;
    root.querySelectorAll<HTMLButtonElement>('[data-wash-pick]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.washPick === activeWash);
    });
  };
  root.querySelectorAll<HTMLButtonElement>('[data-wash-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeWash = btn.dataset.washPick || 'paper';
      renderBentoWash();
    });
  });
  renderBentoWash();

  // 6. Bento Card D: Four Self-Hosted Fonts
  let activeFont = 'maple';
  const renderFontSample = () => {
    const f = FONT_SAMPLES[activeFont] || FONT_SAMPLES.maple;
    const titleEl = root.querySelector('#qp-typo-title') as HTMLElement | null;
    const codeEl = root.querySelector('#qp-typo-code') as HTMLElement | null;
    if (titleEl) {
      titleEl.style.fontFamily = f.stack;
      titleEl.textContent = `${f.name} — 安静书写，清晰呈现 0123456789`;
    }
    if (codeEl) {
      codeEl.style.fontFamily = f.stack;
      codeEl.textContent = f.code;
    }
    root.querySelectorAll<HTMLButtonElement>('[data-typo-pick]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.typoPick === activeFont);
    });
  };
  root.querySelectorAll<HTMLButtonElement>('[data-typo-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFont = btn.dataset.typoPick || 'maple';
      renderFontSample();
    });
  });
  renderFontSample();
}

function bindGuideInteractions(root: HTMLElement, cleanups: Array<() => void>): void {
  // 1. Scroll-Spy for Guide TOC
  const sections = Array.from(root.querySelectorAll<HTMLElement>('.qp-guide-sec[id]'));
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.qp-toc-list a'));

  const setActive = (id: string) => {
    links.forEach((a) => {
      a.classList.toggle('is-active', a.getAttribute('href') === `#${id}`);
    });
  };

  if (sections.length > 0) {
    const initialId = window.location.hash ? window.location.hash.slice(1) : sections[0].id;
    setActive(initialId);

    links.forEach((a) => {
      a.addEventListener('click', () => {
        const href = a.getAttribute('href') || '';
        if (href.startsWith('#')) setActive(href.slice(1));
      });
    });

    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible[0]?.target.id) {
            setActive(visible[0].target.id);
          }
        },
        { rootMargin: '-76px 0px -62% 0px', threshold: 0 }
      );
      sections.forEach((sec) => io.observe(sec));
      cleanups.push(() => io.disconnect());
    }
  }

  // 2. One-Click Copy for Code Blocks
  root.querySelectorAll<HTMLButtonElement>('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pre = btn.closest('.qp-code-block')?.querySelector('pre');
      const text = pre?.textContent || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        btn.innerHTML = `${ICONS.check} 已复制`;
        window.setTimeout(() => {
          btn.innerHTML = `${ICONS.copy} 复制`;
        }, 1600);
      } catch {
        // fallback ignored
      }
    });
  });
}

function buildHomeHtml(hasEditorMounted: boolean): string {
  return `
    <section class="qp-hero qp-wash-hero">
      <div class="qp-container">
        <div class="qp-hero-center">
          <a class="qp-release-pill" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">
            <span class="qp-pill-dot" aria-hidden="true"></span>
            <span>v0.4.0 现已发布 · Theme Pack v2.5 主题框架与芙兰双态范例</span>
            ${ICONS.arrowRight}
          </a>
          <h1>本体是一张安静的纸，<br/>其余能力皆可插拔。</h1>
          <p class="qp-hero-lead">
            微内核实时 Markdown 写作机器。14 个功能模块按需懒加载，可零扩展保持极致轻简，也能一键装配成你的专属写作工坊。
          </p>
          <div class="qp-hero-cta">
            <a class="qp-btn qp-btn-primary qp-btn-lg" href="/editor" data-qp-nav="/editor">
              ${ICONS.pen}
              <span>${hasEditorMounted ? '继续在线写作' : '立即在线写作'}</span>
            </a>
            <a class="qp-btn qp-btn-lg" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">
              ${ICONS.download}
              <span>下载 Windows 桌面端</span>
            </a>
          </div>
        </div>

        <div class="qp-stage-frame" aria-label="Qmarkdownx 交互式产品预览">
          <div class="qp-stage-bar">
            <div class="qp-stage-left">
              <span class="qp-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
              <span class="qp-stage-file">notes/qmarkdownx.md</span>
            </div>
            <div class="qp-stage-tabs" role="tablist" aria-label="产品预览场景">
              <button type="button" class="qp-stage-tab is-active" data-stage-tab="live">实时写作</button>
              <button type="button" class="qp-stage-tab" data-stage-tab="blend">叠色晕染</button>
              <button type="button" class="qp-stage-tab" data-stage-tab="fim">FIM 补全</button>
              <button type="button" class="qp-stage-tab" data-stage-tab="sdk">扩展契约</button>
            </div>
            <a class="qp-stage-open" href="/editor" data-qp-nav="/editor">
              <span>亲自试试</span>${ICONS.arrowUpRight}
            </a>
          </div>
          <div class="qp-stage-body" id="qp-stage-body"></div>
          <div class="qp-stage-foot">
            <span id="qp-stage-foot-l"></span>
            <span id="qp-stage-foot-r"></span>
          </div>
        </div>
      </div>
    </section>

    <section class="qp-metrics-band" aria-label="核心规格指标">
      <div class="qp-container">
        <div class="qp-metrics-row">
          <div class="qp-metric-cell">
            <strong>5.5 MB</strong>
            <span>Windows 安装包体积</span>
          </div>
          <div class="qp-metric-cell">
            <strong>14 个</strong>
            <span>官方懒加载模块</span>
          </div>
          <div class="qp-metric-cell">
            <strong>4 款</strong>
            <span>内置自托管开源字体</span>
          </div>
          <div class="qp-metric-cell">
            <strong>0.5B / 1.5B</strong>
            <span>自训本地离线 FIM 模型</span>
          </div>
        </div>
      </div>
    </section>

    <section class="qp-section qp-wash-mid">
      <div class="qp-container">
        <div class="qp-sec-head qp-reveal">
          <div class="qp-kicker">CRAFT &amp; MODULARITY</div>
          <h2>克制的设计，把选择权留给写作者</h2>
          <p>每个核心特性都对应真实的轻量化交互——你可以直接在这里拨动体验。</p>
        </div>

        <div class="qp-bento">
          <article class="qp-bento-card qp-span-7 qp-reveal">
            <div class="qp-bento-head">
              <span class="qp-bento-tag">01 · MICROKERNEL</span>
              <h3>用多少，装多少</h3>
              <p>未开启的模块零加载、零内存占用，支持热插拔与单份 JSON 快照迁移。</p>
            </div>
            <div class="qp-mini-panel">
              <div class="qp-mini-panel-bar">
                <span>模块中心 · 实时开关预览</span>
                <span id="qp-bento-mod-count"></span>
              </div>
              <div class="qp-mod-toggle-list" id="qp-bento-mods"></div>
            </div>
          </article>

          <article class="qp-bento-card qp-span-5 qp-reveal">
            <div class="qp-bento-head">
              <span class="qp-bento-tag">02 · LOCAL FIM</span>
              <h3>毫秒级离线幽灵字</h3>
              <p>0ms 规则抢答语法，自训本地 GPU 模型接管表格、公式与段落续写。</p>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <div class="qp-mini-tabs">
                ${BENTO_FIM_CASES.map(
                  (c, idx) => `<button type="button" class="qp-mini-tab${idx === 0 ? ' is-active' : ''}" data-fim-case="${c.id}">${escapeHtml(c.label)}</button>`
                ).join('')}
              </div>
              <span id="qp-bento-fim-hint" style="font-family:var(--qp-font-mono);font-size:11.5px;color:var(--qp-ink-muted);"></span>
            </div>
            <div class="qp-fim-snippet" id="qp-bento-fim-box"></div>
          </article>

          <article class="qp-bento-card qp-span-5 qp-reveal">
            <div class="qp-bento-head">
              <span class="qp-bento-tag">03 · ATMOSPHERE</span>
              <h3>纸墨纯色 × 壁纸叠色</h3>
              <p>四套纸墨主题可与任意壁纸或纹理柔和融合，耐看而不抢戏。</p>
            </div>
            <div class="qp-blend-swatches">
              ${BENTO_WASH_SWATCHES.map(
                (s, idx) => `
                <button type="button" class="qp-swatch-btn${idx === 0 ? ' is-active' : ''}" data-wash-pick="${s.id}">
                  <span class="qp-swatch-dot" style="background:${s.dot};"></span>${escapeHtml(s.label)}
                </button>`
              ).join('')}
            </div>
            <div class="qp-wash-preview" id="qp-bento-wash-box">
              <div class="qp-wash-paper" id="qp-bento-wash-paper">
                「把书桌上的安静感搬进屏幕，留白与对比度都由你拿捏。」
                <small id="qp-bento-wash-desc"></small>
              </div>
            </div>
          </article>

          <article class="qp-bento-card qp-span-7 qp-reveal">
            <div class="qp-bento-head">
              <span class="qp-bento-tag">04 · TYPOGRAPHY</span>
              <h3>四款开源字体，离线开箱即用</h3>
              <p>全部精简 WOFF2 自托管打包，未选中的字体零流量消耗，点选即看排版手感。</p>
            </div>
            <div class="qp-font-pills">
              ${Object.entries(FONT_SAMPLES)
                .map(
                  ([id, f], idx) => `
                <button type="button" class="qp-font-pill${idx === 0 ? ' is-active' : ''}" data-typo-pick="${id}">
                  <span>${escapeHtml(f.name)}</span>
                  <span style="font-family:var(--qp-font-mono);font-size:11.5px;opacity:0.76;">${escapeHtml(f.tag)}</span>
                </button>`
                )
                .join('')}
            </div>
            <div class="qp-font-stage">
              <div class="qp-font-sample-title" id="qp-typo-title"></div>
              <div class="qp-font-sample-code" id="qp-typo-code"></div>
            </div>
          </article>

          <article class="qp-bento-card qp-span-12 qp-eco-strip qp-reveal">
            <div class="qp-eco-head">
              <div class="qp-bento-head">
                <span class="qp-bento-tag">05 · COMPLETE MODULE INDEX</span>
                <h3>14 个官方模块与开放生态，按需拼装</h3>
                <p>从纯净阅读、LaTeX 公式、防裂图导出到第三方 ES Module 热加载，全部收纳在同一套精简契约下。</p>
              </div>
              <a class="qp-text-link" href="/guide#g-modules" data-qp-nav="/guide#g-modules">
                <span>查看完整模块清册</span>${ICONS.arrowRight}
              </a>
            </div>
            <div class="qp-eco-grid">
              ${ECO_INDEX.map(
                (col) => `
                <div class="qp-eco-col">
                  <strong>${escapeHtml(col.title)}</strong>
                  <span>${escapeHtml(col.items)}</span>
                </div>`
              ).join('')}
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-section qp-wash-editions">
      <div class="qp-container">
        <div class="qp-sec-head qp-reveal">
          <div class="qp-kicker">WEB &amp; DESKTOP</div>
          <h2>两个形态，各司其职</h2>
          <p>核心写作体验与 14 个模块完全一致，区别只在轻重边界。</p>
        </div>
        <div class="qp-compare">
          <article class="qp-edition qp-reveal">
            <div class="qp-ed-top">
              <h3>Web 在线版</h3>
              <span class="qp-chip">打开即写 · 零安装</span>
            </div>
            <p class="qp-ed-pitch">适合随时起稿、临时预览与跨设备轻度写作，浏览器零大模型负担。</p>
            <ul class="qp-ed-list">
              <li>免安装，打开浏览器即可写作</li>
              <li>内置 0ms 规则补全，可选接本机 Ollama 或 API</li>
              <li>数据仅保存在本地浏览器，无需登录</li>
            </ul>
            <div class="qp-ed-foot">
              <a class="qp-btn" href="/editor" data-qp-nav="/editor">打开 Web 编辑器</a>
              <a class="qp-text-link" href="/guide#g-editions" data-qp-nav="/guide#g-editions">
                <span>详细对比</span>${ICONS.arrowRight}
              </a>
            </div>
          </article>

          <article class="qp-edition is-featured qp-reveal">
            <div class="qp-ed-top">
              <h3>Windows 桌面端</h3>
              <span class="qp-chip">5.5 MB · 本地离线 AI</span>
            </div>
            <p class="qp-ed-pitch">面向日常主力写作：原生磁盘读写，并内置一键托管的本地 GPU 智能补全。</p>
            <ul class="qp-ed-list">
              <li>双击直开本地 <code>.md</code>，原生保存与拖拽</li>
              <li>内置自训 <code>0.5B</code> / <code>1.5B</code> 模型，离线 GPU 毫秒级续写</li>
              <li>支持零打扰手动检查更新与 Ed25519 签名原地升级</li>
            </ul>
            <div class="qp-ed-foot">
              <a class="qp-btn qp-btn-primary" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">
                ${ICONS.download}
                <span>下载桌面端 (v0.4.0)</span>
              </a>
              <a class="qp-text-link" href="/guide#g-fim" data-qp-nav="/guide#g-fim">
                <span>本地 AI 指南</span>${ICONS.arrowRight}
              </a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-final-cta qp-wash-cta">
      <div class="qp-container">
        <div class="qp-final-cta-inner qp-reveal">
          <div class="qp-kicker">READY WHEN YOU ARE</div>
          <h2>打开一张安静的纸，现在就开始写</h2>
          <p>无需注册账号，不上传任何文稿，所有文档与模块偏好仅存于你的设备本地。</p>
          <div class="qp-hero-cta">
            <a class="qp-btn qp-btn-primary qp-btn-lg" href="/editor" data-qp-nav="/editor">
              ${ICONS.pen}
              <span>进入在线编辑器</span>
            </a>
            <a class="qp-btn qp-btn-lg" href="/guide" data-qp-nav="/guide">
              <span>阅读使用指南</span>
              ${ICONS.arrowRight}
            </a>
          </div>
        </div>
      </div>
    </section>
  `;
}

function renderCodeBlock(lang: string, code: string): string {
  return `
    <div class="qp-code-block">
      <div class="qp-code-head">
        <span>${escapeHtml(lang)}</span>
        <button type="button" class="qp-copy-btn" data-copy-code>${ICONS.copy} 复制</button>
      </div>
      <pre class="qp-guide-pre">${escapeHtml(code)}</pre>
    </div>
  `;
}

function buildGuideHtml(): string {
  const ollamaCode = `ollama create qmarkdownx-fim -f Modelfile\n$env:OLLAMA_ORIGINS="*"; ollama serve`;
  const themePackCode = `{
  "schemaVersion": 2,
  "id": "mist-studio",
  "name": "雾青书房",
  "author": "YourName",
  "version": "1.0.0",
  "description": "一张壁纸 + 声明式色板与极简角花，零手写 CSS",
  "defaultVariant": "dark",
  "effects": {
    "topBar": { "enabled": true, "colors": ["#38BDF8", "#6DC4A2", "#E8B858"] }
  },
  "variants": {
    "dark": {
      "label": "夜色",
      "isDark": true,
      "tokens": { "bg": "#111618", "ink": "#E6ECEB", "accent": "#6DC4A2" },
      "bg": { "wallpaper": "./wallpaper-dark.webp", "paperOpacity": 0.82 },
      "ornaments": { "preset": "minimal-frame", "primary": "#6DC4A2" }
    }
  }
}`;
  const sdkCode = `export default {
  manifest: {
    id: 'insert-date',
    name: '快速插入日期',
    version: '1.0.0',
    description: '在顶栏添加一个插入今日日期的按钮',
    category: 'community'
  },
  setup(ctx) {
    const btn = document.createElement('button');
    btn.className = 'qmx-btn';
    btn.textContent = '今日日期';
    btn.onclick = () => ctx.insertText(new Date().toISOString().slice(0, 10));
    ctx.registerSlot('topRight', btn);
  }
};`;

  return `
    <div class="qp-guide-page qp-wash-guide">
      <div class="qp-guide-wrap">
        <aside class="qp-guide-toc" aria-label="使用指南目录">
          <div class="qp-toc-title">GUIDE / 目录</div>
          <ul class="qp-toc-list">
            <li><a href="#g-editions">1. Web 版与桌面端区别</a></li>
            <li><a href="#g-start">2. 快速开始与装配方案</a></li>
            <li><a href="#g-shortcuts">3. 视图切换与快捷键</a></li>
            <li><a href="#g-modules">4. 14 个官方模块清册</a></li>
            <li><a href="#g-theme">5. 主题包框架、背景与字体</a></li>
            <li><a href="#g-fim">6. FIM 语法补全配置</a></li>
            <li><a href="#g-images">7. 图片防裂图与导出</a></li>
            <li><a href="#g-sdk">8. 10 分钟写主题包与扩展模块</a></li>
          </ul>
        </aside>

        <article class="qp-guide-doc">
          <div class="qp-kicker">QMARKDOWNX DOCUMENTATION</div>
          <h1>使用指南</h1>
          <p class="qp-guide-intro">
            这份指南收纳了 Qmarkdownx Web 在线版与 Windows 桌面端的完整差异、14 个官方模块说明、主题叠色与字体工坊定制、本地 FIM 补全配置与第三方扩展开发规范。
          </p>

          <section class="qp-guide-sec" id="g-editions">
            <h2>1. Web 在线版与 Windows 桌面端详细区别</h2>
            <p>两端共享同一套微内核与 14 个官方模块，仅在文件能力与 AI 推理边界上按平台特性分工：</p>
            <table class="qp-guide-table">
              <thead>
                <tr><th>对比维度</th><th>Web 在线版</th><th>Windows 桌面端 (Tauri 2)</th></tr>
              </thead>
              <tbody>
                <tr><td><strong>获取与启动</strong></td><td>浏览器访问 <code>qmarkdownx.qxtime.dev/editor</code>，零安装、自动更新</td><td>NSIS 安装版（~5.7 MB）或绿色便携 ZIP（~4.4 MB），启动直达编辑器，支持零打扰手动检查与 Ed25519 签名原地升级</td></tr>
                <tr><td><strong>本地文件读写</strong></td><td>支持 File System Access API 挂载本地文件夹与单文件读写</td><td>原生磁盘打开/原地保存、记住上次文档、资源管理器拖入与 <code>.md</code> 双击关联</td></tr>
                <tr><td><strong>FIM 语法补全</strong></td><td>零大模型下载负担：内置 0ms 规则引擎 + 直连本机 Ollama / 自定义远程 API</td><td>内置本地 GGUF 模型管家：一键下载 <code>llama-server</code> 与自训 <code>0.5B</code> / <code>1.5B</code>，Vulkan GPU 加速，支持导入任意自训 GGUF 与闲置 10 分钟自动释显存</td></tr>
                <tr><td><strong>适用场景</strong></td><td>多设备临时起稿、快速预览、纯规则写作</td><td>日常主力 Markdown 写作、离线长文、追求毫秒级本地 AI 补全</td></tr>
              </tbody>
            </table>
            <div class="qp-callout">
              Windows 安装包首次运行若弹出 SmartScreen 提示（个人开源项目暂未购置商业代码签名），点击「更多信息 → 仍要运行」即可；亦可在 GitHub Release 核对 <code>SHA256SUMS.txt</code> 或本地 <code>npm run tauri:build</code> 自编。
            </div>
          </section>

          <section class="qp-guide-sec" id="g-start">
            <h2>2. 快速开始与初始装配方案</h2>
            <p>首次进入编辑器时，Qmarkdownx 提供三套预设与自由勾选，清楚告知每套方案的优势与取舍：</p>
            <table class="qp-guide-table">
              <thead>
                <tr><th>方案</th><th>模块数</th><th>适用场景</th></tr>
              </thead>
              <tbody>
                <tr><td><strong>极简裸核</strong></td><td>0</td><td>最快启动、零额外依赖，只有纯素纸与实时 Markdown 渲染。</td></tr>
                <tr><td><strong>轻量写作（推荐）</strong></td><td>4</td><td>开启标题大纲、纯净阅读、主题背景字体与字数统计，兼顾轻快与长文顺手。</td></tr>
                <tr><td><strong>全功能工坊</strong></td><td>14</td><td>一键启用 LaTeX 公式、多语言代码高亮、表格、YAML、自定义字体工坊、FIM 补全与图片导出。</td></tr>
              </tbody>
            </table>
          </section>

          <section class="qp-guide-sec" id="g-shortcuts">
            <h2>3. 视图切换与常用快捷键</h2>
            <p>顶栏中央提供「写作 / 阅读（需开启纯净阅读模块）/ 源码」三视图切换，常用快捷键如下：</p>
            <table class="qp-guide-table">
              <thead>
                <tr><th>快捷键</th><th>功能</th><th>说明</th></tr>
              </thead>
              <tbody>
                <tr><td><code>Alt + N</code></td><td>新建空白 <code>.md</code></td><td>一键重置为空白草稿（有未保存改动时先提示；桌面端亦支持 <code>Ctrl + N</code>）</td></tr>
                <tr><td><code>Alt + T</code></td><td>Markdown 语法速查</td><td>在左侧弹出临时语法提示浮窗，10 秒后自动消失或点击/再按立即关闭</td></tr>
                <tr><td><code>Ctrl + O</code></td><td>打开本地 <code>.md</code> 文件</td><td>桌面端调用原生对话框，Web 端支持现代文件句柄</td></tr>
                <tr><td><code>Ctrl + S</code></td><td>原地保存</td><td>已打开本地文件时直接静默写回磁盘</td></tr>
                <tr><td><code>Ctrl + /</code></td><td>写作 / 源码切换</td><td>随时查看原始 Markdown 纯文本</td></tr>
                <tr><td><code>Ctrl + E</code></td><td>纯净阅读模式</td><td>需启用「纯净阅读模式」模块，支持交互勾选任务列表</td></tr>
                <tr><td><code>Ctrl + \\</code></td><td>展开 / 收起左侧栏</td><td>在大纲与本地文件夹树之间切换</td></tr>
                <tr><td><code>Ctrl + K</code></td><td>打开命令面板</td><td>需启用「命令面板与模板片段」模块</td></tr>
                <tr><td><code>Tab</code> / <code>Alt + →</code> / <code>Esc</code></td><td>采纳整段 / 逐词 / 取消幽灵字</td><td>开启「FIM 语法补全」模块后生效（<code>Alt + \\</code> 手动唤醒）</td></tr>
              </tbody>
            </table>
          </section>

          <section class="qp-guide-sec" id="g-modules">
            <h2>4. 模块中心与 14 个官方模块清册</h2>
            <p>点击编辑器右上角「模块」可随时热插拔。模块卡片默认仅显示一行名称与开关，点 <code>?</code> 展开详情与启动耗时，点「设置」展开参数；在「开发与安全」页支持导出/导入单份 JSON 配置快照。</p>
            <table class="qp-guide-table">
              <thead>
                <tr><th>模块名称</th><th>分类</th><th>说明</th></tr>
              </thead>
              <tbody>
                ${BUILTIN_MODULES.map(
                  (b) => `
                  <tr>
                    <td><strong>${escapeHtml(b.manifest.name)}</strong></td>
                    <td><code>${escapeHtml(CATEGORY_TEXT[b.manifest.category] || b.manifest.category)}</code></td>
                    <td>${escapeHtml(b.manifest.description)}</td>
                  </tr>`
                ).join('')}
              </tbody>
            </table>
          </section>

          <section class="qp-guide-sec" id="g-theme">
            <h2>5. 主题包框架（Theme Pack v2.5）、背景图与字体</h2>
            <p>开启「主题、背景与字体」模块后，点击顶栏调色盘图标打开定制面板：</p>
            <h3>Theme Pack v2.5 与「芙兰朵露 · 红魔馆」官方示范包</h3>
            <ul>
              <li><strong>声明式 5 层能力栈</strong>：一份 <code>theme.json</code> 即可驱动双态色板、CM6/阅读双模式 Markdown 语义高亮、分明暗壁纸与 <code>0%–100%</code> 写字纸面不透明度（拉到 <code>0%</code> 自动去框全透）、<strong>4 套零外链 SVG 条框纹理预设</strong>（哥特维多利亚 / 极简画廊 / 赛博 HUD / 东方宣纸）、顶部流光边、4 套点击粒子特效与光标伴行像素小人。</li>
              <li><strong>官方双态示范包</strong>：内置「芙兰朵露 · 红魔馆」示范主题包（月夜阳台暗色 / 晨雾玫瑰园浅色、哥特角花与暗纹、8 帧光标奔跑小人、红酒点击飞溅），未选中时 0 KB 流量与内存开销。</li>
              <li><strong>离线分享与安全隔离</strong>：支持拖入本地文件夹或 <code>.zip</code> 离线包（纯前端解压存 IndexedDB），所有色值强制 <code>#RRGGBB</code> 消毒且作用域严格限定在编辑器内。</li>
            </ul>
            <h3>纯色主题 × 自定义背景图</h3>
            <ul>
              <li><strong>4 套纯色底盘</strong>：素纸 Paper、墨夜 Ink Night、报刊 Newsprint、冷灰 Slate（首次从暗色官网或系统暗色模式进入会自动沿用墨夜，避免闪白）。</li>
              <li><strong>背景图层</strong>：内置手账点阵 / 方格稿纸 / 柔光晕染三款零外链纹理，亦支持上传本地图片（自动压缩为轻量 WebP 持久保存）或粘贴图片直链，实时调节遮罩浓度、模糊度与纸面透明度。</li>
            </ul>
            <h3>四款自托管开源字体与「自定义字体工坊」独立模块</h3>
            <p>内置四款字体全部采用精简 WOFF2 自托管打包（Web 与桌面端离线可用，未选中字体零流量消耗），默认搭载 <strong>Maple Mono</strong>，同时提供 <strong>JetBrains Mono</strong>、<strong>Geist Mono</strong>、<strong>Iosevka</strong>。如需进阶定制，可在模块中心开启独立的<strong>「自定义字体工坊」</strong>套件：支持拖入离线 <code>.ttf / .otf / .woff2 / .woff</code> 字体文件（存入本机 IndexedDB 持久生效）、正文/标题/代码等宽三轨独立配字、一键扫描本机已装字体、挂载在线字体 CSS 样式表，以及标题字重、防合成伪加粗与等宽数字微调。</p>
          </section>

          <section class="qp-guide-sec" id="g-fim">
            <h2>6. FIM 语法补全配置</h2>
            <p>采用「规则 0ms 优先抢答 + AI 模型语义兜底」级联策略，配合块对齐 KV Cache 滑窗、前缀匹配防闪烁与分场景停笔，点击右下角 <code>FIM</code> 胶囊即可配置：</p>
            <h3>Windows 桌面端：内置本地 GGUF 模型管家（推荐）</h3>
            <ol>
              <li>点击右下角 <code>FIM</code> 胶囊 → 切到「本地模型」。</li>
              <li>下拉任选 <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B" target="_blank" rel="noopener"><strong>0.5B</strong></a>（Q4_K_M 398 MB 极速轻量 / Q8_0 531 MB）或 <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener"><strong>1.5B</strong></a>（Q4_K_M 986 MB 推荐高精度 / Q8_0 1.65 GB），点击「一键下载并启动」。</li>
              <li>自动拉取 Vulkan 推理引擎与模型（支持系统代理、HF-Mirror 镜像切换、断点续传与 GGUF 文件头校验），闲置 10 分钟自动停引擎释放显存。</li>
              <li>亦支持点「导入 GGUF」挂载本地任意自训模型。</li>
            </ol>
            <h3>Web 在线版：内置规则 / 本机 Ollama / 自定义 API</h3>
            <ul>
              <li><strong>内置规则引擎</strong>：默认开启，0 延迟补全表格分隔线、围栏闭合与常见 Markdown 语法。</li>
              <li><strong>本机 Ollama</strong>：下载 <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/tree/main/gguf" target="_blank" rel="noopener">GGUF 与 Modelfile</a>，导入并放行跨域（失败时点浮窗「连通测试」可自动诊断并一键复制修复命令）：</li>
            </ul>
            ${renderCodeBlock('PowerShell · Ollama', ollamaCode)}
            <ul>
              <li><strong>自定义远程 API</strong>：兼容任意 OpenAI <code>/v1/completions</code> 或 <code>/v1/chat/completions</code> 接口。</li>
            </ul>
          </section>

          <section class="qp-guide-sec" id="g-images">
            <h2>7. 图片防裂图与多格式导出</h2>
            <p>启用「图片托管与导出」模块后，直接 <code>Ctrl + V</code> 粘贴截图或拖拽图片进入编辑器，可在模块「设置」中任选三种存图模式：</p>
            <ul>
              <li><strong>本地工作区 <code>assets/</code></strong>（推荐）：先挂载本地文件夹，粘贴图片自动压缩为 WebP 写入同目录 <code>assets/</code>，生成标准相对路径。</li>
              <li><strong>自定义图床 Webhook</strong>：配置 POST 接口与返回 JSON 字段路径，自动上传并写入外链。</li>
              <li><strong>单文件 WebP 内嵌</strong>：转为压缩 Data URL 写入文档，单文件分享永不裂图。</li>
            </ul>
            <p>顶栏「导出」同时提供裂图体检、独立 HTML 导出与打印/PDF 归档。</p>
          </section>

          <section class="qp-guide-sec" id="g-sdk">
            <h2>8. 10 分钟编写一个主题包或懒加载模块</h2>
            <h3>路线 A：零手写 CSS 制作一个 Theme Pack v2.5 主题包</h3>
            <p>新建一个文件夹，放入 <code>theme.json</code> 与可选壁纸（<code>wallpaper-dark.webp</code> / <code>wallpaper-light.webp</code> / <code>sticker.webp</code> / <code>caret-run.webp</code>），打成 <code>.zip</code> 后在编辑器顶栏「调色盘 → 导入主题包」即可一键安装并分享：</p>
            ${renderCodeBlock('JSON · theme.json (Theme Pack v2.5)', themePackCode)}
            <p>完整字段、4 套内置条框预设（<code>gothic-victorian</code> / <code>minimal-frame</code> / <code>cyber-hud</code> / <code>washi-ink</code>）与点击粒子规范见仓库 <a href="https://github.com/QIXIANG-258/Qmarkdownx/blob/main/docs/THEME_FRAMEWORK.md" target="_blank" rel="noopener"><code>docs/THEME_FRAMEWORK.md</code></a>。</p>

            <h3>路线 B：20 行代码写一个可热卸载的 ES Module 扩展</h3>
            <p>任何导出 <code>manifest</code> 与 <code>setup(ctx)</code> 的标准 ES Module，均可在「模块中心 → 第三方扩展」通过本地 <code>.js/.mjs</code>、远程 URL 或代码粘贴热加载，并支持用 <code>settingsSchema</code> 自动生成可视化设置项：</p>
            ${renderCodeBlock('JavaScript · ES Module', sdkCode)}
            <p>完整上下文 API（<code>ctx.addEditorExtension</code>、<code>ctx.registerSidebarPanel</code>、<code>ctx.registerCommand</code>、<code>ctx.storage</code> 等）与脚手架范例见 <a href="https://github.com/QIXIANG-258/Qmarkdownx/blob/main/docs/MODULE_SDK.md" target="_blank" rel="noopener"><code>docs/MODULE_SDK.md</code></a>。</p>
            <div class="qp-callout">
              <strong>安全与恢复：</strong>安装远程/粘贴脚本前会弹出权限确认；若第三方脚本异常，访问 <code>/editor?safe=1</code> 即可跳过全部模块进入纯裸核安全模式。
            </div>
          </section>

          <div class="qp-guide-cta">
            <div>
              <h3>读完了？现在就开始写第一篇</h3>
              <p>所有文档与模块偏好仅存于你的设备本地，无需注册账号。</p>
            </div>
            <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">
              ${ICONS.pen}
              <span>打开在线编辑器</span>
            </a>
          </div>
        </article>
      </div>
    </div>
  `;
}
