import 'katex/dist/katex.min.css';
import './styles/tokens.css';
import './styles/prose.css';
import './styles/app.css';

import type {
  AppSettings,
  OutlineItem,
  QmxCommand,
  QmxExportHook,
  SidebarTab,
  SnippetItem,
  ThemePack,
  ViewMode,
  WorkspaceFileNode
} from './core/types';
import { BUILTIN_THEMES, applyThemeToDocument, validateThemePack } from './core/themes';
import {
  DEFAULT_SETTINGS,
  getAllSnippets,
  loadDraft,
  loadSettings,
  saveDraft,
  saveSettings
} from './core/settings';
import {
  createMarkdownInDirectory,
  downloadTextFile,
  openMarkdownFile,
  openWorkspaceDirectory,
  readFileHandle,
  refreshWorkspaceTree,
  resolveWorkspaceAssetUrl,
  saveMarkdownFile,
  savePastedImage,
  supportsFileSystemAccess
} from './core/fsAdapter';
import {
  buildStandaloneHtmlExport,
  computeDocStats,
  escapeHtml,
  extractOutline,
  renderMarkdownToHtml
} from './core/markdown';
import { createQmxEditor, type QmxEditorHandle } from './core/editor';
import { createPluginAPI } from './core/pluginApi';
import { WELCOME_MARKDOWN } from './core/sampleDoc';

const ICONS = {
  sidebar: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
  folder: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  file: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 19 8"/></svg>',
  save: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
  command: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/></svg>',
  sliders: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
  close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
};

type DrawerTab = 'appearance' | 'css' | 'snippets' | 'open';

interface AppState {
  settings: AppSettings;
  mode: ViewMode;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  drawerOpen: boolean;
  drawerTab: DrawerTab;
  paletteOpen: boolean;
  paletteIndex: number;
  markdown: string;
  fileName: string;
  fileHandle?: FileSystemFileHandle;
  workspaceRootName?: string;
  workspaceRootHandle?: FileSystemDirectoryHandle;
  workspaceTree: WorkspaceFileNode[];
  dirty: boolean;
  cursorLine: number;
  cursorCol: number;
  outline: OutlineItem[];
  runtimeThemes: ThemePack[];
  runtimeCommands: QmxCommand[];
  runtimeSnippets: SnippetItem[];
  exportHooks: QmxExportHook[];
}

const initialMarkdown = loadDraft() ?? WELCOME_MARKDOWN;

const state: AppState = {
  settings: loadSettings(),
  mode: 'live',
  sidebarOpen: window.innerWidth > 900,
  sidebarTab: 'outline',
  drawerOpen: false,
  drawerTab: 'appearance',
  paletteOpen: false,
  paletteIndex: 0,
  markdown: initialMarkdown,
  fileName: '欢迎使用.md',
  workspaceTree: [],
  dirty: false,
  cursorLine: 1,
  cursorCol: 1,
  outline: [],
  runtimeThemes: [],
  runtimeCommands: [],
  runtimeSnippets: [],
  exportHooks: []
};

let editor: QmxEditorHandle;
let toastTimer: number | undefined;
let draftTimer: number | undefined;

function getAllThemes(): ThemePack[] {
  const map = new Map<string, ThemePack>();
  for (const t of [...BUILTIN_THEMES, ...state.settings.customThemes, ...state.runtimeThemes]) {
    map.set(t.id, t);
  }
  return Array.from(map.values());
}

function getActiveTheme(): ThemePack {
  const all = getAllThemes();
  return all.find((t) => t.id === state.settings.themeId) || BUILTIN_THEMES[0];
}

function showToast(msg: string): void {
  const el = document.getElementById('qmx-toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('is-show');
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove('is-show'), 2200);
}

function syncTheme(): void {
  applyThemeToDocument(getActiveTheme(), state.settings.typography, state.settings.customCss);
  const app = document.getElementById('app');
  if (app) {
    app.setAttribute('data-quiet', state.settings.autoHideChrome ? '1' : '0');
  }
}

function persistSettings(): void {
  saveSettings(state.settings);
  syncTheme();
}

/* ── Shell Markup ── */
function mountShell(): void {
  const app = document.getElementById('app');
  if (!app) return;
  app.setAttribute('data-mode', state.mode);
  app.setAttribute('data-sidebar', state.sidebarOpen ? '1' : '0');

  app.innerHTML = `
    <header class="qmx-topbar">
      <div class="qmx-top-left">
        <button type="button" class="qmx-icon-btn" id="btn-sidebar" title="切换侧栏 (Ctrl+\\)" aria-label="切换侧栏">${ICONS.sidebar}</button>
        <div class="qmx-doc-title" id="doc-title">
          <span class="qmx-dirty-dot" aria-hidden="true"></span>
          <span id="doc-title-text">${escapeHtml(state.fileName)}</span>
        </div>
      </div>

      <div class="qmx-mode-seg" role="tablist" aria-label="视图模式">
        <button type="button" class="qmx-mode-btn is-active" data-mode="live" role="tab" aria-selected="true">写作</button>
        <button type="button" class="qmx-mode-btn" data-mode="reader" role="tab" aria-selected="false">阅读</button>
        <button type="button" class="qmx-mode-btn" data-mode="source" role="tab" aria-selected="false">源码</button>
      </div>

      <div class="qmx-top-right">
        <button type="button" class="qmx-btn" id="btn-open-file" title="打开本地 Markdown 文件 (Ctrl+O)">
          ${ICONS.file}<span class="qmx-btn-label">打开</span>
        </button>
        <button type="button" class="qmx-btn" id="btn-save" title="保存 (Ctrl+S)">
          ${ICONS.save}<span class="qmx-btn-label">保存</span>
        </button>
        <button type="button" class="qmx-icon-btn" id="btn-palette" title="命令面板 (Ctrl+K)" aria-label="命令面板">${ICONS.command}</button>
        <button type="button" class="qmx-icon-btn" id="btn-customize" title="外观与开放自定义" aria-label="外观与开放自定义">${ICONS.sliders}</button>
      </div>
    </header>

    <div class="qmx-body">
      <aside class="qmx-sidebar" aria-label="侧边栏">
        <div class="qmx-side-tabs" role="tablist">
          <button type="button" class="qmx-side-tab is-active" data-side-tab="outline">大纲</button>
          <button type="button" class="qmx-side-tab" data-side-tab="files">文件</button>
        </div>
        <div class="qmx-side-pane" id="side-pane"></div>
      </aside>

      <main class="qmx-stage">
        <div class="qmx-editor-host" id="editor-host"></div>
        <div class="qmx-reader-host" id="reader-host" hidden>
          <article class="qmx-reader-prose" id="reader-prose"></article>
        </div>
      </main>
    </div>

    <footer class="qmx-statusbar">
      <div class="qmx-status-group" id="status-stats"></div>
      <div class="qmx-status-group">
        <button type="button" class="qmx-status-toggle" id="toggle-typewriter" title="打字机居中模式">打字机</button>
        <button type="button" class="qmx-status-toggle" id="toggle-focus" title="专注模式（淡化非当前段落）">专注</button>
        <span id="status-cursor">Ln 1, Col 1</span>
      </div>
    </footer>

    <div class="qmx-drawer-backdrop" id="drawer-backdrop"></div>
    <aside class="qmx-drawer" id="drawer" aria-label="外观与自定义面板">
      <div class="qmx-drawer-head">
        <h2>外观与自定义</h2>
        <button type="button" class="qmx-icon-btn" id="btn-close-drawer" aria-label="关闭">${ICONS.close}</button>
      </div>
      <div class="qmx-drawer-tabs" role="tablist">
        <button type="button" class="qmx-drawer-tab is-active" data-drawer-tab="appearance">排版主题</button>
        <button type="button" class="qmx-drawer-tab" data-drawer-tab="css">自定义 CSS</button>
        <button type="button" class="qmx-drawer-tab" data-drawer-tab="snippets">模板片段</button>
        <button type="button" class="qmx-drawer-tab" data-drawer-tab="open">开放扩展</button>
      </div>
      <div class="qmx-drawer-body" id="drawer-body"></div>
    </aside>

    <div class="qmx-palette-backdrop" id="palette-backdrop">
      <div class="qmx-palette" role="dialog" aria-label="命令面板">
        <input type="text" class="qmx-palette-input" id="palette-input" placeholder="输入命令、模板或主题名称…" autocomplete="off" />
        <div class="qmx-palette-list" id="palette-list"></div>
      </div>
    </div>

    <div class="qmx-toast" id="qmx-toast" role="status" aria-live="polite"></div>
  `;
}

/* ── Title / Stats / Outline / Sidebar ── */
function updateHeaderTitle(): void {
  const titleWrap = document.getElementById('doc-title');
  const titleText = document.getElementById('doc-title-text');
  if (titleText) titleText.textContent = state.fileName;
  if (titleWrap) titleWrap.classList.toggle('is-dirty', state.dirty);
  document.title = `${state.dirty ? '• ' : ''}${state.fileName} — Qmarkdownx`;
}

function updateStats(): void {
  const box = document.getElementById('status-stats');
  if (!box) return;
  if (!state.settings.showWordCount) {
    box.textContent = 'Qmarkdownx';
    return;
  }
  const s = computeDocStats(state.markdown);
  box.textContent = `${s.words} 字 · ${s.lines} 行 · 约 ${s.readMinutes} 分钟阅读`;
}

function updateCursorStatus(): void {
  const el = document.getElementById('status-cursor');
  if (el) el.textContent = `Ln ${state.cursorLine}, Col ${state.cursorCol}`;
  const tw = document.getElementById('toggle-typewriter');
  const fc = document.getElementById('toggle-focus');
  if (tw) tw.classList.toggle('is-on', state.settings.typewriterMode);
  if (fc) fc.classList.toggle('is-on', state.settings.focusMode);
}

function renderSidebar(): void {
  const pane = document.getElementById('side-pane');
  if (!pane) return;

  document.querySelectorAll<HTMLButtonElement>('[data-side-tab]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.sideTab === state.sidebarTab);
  });

  if (state.sidebarTab === 'outline') {
    state.outline = extractOutline(state.markdown);
    if (!state.outline.length) {
      pane.innerHTML = '<div class="qmx-empty-hint">暂无标题大纲。<br>在文档中输入 <code># 标题</code> 即可自动生成结构目录。</div>';
      return;
    }
    const ul = document.createElement('ul');
    ul.className = 'qmx-outline-list';
    for (const item of state.outline) {
      const li = document.createElement('li');
      li.className = 'qmx-outline-item';
      li.setAttribute('data-lv', String(item.level));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = item.text;
      btn.title = item.text;
      btn.addEventListener('click', () => jumpToOutline(item));
      li.appendChild(btn);
      ul.appendChild(li);
    }
    pane.innerHTML = '';
    pane.appendChild(ul);
    return;
  }

  // Files tab
  pane.innerHTML = '';
  const actions = document.createElement('div');
  actions.className = 'qmx-files-actions';
  actions.innerHTML = `
    <button type="button" class="qmx-btn qmx-btn-outline" id="btn-open-dir">${ICONS.folder} 打开文件夹</button>
    <button type="button" class="qmx-btn qmx-btn-outline" id="btn-new-file">新建 .md</button>
  `;
  pane.appendChild(actions);

  actions.querySelector('#btn-open-dir')?.addEventListener('click', handleOpenFolder);
  actions.querySelector('#btn-new-file')?.addEventListener('click', handleNewFile);

  if (!state.workspaceRootHandle) {
    const hint = document.createElement('div');
    hint.className = 'qmx-empty-hint';
    hint.innerHTML = supportsFileSystemAccess()
      ? '尚未打开本地文件夹。<br>点击上方「打开文件夹」，直接挂载你的 <code>content/</code> 或笔记目录，支持原地读写与截图自动保存。'
      : '当前浏览器不支持直接挂载文件夹，可通过右上角「打开 / 保存」读写单个 Markdown 文件。';
    pane.appendChild(hint);
    return;
  }

  const rootBadge = document.createElement('div');
  rootBadge.className = 'qmx-tree-dir-label';
  rootBadge.textContent = `工作区 · ${state.workspaceRootName || ''}`;
  pane.appendChild(rootBadge);

  if (!state.workspaceTree.length) {
    const empty = document.createElement('div');
    empty.className = 'qmx-empty-hint';
    empty.textContent = '此文件夹内暂无 .md 文件，可点上方「新建 .md」开始写作。';
    pane.appendChild(empty);
    return;
  }

  const buildTreeList = (nodes: WorkspaceFileNode[]): HTMLUListElement => {
    const ul = document.createElement('ul');
    ul.className = 'qmx-file-tree';
    for (const node of nodes) {
      const li = document.createElement('li');
      if (node.kind === 'directory') {
        li.className = 'qmx-tree-dir';
        const lbl = document.createElement('div');
        lbl.className = 'qmx-tree-dir-label';
        lbl.textContent = node.name;
        li.appendChild(lbl);
        if (node.children) li.appendChild(buildTreeList(node.children));
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'qmx-tree-file' + (node.name === state.fileName ? ' is-current' : '');
        btn.innerHTML = `${ICONS.file}<span>${escapeHtml(node.name)}</span>`;
        btn.title = node.path;
        btn.addEventListener('click', async () => {
          if (!node.handle || node.handle.kind !== 'file') return;
          const content = await readFileHandle(node.handle as FileSystemFileHandle);
          loadDocument(node.name, content, node.handle as FileSystemFileHandle);
          renderSidebar();
        });
        li.appendChild(btn);
      }
      ul.appendChild(li);
    }
    return ul;
  };

  pane.appendChild(buildTreeList(state.workspaceTree));
}

function jumpToOutline(item: OutlineItem): void {
  if (state.mode === 'reader') {
    const prose = document.getElementById('reader-prose');
    const target = prose?.querySelector(`[id="${CSS.escape(item.id)}"]`) as HTMLElement | null;
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else {
    editor.scrollToLine(item.line);
  }
}

/* ── Reader Mode Renderer ── */
function renderReader(): void {
  const prose = document.getElementById('reader-prose');
  if (!prose) return;
  const { html } = renderMarkdownToHtml(state.markdown);
  prose.innerHTML = html;

  // Resolve relative images inside opened workspace folder
  if (state.workspaceRootHandle) {
    prose.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (src && !/^(https?:|data:|blob:)/i.test(src)) {
        resolveWorkspaceAssetUrl(src, state.workspaceRootHandle).then((url) => {
          if (url) img.src = url;
        });
      }
    });
  }

  // Copy code buttons
  prose.querySelectorAll<HTMLButtonElement>('[data-copy-code]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const code = btn.closest('.qmx-code-wrap')?.querySelector('pre code')?.textContent || '';
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = '已复制';
        setTimeout(() => (btn.textContent = '复制'), 1400);
      } catch {
        showToast('复制失败，请手动选中复制');
      }
    });
  });

  // Interactive task checkboxes synced directly back to Markdown source
  prose.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-task-index]').forEach((box) => {
    box.addEventListener('change', () => {
      const idx = Number(box.dataset.taskIndex);
      let seen = 0;
      const updated = state.markdown.replace(/^(\s*[-*+]\s+)\[([ xX])\]/gm, (m, p1: string) => {
        if (seen++ === idx) {
          return `${p1}[${box.checked ? 'x' : ' '}]`;
        }
        return m;
      });
      if (updated !== state.markdown) {
        state.markdown = updated;
        state.dirty = true;
        editor.setValue(updated);
        updateHeaderTitle();
        saveDraft(updated);
      }
    });
  });
}

/* ── Mode Switching ── */
function setMode(nextMode: ViewMode): void {
  state.mode = nextMode;
  const app = document.getElementById('app');
  const edHost = document.getElementById('editor-host');
  const rdHost = document.getElementById('reader-host');
  if (app) app.setAttribute('data-mode', nextMode);

  document.querySelectorAll<HTMLButtonElement>('.qmx-mode-btn').forEach((btn) => {
    const active = btn.dataset.mode === nextMode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  if (nextMode === 'reader') {
    if (edHost) edHost.hidden = true;
    if (rdHost) rdHost.hidden = false;
    renderReader();
  } else {
    if (edHost) edHost.hidden = false;
    if (rdHost) rdHost.hidden = true;
    editor.setLivePreview(nextMode === 'live');
    editor.focus();
  }
}

/* ── Document Loading & File Operations ── */
function loadDocument(name: string, content: string, handle?: FileSystemFileHandle): void {
  state.fileName = name;
  state.fileHandle = handle;
  state.markdown = content;
  state.dirty = false;
  editor.setValue(content);
  updateHeaderTitle();
  updateStats();
  renderSidebar();
  if (state.mode === 'reader') renderReader();
  saveDraft(content);
}

async function handleOpenFile(): Promise<void> {
  try {
    const res = await openMarkdownFile();
    if (!res) return;
    loadDocument(res.name, res.content, res.handle);
    showToast(`已打开 ${res.name}`);
  } catch (err) {
    showToast(`打开失败：${(err as Error).message}`);
  }
}

async function handleOpenFolder(): Promise<void> {
  try {
    const res = await openWorkspaceDirectory();
    if (!res) {
      if (!supportsFileSystemAccess()) {
        showToast('请使用 Chrome / Edge 浏览器以支持本地文件夹直读');
      }
      return;
    }
    state.workspaceRootName = res.rootName;
    state.workspaceRootHandle = res.rootHandle;
    state.workspaceTree = res.tree;
    editor.setWorkspaceHandle(res.rootHandle);
    state.sidebarOpen = true;
    state.sidebarTab = 'files';
    document.getElementById('app')?.setAttribute('data-sidebar', '1');
    renderSidebar();
    showToast(`已挂载文件夹：${res.rootName}`);
  } catch (err) {
    showToast(`挂载文件夹失败：${(err as Error).message}`);
  }
}

async function handleNewFile(): Promise<void> {
  if (state.workspaceRootHandle) {
    const name = window.prompt('请输入新 Markdown 文件名（例如：温江干饭地图.md）：', '新文章.md');
    if (!name || !name.trim()) return;
    try {
      const initial = `# ${name.replace(/\.md$/i, '')}\n\n`;
      const fh = await createMarkdownInDirectory(state.workspaceRootHandle, name, initial);
      state.workspaceTree = await refreshWorkspaceTree(state.workspaceRootHandle);
      loadDocument(fh.name, initial, fh);
      showToast(`已新建 ${fh.name}`);
    } catch (err) {
      showToast(`新建失败：${(err as Error).message}`);
    }
    return;
  }

  loadDocument('未命名.md', '# 未命名文档\n\n');
  showToast('已新建空白文档');
}

async function handleSave(): Promise<void> {
  try {
    const res = await saveMarkdownFile(state.markdown, state.fileName, state.fileHandle);
    if (!res) return;
    state.fileName = res.name;
    if (res.handle) state.fileHandle = res.handle;
    state.dirty = false;
    updateHeaderTitle();
    showToast(res.method === 'disk' ? `已保存到本地：${res.name}` : `已导出下载：${res.name}`);
  } catch (err) {
    showToast(`保存失败：${(err as Error).message}`);
  }
}

function handleExportHtml(): void {
  const title = state.fileName.replace(/\.md$/i, '');
  const html = buildStandaloneHtmlExport(
    title,
    state.markdown,
    getActiveTheme(),
    state.settings.customCss,
    state.exportHooks
  );
  downloadTextFile(html, `${title}.html`, 'text/html;charset=utf-8');
  showToast(`已导出 ${title}.html`);
}

function handlePrintPdf(): void {
  const prevMode = state.mode;
  if (prevMode !== 'reader') renderReader();
  window.print();
}

async function handlePasteImage(file: File): Promise<void> {
  try {
    const saved = await savePastedImage(file, state.workspaceRootHandle);
    editor.insertText(`![图片](${saved.markdownUrl})`);
    showToast(saved.savedToDisk ? `截图已保存到 ${saved.markdownUrl}` : '已内嵌粘贴图片');
  } catch {
    showToast('图片粘贴失败');
  }
}

/* ── Customization Drawer ── */
function setDrawerOpen(open: boolean): void {
  state.drawerOpen = open;
  document.getElementById('drawer')?.classList.toggle('is-open', open);
  document.getElementById('drawer-backdrop')?.classList.toggle('is-open', open);
  if (open) renderDrawerBody();
}

function renderDrawerBody(): void {
  const body = document.getElementById('drawer-body');
  if (!body) return;
  document.querySelectorAll<HTMLButtonElement>('[data-drawer-tab]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.drawerTab === state.drawerTab);
  });

  if (state.drawerTab === 'appearance') {
    const themes = getAllThemes();
    const typo = state.settings.typography;
    body.innerHTML = `
      <div class="qmx-field">
        <div class="qmx-field-row">
          <label>主题预设（支持导入/导出 JSON）</label>
          <div class="qmx-snippet-actions">
            <button type="button" class="qmx-btn qmx-btn-outline" id="btn-export-theme" style="height:26px;font-size:11.5px;">导出当前主题</button>
            <button type="button" class="qmx-btn qmx-btn-outline" id="btn-import-theme" style="height:26px;font-size:11.5px;">导入 JSON</button>
          </div>
        </div>
        <div class="qmx-theme-grid" id="theme-grid"></div>
      </div>

      <div class="qmx-field">
        <label for="sel-font">正文字体</label>
        <select class="qmx-select" id="sel-font">
          <option value="sans" ${typo.fontPreset === 'sans' ? 'selected' : ''}>系统现代无衬线（清晰耐看）</option>
          <option value="serif" ${typo.fontPreset === 'serif' ? 'selected' : ''}>书籍衬线体（长文阅读）</option>
          <option value="mono" ${typo.fontPreset === 'mono' ? 'selected' : ''}>等宽字体（技术笔记）</option>
          <option value="custom" ${typo.fontPreset === 'custom' ? 'selected' : ''}>自定义本机字体名…</option>
        </select>
        <input type="text" class="qmx-input" id="inp-custom-font" placeholder='输入本机字体名，如 "LXGW WenKai"' value="${escapeHtml(typo.customFont)}" ${typo.fontPreset === 'custom' ? '' : 'hidden'} />
      </div>

      <div class="qmx-field">
        <div class="qmx-field-row"><label>字号</label><span class="qmx-val-badge" id="val-fs">${typo.fontSize}px</span></div>
        <input type="range" class="qmx-range" id="rng-fs" min="14" max="22" step="1" value="${typo.fontSize}" />
      </div>

      <div class="qmx-field">
        <div class="qmx-field-row"><label>行高</label><span class="qmx-val-badge" id="val-lh">${typo.lineHeight}</span></div>
        <input type="range" class="qmx-range" id="rng-lh" min="1.45" max="2.15" step="0.05" value="${typo.lineHeight}" />
      </div>

      <div class="qmx-field">
        <div class="qmx-field-row"><label>正文栏宽</label><span class="qmx-val-badge" id="val-mw">${typo.maxWidth}px</span></div>
        <input type="range" class="qmx-range" id="rng-mw" min="600" max="980" step="20" value="${typo.maxWidth}" />
      </div>

      <div class="qmx-field">
        <label>写作专注偏好</label>
        <label class="qmx-field-row" style="font-weight:400;cursor:pointer;">
          <span>打字机居中模式（当前行始终垂直居中）</span>
          <input type="checkbox" id="chk-tw" ${state.settings.typewriterMode ? 'checked' : ''} />
        </label>
        <label class="qmx-field-row" style="font-weight:400;cursor:pointer;">
          <span>专注模式（淡化非当前段落）</span>
          <input type="checkbox" id="chk-focus" ${state.settings.focusMode ? 'checked' : ''} />
        </label>
        <label class="qmx-field-row" style="font-weight:400;cursor:pointer;">
          <span>自动弱化顶部工具栏（鼠标移入恢复）</span>
          <input type="checkbox" id="chk-quiet" ${state.settings.autoHideChrome ? 'checked' : ''} />
        </label>
      </div>
    `;

    const grid = body.querySelector('#theme-grid')!;
    for (const th of themes) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'qmx-theme-card' + (th.id === state.settings.themeId ? ' is-active' : '');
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
        state.settings.themeId = th.id;
        persistSettings();
        renderDrawerBody();
      });
      grid.appendChild(card);
    }

    body.querySelector('#btn-export-theme')?.addEventListener('click', () => {
      const cur = getActiveTheme();
      downloadTextFile(JSON.stringify(cur, null, 2), `qmarkdownx-theme-${cur.id}.json`, 'application/json');
      showToast(`已导出主题包：${cur.name}`);
    });

    body.querySelector('#btn-import-theme')?.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.onchange = async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const parsed = validateThemePack(JSON.parse(await file.text()));
          if (!parsed) {
            showToast('主题 JSON 格式不完整，请参考 docs/CUSTOMIZATION.md');
            return;
          }
          state.settings.customThemes = [
            ...state.settings.customThemes.filter((t) => t.id !== parsed.id),
            parsed
          ];
          state.settings.themeId = parsed.id;
          persistSettings();
          renderDrawerBody();
          showToast(`已导入并启用主题：${parsed.name}`);
        } catch {
          showToast('JSON 解析失败');
        }
      };
      input.click();
    });

    const selFont = body.querySelector('#sel-font') as HTMLSelectElement;
    const inpFont = body.querySelector('#inp-custom-font') as HTMLInputElement;
    selFont.addEventListener('change', () => {
      state.settings.typography.fontPreset = selFont.value as AppSettings['typography']['fontPreset'];
      inpFont.hidden = selFont.value !== 'custom';
      persistSettings();
    });
    inpFont.addEventListener('input', () => {
      state.settings.typography.customFont = inpFont.value;
      persistSettings();
    });

    const bindRange = (id: string, valId: string, suffix: string, assign: (n: number) => void) => {
      const rng = body.querySelector(id) as HTMLInputElement;
      const badge = body.querySelector(valId) as HTMLElement;
      rng.addEventListener('input', () => {
        const n = Number(rng.value);
        badge.textContent = `${n}${suffix}`;
        assign(n);
        persistSettings();
      });
    };
    bindRange('#rng-fs', '#val-fs', 'px', (n) => (state.settings.typography.fontSize = n));
    bindRange('#rng-lh', '#val-lh', '', (n) => (state.settings.typography.lineHeight = n));
    bindRange('#rng-mw', '#val-mw', 'px', (n) => (state.settings.typography.maxWidth = n));

    (body.querySelector('#chk-tw') as HTMLInputElement).addEventListener('change', (e) => {
      state.settings.typewriterMode = (e.target as HTMLInputElement).checked;
      persistSettings();
      updateCursorStatus();
    });
    (body.querySelector('#chk-focus') as HTMLInputElement).addEventListener('change', (e) => {
      state.settings.focusMode = (e.target as HTMLInputElement).checked;
      editor.setFocusMode(state.settings.focusMode);
      persistSettings();
      updateCursorStatus();
    });
    (body.querySelector('#chk-quiet') as HTMLInputElement).addEventListener('change', (e) => {
      state.settings.autoHideChrome = (e.target as HTMLInputElement).checked;
      persistSettings();
    });
    return;
  }

  if (state.drawerTab === 'css') {
    body.innerHTML = `
      <div class="qmx-field">
        <label for="txt-custom-css">实时自定义 CSS（即时生效并自动保存）</label>
        <small>你可以直接覆盖任意 <code>--qmx-*</code> 变量，或精调标题、引用、代码块、表格样式。</small>
        <textarea class="qmx-textarea" id="txt-custom-css" spellcheck="false" placeholder="/* 示例：改强调色与一级标题样式 */&#10;:root {&#10;  --qmx-accent: #9e472a;&#10;}&#10;.cm-qmx-h1, .qmx-reader-prose h1 {&#10;  letter-spacing: 0.02em;&#10;}">${escapeHtml(state.settings.customCss)}</textarea>
      </div>
      <div class="qmx-field-row">
        <button type="button" class="qmx-btn qmx-btn-outline" id="btn-css-example">填入变量示例</button>
        <button type="button" class="qmx-btn qmx-btn-outline" id="btn-css-clear">清空自定义 CSS</button>
      </div>
      <div class="qmx-field">
        <label>常用开放 CSS 变量速查</label>
        <small><code>--qmx-bg</code> / <code>--qmx-ink</code> / <code>--qmx-accent</code> / <code>--qmx-bg-code</code> / <code>--qmx-quote-bar</code> / <code>--qmx-font-body</code> / <code>--qmx-max-width</code></small>
      </div>
    `;
    const txt = body.querySelector('#txt-custom-css') as HTMLTextAreaElement;
    txt.addEventListener('input', () => {
      state.settings.customCss = txt.value;
      persistSettings();
    });
    body.querySelector('#btn-css-example')?.addEventListener('click', () => {
      txt.value = `/* 复古书籍留白风示例 */\n:root {\n  --qmx-accent: #8c3b2b;\n  --qmx-quote-bar: #8c3b2b;\n}\n.cm-qmx-h2, .qmx-reader-prose h2 {\n  border-left: 3px solid var(--qmx-accent);\n  padding-left: 10px;\n}`;
      state.settings.customCss = txt.value;
      persistSettings();
    });
    body.querySelector('#btn-css-clear')?.addEventListener('click', () => {
      txt.value = '';
      state.settings.customCss = '';
      persistSettings();
      showToast('已清空自定义 CSS');
    });
    return;
  }

  if (state.drawerTab === 'snippets') {
    const allSnippets = [...getAllSnippets(state.settings), ...state.runtimeSnippets];
    body.innerHTML = `
      <div class="qmx-field">
        <label>模板与快捷片段（也可按 Ctrl+K 快速插入）</label>
        <div id="snippet-list" style="display:flex;flex-direction:column;gap:8px;"></div>
      </div>
      <div class="qmx-field" style="padding-top:12px;border-top:1px solid var(--qmx-border);">
        <label>新建自定义片段</label>
        <input type="text" class="qmx-input" id="snp-name" placeholder="片段名称（如：读书笔记头部）" />
        <input type="text" class="qmx-input" id="snp-desc" placeholder="一句话说明（选填）" />
        <textarea class="qmx-textarea" id="snp-body" style="min-height:110px;" placeholder="输入 Markdown 片段内容…"></textarea>
        <button type="button" class="qmx-btn qmx-btn-primary" id="btn-add-snippet">保存新片段</button>
      </div>
    `;
    const list = body.querySelector('#snippet-list')!;
    for (const snp of allSnippets) {
      const card = document.createElement('div');
      card.className = 'qmx-snippet-card';
      card.innerHTML = `
        <div class="qmx-snippet-head">
          <strong>${escapeHtml(snp.name)}</strong>
          <div class="qmx-snippet-actions">
            <button type="button" class="qmx-btn qmx-btn-outline" data-ins style="height:26px;font-size:11.5px;">插入</button>
            ${!snp.builtin ? '<button type="button" class="qmx-btn" data-del style="height:26px;font-size:11.5px;">删除</button>' : ''}
          </div>
        </div>
        <small style="color:var(--qmx-ink-faint);font-size:11.5px;">${escapeHtml(snp.description)}</small>
      `;
      card.querySelector('[data-ins]')?.addEventListener('click', () => {
        if (state.mode === 'reader') setMode('live');
        editor.insertText(snp.content);
        setDrawerOpen(false);
        showToast(`已插入片段：${snp.name}`);
      });
      card.querySelector('[data-del]')?.addEventListener('click', () => {
        state.settings.customSnippets = state.settings.customSnippets.filter((x) => x.id !== snp.id);
        persistSettings();
        renderDrawerBody();
        showToast('已删除自定义片段');
      });
      list.appendChild(card);
    }

    body.querySelector('#btn-add-snippet')?.addEventListener('click', () => {
      const name = (body.querySelector('#snp-name') as HTMLInputElement).value.trim();
      const desc = (body.querySelector('#snp-desc') as HTMLInputElement).value.trim();
      const content = (body.querySelector('#snp-body') as HTMLTextAreaElement).value;
      if (!name || !content) {
        showToast('请填写片段名称和内容');
        return;
      }
      state.settings.customSnippets.push({
        id: `custom-${Date.now()}`,
        name,
        description: desc || '自定义 Markdown 片段',
        content,
        builtin: false
      });
      persistSettings();
      renderDrawerBody();
      showToast(`已保存片段：${name}`);
    });
    return;
  }

  // Open Extension / Backup tab
  body.innerHTML = `
    <div class="qmx-field">
      <label>全局扩展 API：<code>window.QMarkdownx</code></label>
      <small>Qmarkdownx 面向开源社区开放运行时扩展接口，支持注册自定义主题、命令面板动作、模板片段与 HTML 导出钩子：</small>
      <textarea class="qmx-textarea" readonly style="min-height:145px;">window.QMarkdownx.use({
  id: 'my-plugin',
  name: '示例插件',
  setup(api) {
    api.registerCommand({
      id: 'insert-date',
      title: '插入今日日期',
      run: () => api.insertText(new Date().toISOString().slice(0, 10))
    });
  }
});</textarea>
    </div>

    <div class="qmx-field">
      <label>配置备份与迁移</label>
      <div class="qmx-field-row">
        <button type="button" class="qmx-btn qmx-btn-outline" id="btn-export-cfg">导出全部配置 JSON</button>
        <button type="button" class="qmx-btn qmx-btn-outline" id="btn-reset-cfg">恢复默认设置</button>
      </div>
    </div>

    <div class="qmx-field">
      <label>常用快捷键速查</label>
      <small>
        <code>Ctrl+S</code> 保存 · <code>Ctrl+O</code> 打开 · <code>Ctrl+E</code> 阅读模式 · <code>Ctrl+/</code> 源码模式<br>
        <code>Ctrl+K</code> 命令面板 · <code>Ctrl+\\</code> 切换侧栏 · <code>Ctrl+1~6</code> 标题 · <code>Ctrl+B/I/\`</code> 样式
      </small>
    </div>
  `;

  body.querySelector('#btn-export-cfg')?.addEventListener('click', () => {
    downloadTextFile(JSON.stringify(state.settings, null, 2), 'qmarkdownx-config.json', 'application/json');
    showToast('已导出全部个人配置');
  });
  body.querySelector('#btn-reset-cfg')?.addEventListener('click', () => {
    if (!window.confirm('确认恢复默认主题、排版与 CSS 设置吗？（不会影响你的 Markdown 文档）')) return;
    state.settings = structuredClone(DEFAULT_SETTINGS);
    editor.setFocusMode(false);
    persistSettings();
    updateCursorStatus();
    renderDrawerBody();
    showToast('已恢复默认设置');
  });
}

/* ── Command Palette (Ctrl+K) ── */
function getCommands(): QmxCommand[] {
  const base: QmxCommand[] = [
    { id: 'mode-live', title: '切换到实时写作模式（Live）', shortcut: 'Live', run: () => setMode('live') },
    { id: 'mode-reader', title: '切换到纯净阅读模式（Reader）', shortcut: 'Ctrl+E', run: () => setMode('reader') },
    { id: 'mode-source', title: '切换到纯源码模式（Source）', shortcut: 'Ctrl+/', run: () => setMode('source') },
    { id: 'file-open', title: '打开本地 Markdown 文件', shortcut: 'Ctrl+O', run: handleOpenFile },
    { id: 'dir-open', title: '挂载本地文件夹工作区', run: handleOpenFolder },
    { id: 'file-new', title: '新建 Markdown 文档', run: handleNewFile },
    { id: 'file-save', title: '保存当前文档', shortcut: 'Ctrl+S', run: handleSave },
    { id: 'export-html', title: '导出独立 HTML 网页（含当前主题）', run: handleExportHtml },
    { id: 'export-pdf', title: '打印 / 导出 PDF', run: handlePrintPdf },
    {
      id: 'toggle-tw',
      title: state.settings.typewriterMode ? '关闭打字机居中模式' : '开启打字机居中模式',
      run: () => {
        state.settings.typewriterMode = !state.settings.typewriterMode;
        persistSettings();
        updateCursorStatus();
      }
    },
    {
      id: 'toggle-focus',
      title: state.settings.focusMode ? '关闭专注模式' : '开启专注模式',
      run: () => {
        state.settings.focusMode = !state.settings.focusMode;
        editor.setFocusMode(state.settings.focusMode);
        persistSettings();
        updateCursorStatus();
      }
    },
    { id: 'open-css', title: '打开自定义 CSS 编辑器', run: () => { state.drawerTab = 'css'; setDrawerOpen(true); } },
    { id: 'load-sample', title: '加载 Qmarkdownx 示例文档', run: () => loadDocument('欢迎使用.md', WELCOME_MARKDOWN) }
  ];

  const themeCmds: QmxCommand[] = getAllThemes().map((th) => ({
    id: `theme-${th.id}`,
    title: `切换主题：${th.name}`,
    subtitle: th.description,
    run: () => {
      state.settings.themeId = th.id;
      persistSettings();
      showToast(`已切换主题：${th.name}`);
    }
  }));

  const snippetCmds: QmxCommand[] = [...getAllSnippets(state.settings), ...state.runtimeSnippets].map((s) => ({
    id: `snippet-${s.id}`,
    title: `插入模板：${s.name}`,
    subtitle: s.description,
    run: () => {
      if (state.mode === 'reader') setMode('live');
      editor.insertText(s.content);
      showToast(`已插入：${s.name}`);
    }
  }));

  return [...base, ...snippetCmds, ...themeCmds, ...state.runtimeCommands];
}

function setPaletteOpen(open: boolean): void {
  state.paletteOpen = open;
  const bd = document.getElementById('palette-backdrop');
  const inp = document.getElementById('palette-input') as HTMLInputElement | null;
  bd?.classList.toggle('is-open', open);
  if (open && inp) {
    inp.value = '';
    state.paletteIndex = 0;
    renderPaletteList('');
    inp.focus();
  }
}

function renderPaletteList(query: string): QmxCommand[] {
  const list = document.getElementById('palette-list');
  if (!list) return [];
  const q = query.trim().toLowerCase();
  const filtered = getCommands().filter(
    (c) => !q || c.title.toLowerCase().includes(q) || (c.subtitle || '').toLowerCase().includes(q)
  );
  if (state.paletteIndex >= filtered.length) state.paletteIndex = 0;

  list.innerHTML = '';
  if (!filtered.length) {
    list.innerHTML = '<div class="qmx-empty-hint">未匹配到命令</div>';
    return [];
  }

  filtered.forEach((cmd, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qmx-palette-item' + (i === state.paletteIndex ? ' is-selected' : '');
    btn.innerHTML = `
      <div>
        <div class="qmx-palette-title">${escapeHtml(cmd.title)}</div>
        ${cmd.subtitle ? `<div class="qmx-palette-sub">${escapeHtml(cmd.subtitle)}</div>` : ''}
      </div>
      ${cmd.shortcut ? `<span class="qmx-kbd">${escapeHtml(cmd.shortcut)}</span>` : ''}
    `;
    btn.addEventListener('click', () => {
      setPaletteOpen(false);
      cmd.run();
    });
    list.appendChild(btn);
  });
  return filtered;
}

/* ── Boot & Bindings ── */
function boot(): void {
  mountShell();
  syncTheme();

  const edHost = document.getElementById('editor-host')!;
  editor = createQmxEditor(
    edHost,
    state.markdown,
    { livePreview: true, focusMode: state.settings.focusMode },
    {
      onChange(nextMd) {
        state.markdown = nextMd;
        state.dirty = true;
        updateHeaderTitle();
        updateStats();
        if (state.sidebarTab === 'outline') renderSidebar();
        if (draftTimer) window.clearTimeout(draftTimer);
        draftTimer = window.setTimeout(() => saveDraft(nextMd), 350);
      },
      onCursorChange(line, col) {
        state.cursorLine = line;
        state.cursorCol = col;
        updateCursorStatus();
      },
      onPasteImage: handlePasteImage,
      onDropMarkdownFile: async (file) => {
        loadDocument(file.name, await file.text());
        showToast(`已拖入打开：${file.name}`);
      },
      isTypewriterMode: () => state.settings.typewriterMode
    }
  );

  // Topbar bindings
  document.getElementById('btn-sidebar')?.addEventListener('click', () => {
    state.sidebarOpen = !state.sidebarOpen;
    document.getElementById('app')?.setAttribute('data-sidebar', state.sidebarOpen ? '1' : '0');
  });
  document.querySelectorAll<HTMLButtonElement>('.qmx-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode as ViewMode));
  });
  document.getElementById('btn-open-file')?.addEventListener('click', handleOpenFile);
  document.getElementById('btn-save')?.addEventListener('click', handleSave);
  document.getElementById('btn-palette')?.addEventListener('click', () => setPaletteOpen(true));
  document.getElementById('btn-customize')?.addEventListener('click', () => setDrawerOpen(true));

  // Sidebar tabs
  document.querySelectorAll<HTMLButtonElement>('[data-side-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sidebarTab = btn.dataset.sideTab as SidebarTab;
      renderSidebar();
    });
  });

  // Status bar quick toggles
  document.getElementById('toggle-typewriter')?.addEventListener('click', () => {
    state.settings.typewriterMode = !state.settings.typewriterMode;
    persistSettings();
    updateCursorStatus();
    showToast(state.settings.typewriterMode ? '打字机模式已开启' : '打字机模式已关闭');
  });
  document.getElementById('toggle-focus')?.addEventListener('click', () => {
    state.settings.focusMode = !state.settings.focusMode;
    editor.setFocusMode(state.settings.focusMode);
    persistSettings();
    updateCursorStatus();
    showToast(state.settings.focusMode ? '专注模式已开启' : '专注模式已关闭');
  });

  // Customization drawer events
  document.getElementById('btn-close-drawer')?.addEventListener('click', () => setDrawerOpen(false));
  document.getElementById('drawer-backdrop')?.addEventListener('click', () => setDrawerOpen(false));
  document.querySelectorAll<HTMLButtonElement>('[data-drawer-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.drawerTab = btn.dataset.drawerTab as DrawerTab;
      renderDrawerBody();
    });
  });

  // Command palette events
  const paletteBackdrop = document.getElementById('palette-backdrop')!;
  const paletteInput = document.getElementById('palette-input') as HTMLInputElement;
  paletteBackdrop.addEventListener('click', (e) => {
    if (e.target === paletteBackdrop) setPaletteOpen(false);
  });
  paletteInput.addEventListener('input', () => {
    state.paletteIndex = 0;
    renderPaletteList(paletteInput.value);
  });
  paletteInput.addEventListener('keydown', (e) => {
    const items = renderPaletteList(paletteInput.value);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      state.paletteIndex = (state.paletteIndex + 1) % Math.max(1, items.length);
      renderPaletteList(paletteInput.value);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      state.paletteIndex = (state.paletteIndex - 1 + Math.max(1, items.length)) % Math.max(1, items.length);
      renderPaletteList(paletteInput.value);
    } else if (e.key === 'Enter' && items[state.paletteIndex]) {
      e.preventDefault();
      const cmd = items[state.paletteIndex];
      setPaletteOpen(false);
      cmd.run();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setPaletteOpen(false);
    }
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleSave();
    } else if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      handleOpenFile();
    } else if (mod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      setPaletteOpen(!state.paletteOpen);
    } else if (mod && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      setMode(state.mode === 'reader' ? 'live' : 'reader');
    } else if (mod && e.key === '/') {
      e.preventDefault();
      setMode(state.mode === 'source' ? 'live' : 'source');
    } else if (mod && e.key === '\\') {
      e.preventDefault();
      state.sidebarOpen = !state.sidebarOpen;
      document.getElementById('app')?.setAttribute('data-sidebar', state.sidebarOpen ? '1' : '0');
    } else if (e.key === 'Escape') {
      if (state.paletteOpen) setPaletteOpen(false);
      else if (state.drawerOpen) setDrawerOpen(false);
    }
  });

  // Register open Plugin API on window.QMarkdownx
  createPluginAPI({
    getMarkdown: () => state.markdown,
    setMarkdown: (md) => loadDocument(state.fileName, md, state.fileHandle),
    insertText: (txt) => editor.insertText(txt),
    getMode: () => state.mode,
    setMode,
    onRegisterTheme: (theme) => {
      state.runtimeThemes = [...state.runtimeThemes.filter((t) => t.id !== theme.id), theme];
      if (state.drawerOpen) renderDrawerBody();
    },
    onApplyTheme: (themeId) => {
      state.settings.themeId = themeId;
      persistSettings();
    },
    onRegisterCommand: (cmd) => {
      state.runtimeCommands = [...state.runtimeCommands.filter((c) => c.id !== cmd.id), cmd];
    },
    onRegisterSnippet: (snp) => {
      state.runtimeSnippets = [...state.runtimeSnippets.filter((s) => s.id !== snp.id), snp];
    },
    onRegisterExportHook: (hook) => {
      state.exportHooks.push(hook);
    }
  });

  updateHeaderTitle();
  updateStats();
  updateCursorStatus();
  renderSidebar();
}

boot();
