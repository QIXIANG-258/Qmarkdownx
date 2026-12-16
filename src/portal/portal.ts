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
    tag: '经典开发',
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
      <p class="qp-mock-p">光标处显露语法，移开即刻呈现排版。无需双栏分屏，专注眼前的每一行。</p>
      <pre class="qp-mock-code">## 微内核约定
- [x] 本体只保留写作、渲染与文件读写
- [x] 其余 13 项能力全部按需懒加载
- [ ] 右上角「模块」随时热插拔</pre>
    `
  },
  {
    id: 'bg',
    label: '叠色背景',
    status: '素纸 Paper × 柔光背景 · 遮罩 74% · 纸面衬底开',
    isBg: true,
    html: `
      <div class="qp-mock-sheet">
        <div class="qp-mock-h1">纯色主题 × 自定义壁纸</div>
        <p class="qp-mock-p">任意壁纸与四套纯色主题叠色融合，辅以模糊与纸面衬底，保持清晰耐看。</p>
        <div class="qp-mock-code">主题: 素纸 Paper · 遮罩: 74% · 纸面衬底: 开</div>
      </div>
    `
  },
  {
    id: 'fim',
    label: 'FIM 补全',
    status: '桌面端本地 GPU (0.5B / 1.5B) · 离线毫秒级',
    isBg: false,
    html: `
      <div class="qp-mock-h1">不打扰的幽灵字补全</div>
      <p class="qp-mock-p">规则 0ms 抢答常见语法，自训本地模型接管表格、公式与段落续写：</p>
      <pre class="qp-mock-code">| 快捷键 | 说明 |
| --- | --- |
| \`Ctrl + K\` | 打开命令面板 |
| \`Ctrl + E\` | <span class="qp-ghost">切换纯净阅读模式 |</span><span class="qp-tab-hint">Tab</span></pre>
    `
  },
  {
    id: 'modules',
    label: '模块扩展',
    status: '已装配 4 / 13 官方模块 · 零冗余依赖',
    isBg: false,
    html: `
      <div class="qp-mock-h1">本体是地基，万物皆模块</div>
      <p class="qp-mock-p">标准 ES Module 契约，几行代码即可扩展顶栏、侧栏与渲染管线：</p>
      <pre class="qp-mock-code">export default {
  manifest: { id: 'my-ext', name: '我的扩展', version: '1.0.0' },
  setup(ctx) { ctx.registerSlot('topRight', myButton); }
};</pre>
    `
  }
];

const MODULE_GROUPS = [
  {
    title: '阅读与导航',
    summary: '实时目录跳转与书籍级纯净精读视图。',
    chips: ['标题大纲', '纯净阅读']
  },
  {
    title: '写作增强',
    summary: '从静心码字到毫秒级本地幽灵字续写。',
    chips: ['FIM 语法补全', '字数统计', '打字机专注', '命令面板']
  },
  {
    title: '扩展语法',
    summary: '理工笔记、技术文档与博客一站覆盖。',
    chips: ['LaTeX 公式', '代码高亮', 'GFM 表格', 'YAML 属性卡']
  },
  {
    title: '外观定制',
    summary: '四套纯色主题与壁纸自由叠色，内置四款字体。',
    chips: ['主题与背景叠色', '开源等宽字体', '自定义 CSS']
  },
  {
    title: '文件与导出',
    summary: '本地目录管理、防裂图压缩与成品导出。',
    chips: ['本地文件夹', '图片托管', 'HTML / PDF']
  },
  {
    title: '开放生态',
    summary: '第三方热加载扩展，支持配置快照与安全兜底。',
    chips: ['第三方 ESM', '配置快照', '安全模式'],
    isEco: true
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
        <div>Qmarkdownx · 开源微内核 Markdown 写作机器（MIT）</div>
        <div class="qp-footer-links">
          <a href="/editor" data-qp-nav="/editor">在线编辑器</a>
          <a href="/guide" data-qp-nav="/guide">使用指南</a>
          <a href="https://github.com/QIXIANG-258/Qmarkdownx" target="_blank" rel="noopener">GitHub</a>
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
            极简实时渲染内核，13 个功能模块按需懒加载。可保持零扩展极致轻简，也能随时装配成你的专属写作工坊。
          </p>
          <div class="qp-hero-cta">
            <a class="qp-btn qp-btn-primary qp-btn-lg" href="/editor" data-qp-nav="/editor">${hasEditorMounted ? '继续在线写作' : '立即在线写作'}</a>
            <a class="qp-btn qp-btn-lg" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">下载 Windows 桌面端</a>
            <a class="qp-btn qp-btn-lg" href="/guide" data-qp-nav="/guide">使用指南</a>
          </div>
          <div class="qp-metrics">
            <div class="qp-metric"><strong>5.5 MB</strong><span>Windows 安装包</span></div>
            <div class="qp-metric"><strong>13 个</strong><span>官方懒加载模块</span></div>
            <div class="qp-metric"><strong>4 款</strong><span>内置开源字体</span></div>
            <div class="qp-metric"><strong>0.5B / 1.5B</strong><span>本地 FIM 模型</span></div>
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
            <a href="/editor" data-qp-nav="/editor" class="qp-inline-link">亲自试试 →</a>
          </div>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">PHILOSOPHY</div>
          <h2>克制的设计，把选择权留给写作者</h2>
        </div>
        <div class="qp-pillars-3">
          <article class="qp-pillar">
            <div class="qp-pillar-num">01 · 微内核</div>
            <h3>用多少，装多少</h3>
            <p>未开启的模块零下载、零内存占用，随时一键热插拔。</p>
          </article>
          <article class="qp-pillar">
            <div class="qp-pillar-num">02 · 书桌氛围</div>
            <h3>纯色与壁纸自由叠色</h3>
            <p>四套纸墨主题可融合任意背景图，清晰护眼不花哨。</p>
          </article>
          <article class="qp-pillar">
            <div class="qp-pillar-num">03 · 开放扩展</div>
            <h3>开放契约与安全兜底</h3>
            <p>支持第三方 ES Module 热挂载、快照迁移与纯裸核安全模式。</p>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">WEB & DESKTOP</div>
          <h2>两个形态，各司其职</h2>
          <p>核心写作与 13 个模块完全一致，区别只在轻重边界。</p>
        </div>
        <div class="qp-compare">
          <article class="qp-edition">
            <div class="qp-ed-top">
              <h3>Web 在线版</h3>
              <span class="qp-chip">打开即写 · 零安装</span>
            </div>
            <p class="qp-ed-pitch">适合随时起稿、临时预览与跨设备轻度写作，浏览器零大模型负担。</p>
            <ul class="qp-ed-list">
              <li>免安装，打开浏览器即可写作</li>
              <li>内置零延迟规则补全，可选接本机 Ollama 或 API</li>
              <li>数据仅保存在本地浏览器，无需登录</li>
            </ul>
            <div class="qp-ed-foot">
              <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">打开 Web 编辑器</a>
              <a class="qp-text-link" href="/guide#g-editions" data-qp-nav="/guide#g-editions">查看详细对比 →</a>
            </div>
          </article>

          <article class="qp-edition is-accent">
            <div class="qp-ed-top">
              <h3>Windows 桌面端</h3>
              <span class="qp-chip">5.5 MB · 本地离线 AI</span>
            </div>
            <p class="qp-ed-pitch">面向日常主力写作：原生磁盘读写，并内置一键托管的本地 GPU 智能补全。</p>
            <ul class="qp-ed-list">
              <li>双击直开本地 <code>.md</code>，原生保存与拖拽</li>
              <li>内置自训 <code>0.5B</code> / <code>1.5B</code> 模型，离线 GPU 毫秒级续写</li>
              <li>纯微内核安装包，AI 引擎与模型按需下载</li>
            </ul>
            <div class="qp-ed-foot">
              <a class="qp-btn qp-btn-primary" href="https://github.com/QIXIANG-258/Qmarkdownx/releases/latest" target="_blank" rel="noopener">下载桌面端 (v0.3.0)</a>
              <a class="qp-text-link" href="/guide#g-fim" data-qp-nav="/guide#g-fim">本地 AI 配置指南 →</a>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="qp-section">
      <div class="qp-container">
        <div class="qp-sec-head">
          <div class="qp-kicker">TYPOGRAPHY</div>
          <h2>四款开源字体，开箱即好看</h2>
          <p>全部内置离线可用，点击试看排版手感。</p>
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
        <div class="qp-sec-head-row">
          <div class="qp-sec-head" style="margin-bottom:0;">
            <div class="qp-kicker">MODULAR ECOSYSTEM</div>
            <h2>13 个官方模块，按需拼装</h2>
            <p>所有细节与参数说明均收纳在使用指南，保持主界面清爽克制。</p>
          </div>
          <a class="qp-text-link" href="/guide#g-modules" data-qp-nav="/guide#g-modules">查看全部模块清册 →</a>
        </div>
        <div class="qp-group-grid">
          ${MODULE_GROUPS.map(
            (g) => `
            <article class="qp-group-card${g.isEco ? ' is-eco' : ''}">
              <h3>${escapeHtml(g.title)}</h3>
              <p>${escapeHtml(g.summary)}</p>
              <div class="qp-chip-row">
                ${g.chips.map((c) => `<span class="qp-mini-chip">${escapeHtml(c)}</span>`).join('')}
              </div>
            </article>`
          ).join('')}
        </div>

        <div class="qp-cta-banner">
          <div>
            <h3>现在就开始写第一篇</h3>
            <p>无需注册账号，所有文稿与配置仅存于你的设备本地。</p>
          </div>
          <div class="qp-row-gap" style="flex-wrap:wrap;">
            <a class="qp-btn" href="/guide" data-qp-nav="/guide">使用指南</a>
            <a class="qp-btn qp-btn-primary" href="/editor" data-qp-nav="/editor">进入在线编辑器</a>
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
          <li><a href="#g-editions">1. Web 版与桌面端区别</a></li>
          <li><a href="#g-start">2. 快速开始与装配方案</a></li>
          <li><a href="#g-shortcuts">3. 视图切换与快捷键</a></li>
          <li><a href="#g-modules">4. 13 个官方模块清册</a></li>
          <li><a href="#g-theme">5. 主题、背景图与字体</a></li>
          <li><a href="#g-fim">6. FIM 语法补全配置</a></li>
          <li><a href="#g-images">7. 图片防裂图与导出</a></li>
          <li><a href="#g-sdk">8. 第三方扩展与安全模式</a></li>
        </ul>
      </aside>

      <article class="qp-guide-doc">
        <div class="qp-kicker">QMARKDOWNX DOCUMENTATION</div>
        <h1>使用指南</h1>
        <p class="qp-guide-intro">
          这份指南收纳了 Qmarkdownx Web 在线版与 Windows 桌面端的完整差异、13 个官方模块说明、主题叠色定制、本地 FIM 补全配置与第三方扩展开发规范。
        </p>

        <section class="qp-guide-sec" id="g-editions">
          <h2>1. Web 在线版与 Windows 桌面端详细区别</h2>
          <p>两端共享同一套微内核与 13 个官方模块，仅在文件能力与 AI 推理边界上按平台特性分工：</p>
          <table class="qp-guide-table">
            <thead>
              <tr><th>对比维度</th><th>Web 在线版</th><th>Windows 桌面端 (Tauri 2)</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>获取与启动</strong></td><td>浏览器访问 <code>qmarkdownx.qxtime.dev/editor</code>，零安装</td><td>NSIS 安装版（5.5 MB）或绿色便携 ZIP（4.0 MB），启动直达编辑器</td></tr>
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
              <tr><td><strong>全功能工坊</strong></td><td>13</td><td>一键启用 LaTeX 公式、多语言代码高亮、表格、YAML、FIM 补全与图片导出。</td></tr>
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
          <h2>4. 模块中心与 13 个官方模块清册</h2>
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
          <h2>5. 主题、自定义背景图与开源字体</h2>
          <p>开启「主题、背景与字体」模块后，点击顶栏调色盘图标打开定制面板：</p>
          <h3>纯色主题 × 自定义背景图</h3>
          <ul>
            <li><strong>4 套纯色底盘</strong>：素纸 Paper、墨夜 Ink Night、报刊 Newsprint、冷灰 Slate，支持 JSON 主题包导入与导出。</li>
            <li><strong>背景图层</strong>：内置手账点阵 / 方格稿纸 / 柔光晕染三款零外链纹理，亦支持上传本地图片（自动压缩为轻量 WebP 持久保存）或粘贴图片直链。</li>
            <li><strong>实时融合调节</strong>：可调纯色遮罩浓度（切换亮/暗纯色时背景同步变色调和）、背景模糊度、铺满/完整/平铺，以及「居中纸面衬底」保障文字对比度。</li>
          </ul>
          <h3>四款自托管开源字体</h3>
          <p>全部采用精简 WOFF2 自托管打包（Web 与桌面端离线可用，未选中字体零流量消耗），默认搭载 <strong>Maple Mono</strong>，同时内置 <strong>JetBrains Mono</strong>、<strong>Geist Mono</strong>、<strong>Iosevka</strong>、系统无衬线、书籍衬线与自定义本机字体。</p>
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
          <pre class="qp-guide-pre">ollama create qmarkdownx-fim -f Modelfile
$env:OLLAMA_ORIGINS="*"; ollama serve</pre>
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
          <h2>8. 第三方模块开发与安全模式</h2>
          <p>任何导出 <code>manifest</code> 与 <code>setup(ctx)</code> 的标准 ES Module，均可在「模块中心 → 第三方扩展」通过本地文件、远程 URL 或代码粘贴热加载：</p>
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
            <strong>安全与恢复：</strong>安装远程/粘贴脚本前会弹出权限确认；若第三方脚本异常，访问 <code>/editor?safe=1</code> 即可跳过全部模块进入纯裸核安全模式。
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
