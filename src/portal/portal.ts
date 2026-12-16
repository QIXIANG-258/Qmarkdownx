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

const FONT_SAMPLES: Record<string, { name: string; tag: string; stack: string; code: string }> = {
  maple: {
    name: 'Maple Mono',
    tag: '默认',
    stack: '"Maple Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const mode = "素纸轻写"; // 0123456789 != => ->\nexport default { manifest: { id: "themes" }, setup(ctx) {} };'
  },
  jetbrains: {
    name: 'JetBrains Mono',
    tag: '开发经典',
    stack: '"JetBrains Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const mode = "精确高效"; // 0123456789 != => ->\nexport default { manifest: { id: "outline" }, setup(ctx) {} };'
  },
  geist: {
    name: 'Geist Mono',
    tag: '几何极简',
    stack: '"Geist Mono", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const mode = "现代克制"; // 0123456789 != => ->\nexport default { manifest: { id: "reader" }, setup(ctx) {} };'
  },
  iosevka: {
    name: 'Iosevka',
    tag: '修长紧凑',
    stack: '"Iosevka", "PingFang SC", "Microsoft YaHei UI", monospace',
    code: 'const mode = "高密排版"; // 0123456789 != => ->\nexport default { manifest: { id: "fim-copilot" }, setup(ctx) {} };'
  }
};

const HERO_DEMOS = [
  {
    id: 'live',
    label: '实时写作',
    status: '写作模式 · 极简裸核 · Maple Mono',
    isBg: false,
    html: `
      <div class="qp-mock-h1">一张安静的 Markdown 素纸</div>
      <p class="qp-mock-p">光标所在行展露源码标记，移开后即刻呈现整洁的排版与行内样式。无需双栏分屏来回扫视，专注当下写下的每一句。</p>
      <pre class="qp-mock-code">## 微内核约定
- [x] 本体仅保留编辑、渲染与本地文件读写
- [x] 其余 13 项扩展全部动态懒加载
- [ ] 在右上角「模块」中按需热插拔</pre>
    `
  },
  {
    id: 'bg',
    label: '叠色背景图',
    status: '素纸 Paper × 柔光背景 · 遮罩 74% · 纸面衬底开',
    isBg: true,
    html: `
      <div class="qp-mock-sheet">
        <div class="qp-mock-h1">纯色主题与自定义图片自由组合</div>
        <p class="qp-mock-p">上传任意本地壁纸或填入图片直链，与「素纸 / 墨夜 / 报刊 / 冷灰」四套纯色底盘叠色融合。配合遮罩浓度、高斯模糊与居中纸面衬底，既保留画面氛围，又不牺牲文字对比度。</p>
        <div class="qp-mock-code">主题底盘: 素纸 Paper | 遮罩浓度: 74% | 纸面衬底: 开启</div>
      </div>
    `
  },
  {
    id: 'fim',
    label: 'FIM 语法补全',
    status: '桌面端本地 GPU (0.5B / 1.5B) · 离线毫秒级',
    isBg: false,
    html: `
      <div class="qp-mock-h1">光标处无打扰的幽灵字补全</div>
      <p class="qp-mock-p">基于自训 Qwen2.5-Coder FIM 模型与零延迟规则引擎，识别上下文表格、公式、围栏代码块与中英写作续写：</p>
      <pre class="qp-mock-code">| 快捷键 | 说明 |
| --- | --- |
| \`Ctrl + K\` | 打开命令面板 |
| \`Ctrl + E\` | <span class="qp-ghost">切换纯净阅读模式 |</span><span class="qp-tab-hint">Tab 接受</span></pre>
    `
  },
  {
    id: 'modules',
    label: '微内核模块',
    status: '已装配 4 / 13 官方模块 · 0 冗余依赖',
    isBg: false,
    html: `
      <div class="qp-mock-h1">本体是地基，万物皆模块</div>
      <p class="qp-mock-p">未开启的 KaTeX 公式、多语言高亮、纯净阅读与本地工作区均不下载也不占内存。模块中心采用紧凑单行与点击「?」展开说明，清爽不拥挤。</p>
      <pre class="qp-mock-code">export default {
  manifest: { id: 'my-ext', name: '我的扩展', version: '1.0.0' },
  setup(ctx) { ctx.registerSlot('topRight', myButton); }
};</pre>
    `
  }
];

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
  const dark = isDarkPortal();
  root.setAttribute('data-portal-dark', dark ? '1' : '0');
  document.documentElement.setAttribute('data-portal-dark', dark ? '1' : '0');

  const editorLabel = hasEditorMounted ? '返回写作' : '在线写作';

  const headerHtml = `
    <header class="qp-nav">
      <div class="qp-nav-inner">
        <a class="qp-brand" href="/" data-qp-nav="/">
          <span class="qp-brand-mark">Qx</span>
          <span>Qmarkdownx</span>
          <span class="qp-ver">v0.3</span>
        </a>
        <nav class="qp-nav-links" aria-label="主导航">
          <a class="qp-nav-link${page === 'home' ? ' is-active' : ''}" href="/" data-qp-nav="/">产品概览</a>
          <a class="qp-nav-link${page === 'guide' ? ' is-active' : ''}" href="/guide" data-qp-nav="/guide">使用指南</a>
          <a class="qp-nav-link" href="https://github.com/QIXIANG-258/Qmarkdownx" target="_blank" rel="noopener">GitHub</a>
          <a class="qp-nav-link" href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener">FIM 模型</a>
        </nav>
        <div class="qp-nav-actions">
          <button type="button" class="qp-btn qp-theme-btn" id="qp-toggle-dark" title="切换亮/暗外观" aria-label="切换亮/暗外观">${dark ? '亮' : '暗'}</button>
          <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">${editorLabel}</a>
        </div>
      </div>
    </header>
  `;

  const footerHtml = `
    <footer class="qp-footer">
      <div class="qp-container qp-footer-inner">
        <div>Qmarkdownx · 开源微内核 Markdown 写作机器（MIT License）</div>
        <div class="qp-footer-links">
          <a href="/editor" data-qp-nav="/editor">在线编辑器</a>
          <a href="/guide" data-qp-nav="/guide">使用指南</a>
          <a href="https://github.com/QIXIANG-258/Qmarkdownx" target="_blank" rel="noopener">GitHub 源码</a>
          <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B" target="_blank" rel="noopener">FIM-0.5B</a>
          <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener">FIM-1.5B</a>
          <a href="https://universe.qxtime.dev/">返回导航站点</a>
        </div>
      </div>
    </footer>
  `;

  const bodyHtml = page === 'guide' ? buildGuideHtml() : buildHomeHtml(hasEditorMounted);

  root.innerHTML = `<div class="qp-shell">${headerHtml}<main>${bodyHtml}</main>${footerHtml}</div>`;

  // Bind SPA navigation links
  root.querySelectorAll<HTMLAnchorElement>('[data-qp-nav]').forEach((a) => {
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      navigate(a.getAttribute('data-qp-nav') || '/');
    });
  });

  // Theme switch
  root.querySelector('#qp-toggle-dark')?.addEventListener('click', () => {
    const next = root.getAttribute('data-portal-dark') !== '1';
    setDarkPortal(root, next);
    const btn = root.querySelector('#qp-toggle-dark');
    if (btn) btn.textContent = next ? '亮' : '暗';
  });

  // Home interactive controls
  if (page === 'home') {
    let activeDemo = HERO_DEMOS[0].id;
    const renderDemo = () => {
      const demo = HERO_DEMOS.find((d) => d.id === activeDemo) || HERO_DEMOS[0];
      const stage = root.querySelector('#qp-hero-stage') as HTMLElement | null;
      const foot = root.querySelector('#qp-hero-foot') as HTMLElement | null;
      if (stage) {
        stage.className = 'qp-win-stage' + (demo.isBg ? ' is-bg-demo' : '');
        stage.innerHTML = demo.html;
      }
      if (foot) foot.textContent = demo.status;
      root.querySelectorAll<HTMLButtonElement>('[data-hero-demo]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.heroDemo === activeDemo);
      });
    };
    root.querySelectorAll<HTMLButtonElement>('[data-hero-demo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeDemo = btn.dataset.heroDemo || 'live';
        renderDemo();
      });
    });
    renderDemo();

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
}

function buildHomeHtml(hasEditorMounted: boolean): string {
  return `
    <section class="qp-hero">
      <div class="qp-container qp-hero-grid">
        <div>
          <div class="qp-kicker">MICROKERNEL MARKDOWN · OPEN SOURCE</div>
          <h1>本体是一张安静的纸，<br/>其余能力皆可插拔。</h1>
          <p class="qp-hero-lead">
            Qmarkdownx 以极简实时渲染内核为地基，将大纲、纯净阅读、背景叠色主题、公式、代码高亮与 FIM 语法补全全部拆分为按需懒加载模块。你可以保持 0 扩展极速裸核，也能一键装配为完整的个人写作工坊。
          </p>
          <div class="qp-hero-cta">
            <a class="qp-btn qp-btn-primary qp-btn-lg" href="/editor" data-qp-nav="/editor">${hasEditorMounted ? '继续在线写作' : '立即在线写作'}</a>
            <a class="qp-btn qp-btn-lg" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">下载 Windows 桌面端</a>
            <a class="qp-btn qp-btn-lg" href="/guide" data-qp-nav="/guide">使用指南</a>
          </div>
          <div class="qp-metrics">
            <div class="qp-metric"><strong>6.5 MB</strong><span>Windows 原生端</span></div>
            <div class="qp-metric"><strong>13 个</strong><span>官方懒加载模块</span></div>
            <div class="qp-metric"><strong>4 款</strong><span>内置开源等宽字体</span></div>
            <div class="qp-metric"><strong>0.5B / 1.5B</strong><span>自训本地 FIM 模型</span></div>
          </div>
        </div>

        <div class="qp-window" aria-label="Qmarkdownx 界面功能预览">
          <div class="qp-win-bar">
            <span class="qp-win-dots" aria-hidden="true"><i></i><i></i><i></i></span>
            <div class="qp-win-tabs">
              ${HERO_DEMOS.map(
                (d, idx) => `<button type="button" class="qp-win-tab${idx === 0 ? ' is-active' : ''}" data-hero-demo="${d.id}">${escapeHtml(d.label)}</button>`
              ).join('')}
            </div>
          </div>
          <div class="qp-win-stage" id="qp-hero-stage"></div>
          <div class="qp-win-foot">
            <span id="qp-hero-foot"></span>
            <a href="/editor" data-qp-nav="/editor" style="color:var(--qmx-accent);text-decoration:none;font-weight:600;">去编辑器亲自试试 →</a>
          </div>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">ARCHITECTURE</div>
          <h2>克制的设计选择，把决定权还给写作者</h2>
          <p>不做臃肿的全家桶，也不强迫接受固定工作流。每一个功能模块都清楚说明依赖体积与开关代价。</p>
        </div>
        <div class="qp-pillars">
          <article class="qp-pillar">
            <div class="qp-pillar-num">01 / MICROKERNEL</div>
            <h3>极简裸核 × 真正懒加载</h3>
            <p>首次打开可自由选择「极简裸核」「轻量写作」「全功能工坊」或逐个勾选。未开启的 KaTeX、代码高亮与阅读器脚本不会下载，随时在模块中心热插拔。</p>
          </article>
          <article class="qp-pillar">
            <div class="qp-pillar-num">02 / ATMOSPHERE</div>
            <h3>纯色主题与自定义图片自由叠色</h3>
            <p>保留素纸、墨夜、报刊、冷灰四套纯色底盘，同时原生支持上传本地背景图或粘贴直链，通过遮罩浓度、模糊度与居中纸面衬底调出清晰耐看的专属书桌。</p>
          </article>
          <article class="qp-pillar">
            <div class="qp-pillar-num">03 / DUAL EDITION</div>
            <h3>Web 极速轻写 × Windows 桌面本地 AI</h3>
            <p>Web 端零大模型下载负担，专注打开即写；Tauri 2 Windows 桌面端仅 6.2 MB，支持原生本地读写、拖拽、自动续写，并内置一键下载与 Vulkan GPU 本地 FIM 补全引擎。</p>
          </article>
          <article class="qp-pillar">
            <div class="qp-pillar-num">04 / EXTENSIBLE</div>
            <h3>开放第三方 ES Module 生态</h3>
            <p>支持从本地 .js/.mjs 文件、远程 ESM URL 或直接粘贴代码热挂载扩展；提供统一顶栏、侧栏、底栏与渲染钩子，以及 ?safe=1 纯裸核安全模式兜底。</p>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">TYPOGRAPHY</div>
          <h2>四款自托管开源字体，默认即好看</h2>
          <p>全部采用精简 WOFF2 自托管打包（Web 与桌面端离线可用，未选中字体零流量消耗），点击下方实时预览：</p>
        </div>
        <div class="qp-typo-box">
          <div class="qp-typo-btns">
            ${Object.entries(FONT_SAMPLES)
              .map(
                ([id, f], idx) => `
              <button type="button" class="qp-typo-btn${idx === 0 ? ' is-active' : ''}" data-typo-pick="${id}">
                <span>${escapeHtml(f.name)}</span>
                <small style="font-family:var(--qmx-font-mono);font-size:11px;opacity:0.78;">${escapeHtml(f.tag)}</small>
              </button>`
              )
              .join('')}
          </div>
          <div class="qp-typo-stage">
            <div class="qp-typo-sample-title" id="qp-typo-title"></div>
            <div class="qp-typo-sample-code" id="qp-typo-code"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">WEB VS DESKTOP · LOCAL FIM AI</div>
          <h2>双端分工明确，配合自训 Qmarkdownx-FIM 模型</h2>
          <p>为了不让浏览器每次重新下载数百 MB 模型权重，Web 端与桌面端在 FIM 语法补全上采用最合理的边界划分。</p>
        </div>
        <div class="qp-compare">
          <article class="qp-edition">
            <div class="qp-ed-top">
              <h3>Web 在线版</h3>
              <span class="qp-chip">即开即写 · 零安装</span>
            </div>
            <ul class="qp-ed-list">
              <li>浏览器直接访问 <code>qmarkdownx.qxtime.dev/editor</code>，零配置上手</li>
              <li>内置 0 延迟 Markdown 语法规则补全（表头、代码块闭合、公式括号等）</li>
              <li>支持直连本机 Ollama（加载自训 GGUF）或任意 OpenAI 兼容 API</li>
              <li>支持 File System Access 挂载本地文件夹，自动 WebP 图片压缩</li>
            </ul>
            <div style="margin-top:auto;padding-top:8px;">
              <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">打开 Web 编辑器</a>
            </div>
          </article>

          <article class="qp-edition is-accent">
            <div class="qp-ed-top">
              <h3>Windows 桌面端 (Tauri 2)</h3>
              <span class="qp-chip">6.2 MB · 本地 GPU</span>
            </div>
            <ul class="qp-ed-list">
              <li>启动直达写作界面，原生打开/原地保存、记住上次文档与资源管理器拖入</li>
              <li>内置本地 GGUF 模型管家：一键下载 <code>llama-server</code> 与自训 <code>FIM-0.5B</code>（极速轻量）或 <code>FIM-1.5B</code>（推荐高精度）</li>
              <li>自动识别 RTX / 核显 Vulkan GPU 加速，离线毫秒级幽灵字续写，退出自动释放</li>
              <li>支持导入你自己在 Colab 训练的任意自定义 GGUF 模型</li>
            </ul>
            <div class="qp-row-gap" style="margin-top:auto;padding-top:8px;flex-wrap:wrap;">
              <a class="qp-btn qp-btn-primary" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">下载桌面端 (v0.3.0)</a>
              <a class="qp-btn" href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B" target="_blank" rel="noopener">FIM-1.5B 权重</a>
              <a class="qp-btn" href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B" target="_blank" rel="noopener">FIM-0.5B 权重</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">MODULAR ECOSYSTEM</div>
          <h2>13 个官方懒加载模块一览</h2>
          <p>每个模块都可在编辑器右上角「模块」中一键启停，点击模块旁的「?」即可查看说明，保持界面干净不拥挤。</p>
        </div>
        <div class="qp-mod-grid">
          ${BUILTIN_MODULES.map(
            (b) => `
            <article class="qp-mod-tile">
              <div class="qp-mod-tile-head">
                <strong>${escapeHtml(b.manifest.name)}</strong>
                <span class="qp-mod-tile-cat">${escapeHtml(CATEGORY_TEXT[b.manifest.category] || b.manifest.category)}</span>
              </div>
              <p>${escapeHtml(b.manifest.description)}</p>
            </article>`
          ).join('')}
          <article class="qp-mod-tile is-eco">
            <div class="qp-mod-tile-head">
              <strong>第三方 ES Module 扩展</strong>
              <span class="qp-mod-tile-cat">开放生态</span>
            </div>
            <p>支持本地 .js/.mjs 文件、远程 ESM URL 与在线代码热加载，导出 manifest 与 setup(ctx) 即可挂载。</p>
            <a class="qp-mod-tile-link" href="/guide#g-sdk" data-qp-nav="/guide#g-sdk">查看扩展开发契约 →</a>
          </article>
          <article class="qp-mod-tile is-eco">
            <div class="qp-mod-tile-head">
              <strong>安全模式与配置快照</strong>
              <span class="qp-mod-tile-cat">可靠兜底</span>
            </div>
            <p>任何异常均可通过 ?safe=1 退回纯裸核；模块与主题偏好支持导出为单份 JSON 快照跨设备恢复。</p>
            <a class="qp-mod-tile-link" href="/editor?safe=1" data-qp-nav="/editor?safe=1">了解裸核安全模式 →</a>
          </article>
        </div>
        <div class="qp-cta-banner">
          <div>
            <h3>想深入了解快捷键、自定义背景图与本地 FIM 配置？</h3>
            <p>使用指南收录了从极简写作到桌面端本地模型配置、第三方模块开发的完整步骤。</p>
          </div>
          <div class="qp-row-gap" style="flex-wrap:wrap;">
            <a class="qp-btn" href="/guide" data-qp-nav="/guide">查看使用指南</a>
            <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">进入编辑器</a>
          </div>
        </div>
      </div>
    </section>
  `;
}

function buildGuideHtml(): string {
  return `
    <div class="qp-guide-wrap">
      <aside class="qp-guide-toc" aria-label="使用指南目录">
        <div class="qp-toc-title">GUIDE / 目录</div>
        <ul class="qp-toc-list">
          <li><a href="#g-start">1. 快速开始与装配方案</a></li>
          <li><a href="#g-shortcuts">2. 视图切换与快捷键</a></li>
          <li><a href="#g-modules">3. 模块中心与热插拔</a></li>
          <li><a href="#g-theme">4. 主题、背景图与字体</a></li>
          <li><a href="#g-fim">5. FIM 语法补全配置</a></li>
          <li><a href="#g-images">6. 图片与多格式导出</a></li>
          <li><a href="#g-sdk">7. 第三方模块与安全模式</a></li>
        </ul>
      </aside>

      <article class="qp-guide-doc">
        <div class="qp-kicker">QMARKDOWNX DOCUMENTATION</div>
        <h1>使用指南</h1>
        <p class="qp-guide-intro">
          这份指南覆盖 Qmarkdownx Web 在线版与 Windows 桌面端的日常写作、主题叠色背景定制、自训本地 FIM 补全引擎配置以及第三方扩展开发。
        </p>

        <section class="qp-guide-sec" id="g-start">
          <h2>1. 快速开始与初始装配方案</h2>
          <p>首次进入 <code>/editor</code>（或启动桌面端）时，Qmarkdownx 会给出三套预设方案与自由勾选面板，明确告知每套方案的优势与取舍：</p>
          <table class="qp-guide-table">
            <thead>
              <tr><th>方案</th><th>模块数</th><th>适用场景</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>极简裸核</strong></td><td>0</td><td>最快启动、零额外依赖，只有纯素纸与实时 Markdown 渲染。</td></tr>
              <tr><td><strong>轻量写作（推荐）</strong></td><td>4</td><td>开启标题大纲、纯净阅读、主题背景字体与字数统计，兼顾轻快与长文顺手。</td></tr>
              <tr><td><strong>全功能工坊</strong></td><td>13</td><td>一键启用 LaTeX 公式、多语言代码高亮、表格、YAML、FIM 补全与图片导出。</td></tr>
            </tbody>
          </table>
          <div class="qp-callout">
            任何时候都可以点击编辑器右上角「模块」，一键切换方案或单独启停任意模块；所有偏好自动保存在本地。
          </div>
        </section>

        <section class="qp-guide-sec" id="g-shortcuts">
          <h2>2. 视图切换与常用快捷键</h2>
          <p>顶栏中央提供「写作 / 阅读（需开启纯净阅读模块）/ 源码」三视图切换，常用快捷键如下：</p>
          <table class="qp-guide-table">
            <thead>
              <tr><th>快捷键</th><th>功能</th><th>说明</th></tr>
            </thead>
            <tbody>
              <tr><td><code>Ctrl + O</code></td><td>打开本地 <code>.md</code> 文件</td><td>桌面端调用原生对话框，Web 端支持现代文件句柄</td></tr>
              <tr><td><code>Ctrl + S</code></td><td>原地保存</td><td>已打开本地文件时直接静默写回磁盘</td></tr>
              <tr><td><code>Ctrl + /</code></td><td>写作 / 源码切换</td><td>随时查看原始 Markdown 纯文本</td></tr>
              <tr><td><code>Ctrl + E</code></td><td>纯净阅读模式</td><td>需启用「纯净阅读模式」模块，支持交互勾选任务列表</td></tr>
              <tr><td><code>Ctrl + \\</code></td><td>展开 / 收起左侧栏</td><td>在大纲与本地文件夹树之间切换</td></tr>
              <tr><td><code>Ctrl + K</code></td><td>打开命令面板</td><td>需启用「命令面板与模板片段」模块</td></tr>
              <tr><td><code>Tab</code> / <code>Esc</code></td><td>接受 / 忽略幽灵字补全</td><td>开启「FIM 语法补全」模块后生效</td></tr>
            </tbody>
          </table>
        </section>

        <section class="qp-guide-sec" id="g-modules">
          <h2>3. 模块中心与热插拔</h2>
          <p>点击右上角「模块」即可打开模块中心。为了避免选项密集造成视觉负担：</p>
          <ul>
            <li>每个模块默认仅显示一行「名称 + <code>?</code> + 开关」，界面清爽易扫视。</li>
            <li>点击模块名旁的 <code>?</code> 可展开完整用途说明、依赖体积与版本号。</li>
            <li>模块开启且带有可调参数时，会在开关左侧出现「设置」按钮；点开后，每个细项旁同样配有 <code>?</code> 说明提示符。</li>
            <li>顶部支持关键词即时筛选模块，以及一键切换「裸核 / 轻量 / 全开」。</li>
          </ul>
        </section>

        <section class="qp-guide-sec" id="g-theme">
          <h2>4. 主题、自定义背景图与开源字体</h2>
          <p>开启「主题、背景与字体」模块后，点击顶栏调色盘图标即可打开定制面板：</p>
          <h3>纯色主题 × 自定义背景图自由搭配</h3>
          <ul>
            <li><strong>4 套纯色底盘</strong>：素纸 Paper、墨夜 Ink Night、报刊 Newsprint、冷灰 Slate，支持 JSON 主题包导入与导出。</li>
            <li><strong>背景图层</strong>：可选择零外链内置纹理（手账点阵 / 方格稿纸 / 柔光晕染）、上传任意本地图片（自动在本地压缩为轻量 WebP 持久化保存），或粘贴 <code>https://</code> 图片直链。</li>
            <li><strong>实时融合调节</strong>：通过「纯色遮罩浓度」控制主题色与图片的融合比例（切换亮/暗纯色主题时背景会同步变色调和），配合「背景模糊度」「铺满/完整/平铺」与「居中纸面衬底」，保证任何壁纸下文字依然锐利易读。</li>
          </ul>
          <h3>开源自托管字体</h3>
          <p>默认搭载 <strong>Maple Mono</strong>，并在面板内提供 <strong>Maple Mono</strong>、<strong>JetBrains Mono</strong>、<strong>Geist Mono</strong>、<strong>Iosevka</strong> 四款自托管等宽字体，以及系统无衬线、书籍衬线与自定义本机字体。正文与代码字体支持分别指定并实时预览。</p>
        </section>

        <section class="qp-guide-sec" id="g-fim">
          <h2>5. FIM 语法补全配置</h2>
          <p>启用「FIM 语法补全」模块后，右下角状态栏会出现 <code>FIM</code> 状态芯片，点击即可切换引擎或测试连通性：</p>
          <h3>Windows 桌面端：内置本地 GGUF 模型管家（推荐）</h3>
          <ol>
            <li>点击右下角 <code>FIM</code> 芯片 → 切到「本地模型」。</li>
            <li>在下拉菜单任选 <strong>0.5B</strong>（Q4_K_M 398 MB 极速轻量 / Q8_0 531 MB）或 <strong>1.5B</strong>（Q4_K_M 940 MB 推荐高精度 / Q8_0 1.57 GB），点击「一键下载并启动」。</li>
            <li>自动拉取 Vulkan 推理引擎与所选模型（支持系统代理与断点续传），即可离线享受 GPU 加速的毫秒级幽灵字补全。</li>
            <li>亦支持随时点「导入 GGUF」挂载本地任意自定义微调模型。</li>
          </ol>
          <h3>Web 在线版：零下载三引擎</h3>
          <ul>
            <li><strong>内置规则引擎</strong>：默认开启，0 延迟补全表格分隔线、围栏代码闭合与常见 Markdown 语法结构。</li>
            <li><strong>本机 Ollama</strong>：下载 <a href="https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/tree/main/gguf" target="_blank" rel="noopener">GGUF 与 Modelfile</a>，在本机运行：</li>
          </ul>
          <pre class="qp-guide-pre">ollama create qmarkdownx-fim -f Modelfile
$env:OLLAMA_ORIGINS="*"; ollama serve</pre>
          <ul>
            <li><strong>自定义远程 API</strong>：兼容任何 OpenAI <code>/v1/completions</code> 或 <code>/v1/chat/completions</code> 接口。</li>
          </ul>
        </section>

        <section class="qp-guide-sec" id="g-images">
          <h2>6. 图片防裂图与多格式导出</h2>
          <p>启用「图片托管与导出」模块后，直接 <code>Ctrl + V</code> 粘贴截图或拖拽图片进入编辑器，可在模块「设置」中任选三种存图模式：</p>
          <ul>
            <li><strong>本地工作区 <code>assets/</code></strong>（推荐）：先挂载本地文件夹，粘贴的图片自动压缩为 WebP 并写入同目录 <code>assets/</code>，生成标准相对路径。</li>
            <li><strong>自定义图床 Webhook</strong>：配置 POST 接口与返回 JSON 字段路径，自动上传并写入外链。</li>
            <li><strong>单文件 WebP 内嵌</strong>：直接转为压缩 Data URL 写入文档，发给别人单文件永不裂图。</li>
          </ul>
          <p>顶栏「导出」按钮同时提供裂图体检、独立 HTML 导出与打印/PDF 归档。</p>
        </section>

        <section class="qp-guide-sec" id="g-sdk">
          <h2>7. 第三方模块开发与安全模式</h2>
          <p>任何符合以下契约的标准 ES Module，都可以在「模块中心 → 第三方扩展」通过本地文件、远程 URL 或直接粘贴代码热加载：</p>
          <pre class="qp-guide-pre">export default {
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
};</pre>
          <div class="qp-callout">
            <strong>故障自救：</strong>若某个第三方脚本导致页面异常，访问 <code>/editor?safe=1</code> 即可跳过全部模块进入纯裸核安全模式，再打开模块中心卸载问题扩展。
          </div>
        </section>

        <div class="qp-cta-banner">
          <div>
            <h3>读完了？现在就开始写第一篇</h3>
            <p>所有文档与模块偏好仅存于你的设备本地，无需注册账号。</p>
          </div>
          <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">打开在线编辑器</a>
        </div>
      </article>
    </div>
  `;
}
