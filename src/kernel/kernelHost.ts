import type { Extension } from '@codemirror/state';
import type { LanguageDescription } from '@codemirror/language';
import type {
  BuiltinModuleEntry,
  Disposable,
  ExportHook,
  KernelEventName,
  KernelEvents,
  PasteImageHandler,
  QmxCommand,
  QmxModule,
  QmxModuleContext,
  QmxModuleManifest,
  QmxSnippet,
  ReaderHooks,
  SidebarPanelRegistration,
  SlotName,
  StageViewRegistration,
  StoredThirdPartyModule
} from './types';
import { createBareEditor, type BareEditorHandle } from './bareEditor';
import {
  createDesktopFileHandle,
  desktopOpenFileByPath,
  desktopSetWindowTitle,
  getNativePath,
  isTauriDesktop
} from './desktopBridge';
import { openLocalMarkdown, saveLocalMarkdown } from './fsCore';
import { escapeHtml, parseFrontMatter } from './mdLite';
import {
  evaluateModuleCode,
  fetchModuleFromUrl,
  loadStoredThirdParty,
  saveStoredThirdParty,
  validateModuleExport
} from './thirdPartyLoader';

const LS_ENABLED_KEY = 'qmarkdownx:enabled-modules:v2';
const LS_ONBOARDED_KEY = 'qmarkdownx:onboarded:v2';
const LS_DRAFT_KEY = 'qmarkdownx:draft:v2';
const LS_DESKTOP_LAST_FILE = 'qmarkdownx:desktop:last-file:v1';
const LS_MOD_STORAGE_PREFIX = 'qmarkdownx:mod:';

export interface ActiveModuleRecord {
  manifest: QmxModuleManifest;
  disposers: Array<() => void>;
  setupMs: number;
}

export interface ModuleErrorRecord {
  id: string;
  message: string;
}

const ICONS = {
  brand: '<svg width="24" height="24" viewBox="0 0 64 64" fill="none" aria-hidden="true"><rect x="0" y="0" width="64" height="64" rx="14" fill="#141514"/><rect x="1.25" y="1.25" width="61.5" height="61.5" rx="12.75" stroke="#faf9f5" stroke-opacity="0.18" stroke-width="1.5"/><rect x="13" y="15" width="32" height="32" rx="7" stroke="#faf9f5" stroke-width="5"/><rect x="40" y="10" width="13.5" height="13.5" rx="3" fill="#6fa394" stroke="#141514" stroke-width="2.5"/><path d="M36 39L49 52" stroke="#faf9f5" stroke-width="5.2" stroke-linecap="round"/></svg>',
  sidebar: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="9" y1="4" x2="9" y2="20"/></svg>',
  newFile: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 19 8"/><line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/></svg>',
  open: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 19 8"/></svg>',
  save: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
  modules: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>'
};

export const BARE_WELCOME_MD = `# Qmarkdownx

这是一张安静的纸。直接开始写 Markdown，语法会随光标实时渲染与隐身。

- 点右上角 **新建**（或按 \`Alt + N\`）创建空白 \`.md\`，按 \`Ctrl + O\` 打开本地文件、\`Ctrl + S\` 原地保存
- 按 \`Alt + T\` 在左侧唤出 10 秒 Markdown 语法速查悬浮窗；按 \`Ctrl + /\` 切换写作与源码
- 点右上角 **模块**，随时按需装配大纲、纯净阅读、主题、公式、代码高亮、图床或第三方扩展
`;

const SYNTAX_HINT_DURATION_MS = 10_000;

const SYNTAX_HINT_SECTIONS: Array<{
  group: string;
  items: Array<{ syntax: string; label: string; key?: string }>;
}> = [
  {
    group: '结构与标题',
    items: [
      { syntax: '# ~ ######', label: '1–6 级标题', key: 'Ctrl+1~6' },
      { syntax: '---', label: '水平分割线' }
    ]
  },
  {
    group: '行内强调',
    items: [
      { syntax: '**粗体**', label: '加粗', key: 'Ctrl+B' },
      { syntax: '*斜体*', label: '斜体', key: 'Ctrl+I' },
      { syntax: '~~删除线~~', label: '删除线', key: 'Ctrl+Shift+X' },
      { syntax: '`代码`', label: '行内代码', key: 'Ctrl+`' }
    ]
  },
  {
    group: '列表与引用',
    items: [
      { syntax: '- / 1.', label: '无序 / 有序列表' },
      { syntax: '- [ ] / - [x]', label: '可勾选任务清单' },
      { syntax: '> 引用', label: '块级引用' }
    ]
  },
  {
    group: '链接、图片与代码',
    items: [
      { syntax: '[文字](url)', label: '超链接', key: 'Ctrl+Shift+K' },
      { syntax: '![图](url)', label: '图片 / Ctrl+V 贴图' },
      { syntax: '```lang```', label: '围栏代码块' }
    ]
  },
  {
    group: '扩展语法（按需开启模块）',
    items: [
      { syntax: '| A | B |', label: 'GFM 表格' },
      { syntax: '$x$ / $$...$$', label: 'LaTeX 公式' },
      { syntax: '--- YAML ---', label: 'YAML 属性卡' }
    ]
  }
];

export class QmarkdownxKernel {
  readonly version = '0.3.2';
  readonly safeMode: boolean;

  private rootEl: HTMLElement;
  private builtinEntries: Map<string, BuiltinModuleEntry> = new Map();
  private runtimeModules: Map<string, QmxModule> = new Map();
  private thirdPartyRecords: StoredThirdPartyModule[] = [];
  private enabledBuiltins: Set<string> = new Set();
  private activeModules: Map<string, ActiveModuleRecord> = new Map();
  private moduleErrors: Map<string, ModuleErrorRecord> = new Map();

  private editor!: BareEditorHandle;
  private markdown = '';
  private fileName = '未命名.md';
  private fileHandle?: FileSystemFileHandle;
  private dirty = false;
  private suppressEditorChange = false;
  private cursor = { line: 1, col: 1 };
  private activeView = 'live'; // 'live' | 'source' | stageView.id
  private sidebarOpen = false;
  private activeSidebarPanelId: string | null = null;
  private workspaceRootName?: string;
  private workspaceRootHandle?: FileSystemDirectoryHandle;

  // Dynamic registries populated strictly by active modules
  private slotItems: Record<SlotName, Array<{ id: string; order: number; el: HTMLElement }>> = {
    topLeft: [],
    topCenter: [],
    topRight: [],
    statusLeft: [],
    statusRight: [],
    overlay: []
  };
  private sidebarPanels: SidebarPanelRegistration[] = [];
  private activeSidebarCleanup: (() => void) | null = null;
  private stageViews: Map<string, StageViewRegistration> = new Map();
  private activeStageViewCleanup: (() => void) | null = null;
  private editorExts: Map<string, Extension> = new Map();
  private langLoaders: Map<string, () => Promise<unknown>> = new Map();
  private commands: Map<string, QmxCommand> = new Map();
  private snippets: Map<string, QmxSnippet> = new Map();
  private shortcuts: Map<string, { combo: string; handler: (e: KeyboardEvent) => void }> = new Map();
  private readerHooks: Map<string, ReaderHooks> = new Map();
  private pasteHandlers: Array<{ id: string; priority: number; fn: PasteImageHandler }> = [];
  private exportHooks: Map<string, ExportHook> = new Map();
  private listeners: Map<KernelEventName, Set<(p: unknown) => void>> = new Map();

  private onOpenModuleCenterCallback?: () => void;
  private onModulesUpdatedCallback?: () => void;
  private onNavigatePortalCallback?: (path: string) => void;
  private toastTimer?: number;
  private draftTimer?: number;
  private syntaxHintEl: HTMLElement | null = null;
  private syntaxHintTimer?: number;
  private syntaxHintTick?: number;

  constructor(rootEl: HTMLElement, builtins: BuiltinModuleEntry[]) {
    this.rootEl = rootEl;
    this.safeMode = new URLSearchParams(window.location.search).get('safe') === '1';
    for (const b of builtins) this.builtinEntries.set(b.manifest.id, b);
    this.thirdPartyRecords = loadStoredThirdParty();
    this.loadSavedEnabledList();
    this.markdown = this.loadDraft() ?? BARE_WELCOME_MD;
  }

  setUICallbacks(cbs: {
    onOpenModuleCenter: () => void;
    onModulesUpdated: () => void;
    onNavigatePortal?: (path: string) => void;
  }): void {
    this.onOpenModuleCenterCallback = cbs.onOpenModuleCenter;
    this.onModulesUpdatedCallback = cbs.onModulesUpdated;
    this.onNavigatePortalCallback = cbs.onNavigatePortal;
  }

  isOnboarded(): boolean {
    if (this.safeMode) return true;
    try {
      return localStorage.getItem(LS_ONBOARDED_KEY) === '1';
    } catch {
      return false;
    }
  }

  markOnboarded(): void {
    try {
      localStorage.setItem(LS_ONBOARDED_KEY, '1');
    } catch {
      // ignore
    }
  }

  private loadSavedEnabledList(): void {
    if (this.safeMode) {
      this.enabledBuiltins = new Set();
      return;
    }
    try {
      const raw = localStorage.getItem(LS_ENABLED_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) this.enabledBuiltins = new Set(arr.filter((x) => typeof x === 'string'));
      }
    } catch {
      this.enabledBuiltins = new Set();
    }
  }

  private saveEnabledList(): void {
    try {
      localStorage.setItem(LS_ENABLED_KEY, JSON.stringify(Array.from(this.enabledBuiltins)));
    } catch {
      // ignore
    }
  }

  private loadDraft(): string | null {
    try {
      return localStorage.getItem(LS_DRAFT_KEY);
    } catch {
      return null;
    }
  }

  private saveDraft(md: string): void {
    try {
      localStorage.setItem(LS_DRAFT_KEY, md);
    } catch {
      // ignore
    }
  }

  /* ── Mount Bare Core Shell ── */
  mountCore(): void {
    this.rootEl.className = 'qmx-app';
    this.rootEl.setAttribute('data-view', 'live');
    this.rootEl.setAttribute('data-has-sidebar', '0');
    this.rootEl.setAttribute('data-sidebar-open', '0');
    this.rootEl.setAttribute('data-has-status', '0');

    const webHomeLink = !isTauriDesktop()
      ? `<a class="qmx-brand-home" id="qmx-brand-home" href="/" title="返回 Qmarkdownx 产品主页与使用指南" aria-label="返回 Qmarkdownx 产品主页与使用指南">${ICONS.brand}</a>`
      : '';

    this.rootEl.innerHTML = `
      <div class="qmx-bg-layer" aria-hidden="true"></div>
      <header class="qmx-topbar">
        <div class="qmx-top-left">
          ${webHomeLink}
          <button type="button" class="qmx-icon-btn qmx-sidebar-toggle" id="qmx-btn-sidebar" title="切换侧栏 (Ctrl+\\)" aria-label="切换侧栏" hidden>${ICONS.sidebar}</button>
          <div class="qmx-slot" id="slot-topLeft"></div>
          <div class="qmx-doc-title" id="qmx-doc-title">
            <span class="qmx-dirty-dot" aria-hidden="true"></span>
            <span id="qmx-doc-name">${escapeHtml(this.fileName)}</span>
          </div>
          ${this.safeMode ? '<span class="qmx-safe-badge">安全模式（已跳过扩展）</span>' : ''}
        </div>

        <div class="qmx-top-center">
          <div class="qmx-mode-seg" id="qmx-mode-seg" role="tablist" aria-label="视图切换">
            <button type="button" class="qmx-mode-btn is-active" data-core-view="live" role="tab" aria-selected="true">写作</button>
            <span class="qmx-slot-inline" id="slot-topCenter"></span>
            <button type="button" class="qmx-mode-btn" data-core-view="source" role="tab" aria-selected="false">源码</button>
          </div>
        </div>

        <div class="qmx-top-right">
          <div class="qmx-slot" id="slot-topRight"></div>
          <button type="button" class="qmx-btn" id="qmx-btn-new" title="新建空白 .md (${isTauriDesktop() ? 'Ctrl+N / Alt+N' : 'Alt+N'})">
            ${ICONS.newFile}<span class="qmx-btn-label">新建</span>
          </button>
          <button type="button" class="qmx-btn" id="qmx-btn-open" title="打开本地 .md (Ctrl+O)">
            ${ICONS.open}<span class="qmx-btn-label">打开</span>
          </button>
          <button type="button" class="qmx-btn" id="qmx-btn-save" title="保存 (Ctrl+S)">
            ${ICONS.save}<span class="qmx-btn-label">保存</span>
          </button>
          <button type="button" class="qmx-btn qmx-btn-modules" id="qmx-btn-modules" title="模块中心（按需装配与第三方扩展）">
            ${ICONS.modules}<span class="qmx-btn-label">模块</span><span class="qmx-mod-count" id="qmx-mod-count">0</span>
          </button>
        </div>
      </header>

      <div class="qmx-body">
        <aside class="qmx-sidebar" id="qmx-sidebar" aria-label="侧栏" hidden>
          <div class="qmx-side-tabs" id="qmx-side-tabs" role="tablist"></div>
          <div class="qmx-side-pane" id="qmx-side-pane"></div>
        </aside>

        <main class="qmx-stage">
          <div class="qmx-editor-host" id="qmx-editor-host"></div>
          <div class="qmx-stage-view-host" id="qmx-stage-view-host" hidden></div>
        </main>
      </div>

      <footer class="qmx-statusbar" id="qmx-statusbar" hidden>
        <div class="qmx-status-group" id="slot-statusLeft"></div>
        <div class="qmx-status-group" id="slot-statusRight"></div>
      </footer>

      <div id="slot-overlay"></div>
      <div class="qmx-toast" id="qmx-toast" role="status" aria-live="polite"></div>
    `;

    // Initialize bare editor
    const editorHost = document.getElementById('qmx-editor-host')!;
    this.editor = createBareEditor(editorHost, this.markdown, {
      onChange: (md) => {
        if (this.suppressEditorChange) return;
        this.markdown = md;
        this.dirty = true;
        this.updateTitle();
        this.emit('doc:change', { markdown: md, dirty: true });
        if (this.draftTimer) window.clearTimeout(this.draftTimer);
        this.draftTimer = window.setTimeout(() => this.saveDraft(md), 300);
      },
      onCursorChange: (line, col) => {
        this.cursor = { line, col };
        this.emit('cursor:change', { line, col });
      },
      onPasteImage: (file) => this.handlePasteImage(file),
      onDropMarkdownFile: async (file) => {
        this.setMarkdown(await file.text(), { fileName: file.name, markDirty: false });
        this.toast(`已打开 ${file.name}`);
      }
    });

    // Core UI events
    document.getElementById('qmx-brand-home')?.addEventListener('click', (e) => {
      if (this.onNavigatePortalCallback) {
        e.preventDefault();
        this.onNavigatePortalCallback('/');
      }
    });
    document.getElementById('qmx-btn-sidebar')?.addEventListener('click', () => this.toggleSidebar());
    document.getElementById('qmx-btn-new')?.addEventListener('click', () => void this.runNewFile());
    document.getElementById('qmx-btn-open')?.addEventListener('click', () => this.runOpenFile());
    document.getElementById('qmx-btn-save')?.addEventListener('click', () => this.runSave());
    document.getElementById('qmx-btn-modules')?.addEventListener('click', () => this.onOpenModuleCenterCallback?.());

    document.querySelectorAll<HTMLButtonElement>('[data-core-view]').forEach((btn) => {
      btn.addEventListener('click', () => this.setActiveView(btn.dataset.coreView!));
    });

    // Global keyboard shortcut router (Core + Registered Module Shortcuts)
    window.addEventListener('keydown', (e) => {
      if (this.rootEl.hidden) return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      if ((e.altKey && !mod && !e.shiftKey && (key === 'n' || e.code === 'KeyN')) || (mod && !e.altKey && !e.shiftKey && (key === 'n' || e.code === 'KeyN'))) {
        e.preventDefault();
        void this.runNewFile();
        return;
      }
      if (e.altKey && !mod && !e.shiftKey && (key === 't' || e.code === 'KeyT')) {
        e.preventDefault();
        this.toggleSyntaxHint();
        return;
      }
      if (e.key === 'Escape' && this.syntaxHintEl?.classList.contains('is-open')) {
        e.preventDefault();
        this.hideSyntaxHint();
        return;
      }
      if (mod && key === 's') {
        e.preventDefault();
        this.runSave();
        return;
      }
      if (mod && key === 'o') {
        e.preventDefault();
        this.runOpenFile();
        return;
      }
      if (mod && e.key === '/') {
        e.preventDefault();
        this.setActiveView(this.activeView === 'source' ? 'live' : 'source');
        return;
      }
      if (mod && e.key === '\\') {
        if (this.sidebarPanels.length > 0) {
          e.preventDefault();
          this.toggleSidebar();
        }
        return;
      }
      // Dispatch module shortcuts
      const pressed = this.normalizeKeyCombo(e);
      for (const sc of this.shortcuts.values()) {
        if (sc.combo === pressed) {
          e.preventDefault();
          sc.handler(e);
          return;
        }
      }
    });

    // Register core built-in commands (usable whenever palette module is installed)
    this.commands.set('core:new', {
      id: 'core:new',
      title: '新建空白 Markdown 文档',
      shortcut: isTauriDesktop() ? 'Ctrl+N' : 'Alt+N',
      run: () => this.runNewFile()
    });
    this.commands.set('core:open', { id: 'core:open', title: '打开本地 Markdown 文件', shortcut: 'Ctrl+O', run: () => this.runOpenFile() });
    this.commands.set('core:save', { id: 'core:save', title: '保存当前文档', shortcut: 'Ctrl+S', run: () => this.runSave() });
    this.commands.set('core:syntax-hint', {
      id: 'core:syntax-hint',
      title: '显示 / 关闭 Markdown 语法速查提示',
      shortcut: 'Alt+T',
      run: () => this.toggleSyntaxHint()
    });
    this.commands.set('core:live', { id: 'core:live', title: '切换到实时写作（Live）', run: () => this.setActiveView('live') });
    this.commands.set('core:source', { id: 'core:source', title: '切换到纯源码（Source）', shortcut: 'Ctrl+/', run: () => this.setActiveView('source') });
    this.commands.set('core:modules', { id: 'core:modules', title: '打开模块中心', run: () => this.onOpenModuleCenterCallback?.() });

    this.exposeGlobalSDK();
    this.updateTitle();
    this.updateModuleBadge();
  }

  private normalizeKeyCombo(e: KeyboardEvent): string {
    const parts: string[] = [];
    if (e.ctrlKey || e.metaKey) parts.push('mod');
    if (e.shiftKey) parts.push('shift');
    if (e.altKey) parts.push('alt');
    parts.push(e.key.toLowerCase());
    return parts.join('+');
  }

  /* ── Boot Enabled Modules (Lazy Dynamic Import!) ── */
  async bootEnabledModules(): Promise<void> {
    if (this.safeMode) return;
    const ids = Array.from(this.enabledBuiltins);
    await Promise.all(ids.map((id) => this.enableBuiltinModule(id, false)));
    for (const tp of this.thirdPartyRecords) {
      if (tp.enabled) {
        await this.mountThirdPartyRecord(tp);
      }
    }
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
  }

  async applyPreset(moduleIds: string[]): Promise<void> {
    const desired = new Set(moduleIds);
    // Disable currently active built-in modules not in desired
    for (const id of Array.from(this.enabledBuiltins)) {
      if (!desired.has(id)) {
        await this.disableModule(id);
      }
    }
    // Enable desired modules
    for (const id of moduleIds) {
      await this.enableBuiltinModule(id, false);
    }
    this.saveEnabledList();
    this.markOnboarded();
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
  }

  /* ── Module Lifecycle (Mount / Unmount with Full Error Isolation) ── */
  isModuleEnabled(id: string): boolean {
    return this.activeModules.has(id);
  }

  getModuleError(id: string): ModuleErrorRecord | undefined {
    return this.moduleErrors.get(id);
  }

  getBuiltinEntries(): BuiltinModuleEntry[] {
    return Array.from(this.builtinEntries.values());
  }

  getThirdPartyRecords(): StoredThirdPartyModule[] {
    return [...this.thirdPartyRecords];
  }

  getRuntimeManifests(): QmxModuleManifest[] {
    return Array.from(this.runtimeModules.values()).map((m) => m.manifest);
  }

  getActiveModuleCount(): number {
    return this.activeModules.size;
  }

  getActiveManifest(id: string): QmxModuleManifest | undefined {
    return (
      this.activeModules.get(id)?.manifest ||
      this.builtinEntries.get(id)?.manifest ||
      this.runtimeModules.get(id)?.manifest
    );
  }

  async enableBuiltinModule(id: string, persist = true): Promise<boolean> {
    if (this.activeModules.has(id)) return true;
    const entry = this.builtinEntries.get(id);
    if (!entry) return false;
    this.moduleErrors.delete(id);
    try {
      const modNs = await entry.load();
      await this.mountModuleInstance(modNs.default);
      this.enabledBuiltins.add(id);
      if (persist) this.saveEnabledList();
      this.updateModuleBadge();
      this.onModulesUpdatedCallback?.();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.moduleErrors.set(id, { id, message: msg });
      this.toast(`模块「${entry.manifest.name}」加载失败：${msg}`);
      this.onModulesUpdatedCallback?.();
      return false;
    }
  }

  async disableModule(id: string): Promise<void> {
    const active = this.activeModules.get(id);
    if (active) {
      // Run all tracked disposers in reverse order
      for (const fn of [...active.disposers].reverse()) {
        try {
          fn();
        } catch {
          // isolate cleanup error
        }
      }
      this.activeModules.delete(id);
    }
    if (this.enabledBuiltins.has(id)) {
      this.enabledBuiltins.delete(id);
      this.saveEnabledList();
    }
    const tp = this.thirdPartyRecords.find((r) => r.id === id);
    if (tp) {
      tp.enabled = false;
      saveStoredThirdParty(this.thirdPartyRecords);
    }
    this.syncEditorExtensions();
    this.syncMarkdownLanguages();
    this.syncSidebarUI();
    this.syncStatusbarVisibility();
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
  }

  async installThirdPartyFromCode(code: string): Promise<QmxModuleManifest> {
    const mod = await evaluateModuleCode(code);
    const id = mod.manifest.id;
    if (this.builtinEntries.has(id)) {
      throw new Error(`模块 ID「${id}」与内置模块冲突，请更换唯一 ID`);
    }
    if (this.activeModules.has(id)) await this.disableModule(id);
    await this.mountModuleInstance(mod);
    this.runtimeModules.set(id, mod);

    const rec: StoredThirdPartyModule = {
      id,
      name: mod.manifest.name,
      sourceType: 'code',
      code,
      enabled: true,
      installedAt: new Date().toISOString()
    };
    this.thirdPartyRecords = [...this.thirdPartyRecords.filter((x) => x.id !== id), rec];
    saveStoredThirdParty(this.thirdPartyRecords);
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
    return mod.manifest;
  }

  async installThirdPartyFromUrl(url: string): Promise<QmxModuleManifest> {
    const mod = await fetchModuleFromUrl(url);
    const id = mod.manifest.id;
    if (this.builtinEntries.has(id)) {
      throw new Error(`模块 ID「${id}」与内置模块冲突`);
    }
    if (this.activeModules.has(id)) await this.disableModule(id);
    await this.mountModuleInstance(mod);
    this.runtimeModules.set(id, mod);

    const rec: StoredThirdPartyModule = {
      id,
      name: mod.manifest.name,
      sourceType: 'url',
      url: url.trim(),
      enabled: true,
      installedAt: new Date().toISOString()
    };
    this.thirdPartyRecords = [...this.thirdPartyRecords.filter((x) => x.id !== id), rec];
    saveStoredThirdParty(this.thirdPartyRecords);
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
    return mod.manifest;
  }

  async toggleThirdParty(id: string, enable: boolean): Promise<void> {
    const rec = this.thirdPartyRecords.find((r) => r.id === id);
    if (!rec) return;
    if (!enable) {
      await this.disableModule(id);
      return;
    }
    rec.enabled = true;
    saveStoredThirdParty(this.thirdPartyRecords);
    await this.mountThirdPartyRecord(rec);
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
  }

  async uninstallThirdParty(id: string): Promise<void> {
    await this.disableModule(id);
    this.runtimeModules.delete(id);
    this.thirdPartyRecords = this.thirdPartyRecords.filter((r) => r.id !== id);
    saveStoredThirdParty(this.thirdPartyRecords);
    this.moduleErrors.delete(id);
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
  }

  private async mountThirdPartyRecord(rec: StoredThirdPartyModule): Promise<void> {
    this.moduleErrors.delete(rec.id);
    try {
      const mod =
        rec.sourceType === 'code' && rec.code
          ? await evaluateModuleCode(rec.code)
          : rec.url
            ? await fetchModuleFromUrl(rec.url)
            : null;
      if (!mod) throw new Error('模块源码或 URL 缺失');
      this.runtimeModules.set(mod.manifest.id, mod);
      await this.mountModuleInstance(mod);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.moduleErrors.set(rec.id, { id: rec.id, message: msg });
      rec.enabled = false;
      saveStoredThirdParty(this.thirdPartyRecords);
    }
  }

  async registerRuntimeModule(rawMod: unknown): Promise<QmxModuleManifest> {
    const mod = validateModuleExport(rawMod);
    mod.manifest.source = 'runtime';
    if (this.activeModules.has(mod.manifest.id)) await this.disableModule(mod.manifest.id);
    await this.mountModuleInstance(mod);
    this.runtimeModules.set(mod.manifest.id, mod);
    this.updateModuleBadge();
    this.onModulesUpdatedCallback?.();
    return mod.manifest;
  }

  private async mountModuleInstance(mod: QmxModule): Promise<void> {
    const disposers: Array<() => void> = [];
    const ctx = this.createModuleContext(mod.manifest, disposers);
    const t0 = performance.now();
    try {
      const customCleanup = await mod.setup(ctx);
      const setupMs = Math.max(0, Math.round(performance.now() - t0));
      if (typeof customCleanup === 'function') disposers.push(customCleanup);
      this.activeModules.set(mod.manifest.id, { manifest: mod.manifest, disposers, setupMs });
      if (setupMs > 300) {
        this.toast(`提示：模块「${mod.manifest.name}」初始化耗时 ${setupMs} ms`);
      }
      this.syncEditorExtensions();
      this.syncMarkdownLanguages();
      this.syncSidebarUI();
      this.syncStatusbarVisibility();
    } catch (err) {
      for (const fn of [...disposers].reverse()) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
      throw err;
    }
  }

  getModuleSetupMs(id: string): number | undefined {
    return this.activeModules.get(id)?.setupMs;
  }

  /** Export enabled modules + theme/font/bg + all module settings (redacting remote API keys). */
  exportConfigSnapshot(): string {
    const moduleStorage: Record<string, unknown> = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(LS_MOD_STORAGE_PREFIX)) continue;
        const shortKey = k.slice(LS_MOD_STORAGE_PREFIX.length);
        try {
          const parsed = JSON.parse(localStorage.getItem(k) || 'null');
          if (shortKey === 'fim-copilot:settings' && parsed && typeof parsed === 'object') {
            const safeCopy = { ...(parsed as Record<string, unknown>) };
            if ('apiKey' in safeCopy) safeCopy.apiKey = '';
            moduleStorage[shortKey] = safeCopy;
          } else {
            moduleStorage[shortKey] = parsed;
          }
        } catch {
          // ignore malformed entry
        }
      }
    } catch {
      // ignore
    }
    return JSON.stringify(
      {
        schema: 'qmarkdownx-config-v1',
        exportedAt: new Date().toISOString(),
        enabledBuiltins: Array.from(this.enabledBuiltins),
        moduleStorage
      },
      null,
      2
    );
  }

  /** Import a previously exported config snapshot and hot-apply all modules & themes. */
  async importConfigSnapshot(rawJson: string): Promise<{ enabledCount: number; keysCount: number }> {
    const data = JSON.parse(rawJson) as {
      schema?: string;
      enabledBuiltins?: unknown;
      moduleStorage?: Record<string, unknown>;
    };
    if (!data || data.schema !== 'qmarkdownx-config-v1' || !Array.isArray(data.enabledBuiltins)) {
      throw new Error('不是有效的 Qmarkdownx 配置快照（需 schema: qmarkdownx-config-v1）');
    }
    const validIds = data.enabledBuiltins.filter(
      (id): id is string => typeof id === 'string' && this.builtinEntries.has(id)
    );
    let keysCount = 0;
    if (data.moduleStorage && typeof data.moduleStorage === 'object') {
      for (const [shortKey, val] of Object.entries(data.moduleStorage)) {
        if (!shortKey || shortKey.includes('..')) continue;
        try {
          localStorage.setItem(`${LS_MOD_STORAGE_PREFIX}${shortKey}`, JSON.stringify(val));
          keysCount++;
        } catch {
          // ignore quota overflow on optional keys
        }
      }
    }
    // Unmount all active builtins first so re-enabling picks up freshly imported localStorage state
    for (const id of Array.from(this.enabledBuiltins)) {
      await this.disableModule(id);
    }
    await this.applyPreset(validIds);
    return { enabledCount: validIds.length, keysCount };
  }

  /* ── Scoped Context Factory (Auto-tracks ALL Disposables) ── */
  getModuleSetting<T = unknown>(manifest: QmxModuleManifest, key: string): T {
    const storeKey = `${LS_MOD_STORAGE_PREFIX}${manifest.id}:settings`;
    try {
      const raw = localStorage.getItem(storeKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (key in parsed) return parsed[key] as T;
      }
    } catch {
      // ignore
    }
    const field = manifest.settingsSchema?.find((f) => f.key === key);
    return (field?.default ?? undefined) as T;
  }

  setModuleSetting(manifest: QmxModuleManifest, key: string, value: unknown): void {
    const storeKey = `${LS_MOD_STORAGE_PREFIX}${manifest.id}:settings`;
    let current: Record<string, unknown> = {};
    try {
      current = JSON.parse(localStorage.getItem(storeKey) || '{}') || {};
    } catch {
      current = {};
    }
    current[key] = value;
    try {
      localStorage.setItem(storeKey, JSON.stringify(current));
    } catch {
      // ignore
    }
    this.emit('settings:change', { moduleId: manifest.id, key, value });
  }

  private createModuleContext(manifest: QmxModuleManifest, disposers: Array<() => void>): QmxModuleContext {
    let seq = 0;
    const uid = () => `${manifest.id}:${++seq}`;
    const track = (fn: () => void): Disposable => {
      let done = false;
      const dispose = () => {
        if (done) return;
        done = true;
        fn();
      };
      disposers.push(dispose);
      return { dispose };
    };

    return {
      manifest,
      kernelVersion: this.version,

      getMarkdown: () => this.markdown,
      setMarkdown: (md, opts) => this.setMarkdown(md, opts),
      insertText: (txt) => this.editor.insertText(txt),
      scrollToLine: (ln) => this.editor.scrollToLine(ln),
      jumpToHeading: (id, ln) => this.jumpToHeading(id, ln),
      getFileName: () => this.fileName,
      getCursor: () => ({ ...this.cursor }),
      focusEditor: () => this.editor.focus(),

      getActiveView: () => this.activeView,
      setActiveView: (v) => this.setActiveView(v),

      registerStageView: (view) => {
        this.stageViews.set(view.id, view);
        return track(() => {
          if (this.activeView === view.id) this.setActiveView('live');
          this.stageViews.delete(view.id);
        });
      },

      getWorkspaceRoot: () => this.workspaceRootHandle,
      setWorkspaceRoot: (rootName, handle) => {
        this.workspaceRootName = rootName;
        this.workspaceRootHandle = handle;
        this.editor.setWorkspaceHandle(handle);
        this.emit('workspace:change', { rootName, rootHandle: handle });
      },

      registerSlot: (slot, el, order = 50) => {
        const id = uid();
        this.slotItems[slot].push({ id, order, el });
        this.renderSlot(slot);
        this.syncStatusbarVisibility();
        return track(() => {
          this.slotItems[slot] = this.slotItems[slot].filter((x) => x.id !== id);
          el.remove();
          this.renderSlot(slot);
          this.syncStatusbarVisibility();
        });
      },

      registerSidebarPanel: (panel) => {
        this.sidebarPanels.push(panel);
        this.sidebarPanels.sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
        if (!this.activeSidebarPanelId) {
          this.activeSidebarPanelId = panel.id;
          if (window.innerWidth > 960) this.sidebarOpen = true;
        }
        this.syncSidebarUI();
        return track(() => {
          this.sidebarPanels = this.sidebarPanels.filter((p) => p.id !== panel.id);
          if (this.activeSidebarPanelId === panel.id) {
            this.activeSidebarPanelId = this.sidebarPanels[0]?.id ?? null;
          }
          if (!this.sidebarPanels.length) this.sidebarOpen = false;
          this.syncSidebarUI();
        });
      },

      openSidebar: (panelId) => {
        if (panelId && this.sidebarPanels.some((p) => p.id === panelId)) {
          this.activeSidebarPanelId = panelId;
        }
        this.sidebarOpen = true;
        this.syncSidebarUI();
      },

      toggleSidebar: () => this.toggleSidebar(),

      registerEditorExtension: (ext) => {
        const id = uid();
        this.editorExts.set(id, ext);
        this.syncEditorExtensions();
        return track(() => {
          this.editorExts.delete(id);
          this.syncEditorExtensions();
        });
      },

      registerMarkdownLanguages: (loader) => {
        const id = uid();
        this.langLoaders.set(id, loader);
        this.syncMarkdownLanguages();
        return track(() => {
          this.langLoaders.delete(id);
          this.syncMarkdownLanguages();
        });
      },

      injectStyle: (css) => {
        const style = document.createElement('style');
        style.setAttribute('data-qmx-mod-style', manifest.id);
        style.textContent = css;
        document.head.appendChild(style);
        return track(() => style.remove());
      },

      registerCommand: (cmd) => {
        this.commands.set(cmd.id, cmd);
        return track(() => this.commands.delete(cmd.id));
      },

      registerShortcut: (combo, handler) => {
        const id = uid();
        this.shortcuts.set(id, { combo: combo.toLowerCase(), handler });
        return track(() => this.shortcuts.delete(id));
      },

      registerSnippet: (snippet) => {
        this.snippets.set(snippet.id, snippet);
        return track(() => this.snippets.delete(snippet.id));
      },

      registerReaderHooks: (hooks) => {
        const id = uid();
        this.readerHooks.set(id, hooks);
        return track(() => this.readerHooks.delete(id));
      },

      registerPasteImageHandler: (fn, priority = 50) => {
        const id = uid();
        this.pasteHandlers.push({ id, priority, fn });
        this.pasteHandlers.sort((a, b) => b.priority - a.priority);
        return track(() => {
          this.pasteHandlers = this.pasteHandlers.filter((x) => x.id !== id);
        });
      },

      registerExportHook: (hook) => {
        const id = uid();
        this.exportHooks.set(id, hook);
        return track(() => this.exportHooks.delete(id));
      },

      getCommands: () => Array.from(this.commands.values()),
      getSnippets: () => Array.from(this.snippets.values()),
      getReaderHooks: () => Array.from(this.readerHooks.values()),
      getExportHooks: () => Array.from(this.exportHooks.values()),
      runNewFile: () => this.runNewFile(),
      runSave: () => this.runSave(),
      runOpenFile: () => this.runOpenFile(),

      getSetting: <T = unknown>(key: string) => this.getModuleSetting<T>(manifest, key),
      setSetting: (key, val) => this.setModuleSetting(manifest, key, val),

      storage: {
        get: <T = unknown>(key: string, fallback: T): T => {
          try {
            const raw = localStorage.getItem(`${LS_MOD_STORAGE_PREFIX}${manifest.id}:${key}`);
            return raw === null ? fallback : (JSON.parse(raw) as T);
          } catch {
            return fallback;
          }
        },
        set: (key, value) => {
          try {
            localStorage.setItem(`${LS_MOD_STORAGE_PREFIX}${manifest.id}:${key}`, JSON.stringify(value));
          } catch {
            // ignore
          }
        },
        remove: (key) => {
          try {
            localStorage.removeItem(`${LS_MOD_STORAGE_PREFIX}${manifest.id}:${key}`);
          } catch {
            // ignore
          }
        }
      },

      on: (event, fn) => {
        let set = this.listeners.get(event);
        if (!set) {
          set = new Set();
          this.listeners.set(event, set);
        }
        const wrapped = fn as (p: unknown) => void;
        set.add(wrapped);
        return track(() => set?.delete(wrapped));
      },

      emit: (event, payload) => this.emit(event, payload),
      toast: (msg) => this.toast(msg)
    };
  }

  /* ── Core Operations ── */
  getMarkdown(): string {
    return this.markdown;
  }

  getWorkspaceRootName(): string | undefined {
    return this.workspaceRootName;
  }

  setMarkdown(
    md: string,
    opts?: { markDirty?: boolean; fileName?: string; fileHandle?: FileSystemFileHandle }
  ): void {
    this.markdown = md;
    if (opts?.fileName) this.fileName = opts.fileName;
    if (opts && 'fileHandle' in opts) this.fileHandle = opts.fileHandle;
    if (isTauriDesktop()) {
      const np = getNativePath(this.fileHandle);
      try {
        if (np) localStorage.setItem(LS_DESKTOP_LAST_FILE, np);
        else if (opts && 'fileHandle' in opts) localStorage.removeItem(LS_DESKTOP_LAST_FILE);
      } catch {
        // ignore
      }
    }
    this.dirty = opts?.markDirty ?? false;
    try {
      this.suppressEditorChange = true;
      this.editor.setValue(md);
    } finally {
      this.suppressEditorChange = false;
    }
    this.updateTitle();
    this.saveDraft(md);
    this.emit('doc:load', { fileName: this.fileName, markdown: md });
    this.emit('doc:change', { markdown: md, dirty: this.dirty });
    const activeStage = this.stageViews.get(this.activeView);
    activeStage?.onMarkdownChange?.(md);
  }

  centerCursor(): void {
    this.editor.centerCursor();
  }

  setActiveView(viewId: string): void {
    if (viewId !== 'live' && viewId !== 'source' && !this.stageViews.has(viewId)) {
      viewId = 'live';
    }
    this.activeView = viewId;
    this.rootEl.setAttribute('data-view', viewId);

    const edHost = document.getElementById('qmx-editor-host')!;
    const viewHost = document.getElementById('qmx-stage-view-host')!;

    if (this.activeStageViewCleanup) {
      this.activeStageViewCleanup();
      this.activeStageViewCleanup = null;
    }

    document.querySelectorAll<HTMLButtonElement>('#qmx-mode-seg button').forEach((b) => {
      const id = b.dataset.coreView || b.dataset.stageView;
      const active = id === viewId;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });

    if (viewId === 'live' || viewId === 'source') {
      viewHost.hidden = true;
      viewHost.innerHTML = '';
      edHost.hidden = false;
      this.editor.setLivePreview(viewId === 'live');
      this.editor.focus();
    } else {
      edHost.hidden = true;
      viewHost.hidden = false;
      viewHost.innerHTML = '';
      const reg = this.stageViews.get(viewId)!;
      const cleanup = reg.mount(viewHost);
      if (typeof cleanup === 'function') this.activeStageViewCleanup = cleanup;
    }

    this.emit('mode:change', { mode: viewId });
  }

  jumpToHeading(headingId: string, line: number): void {
    if (this.activeView === 'live' || this.activeView === 'source') {
      this.editor.scrollToLine(line);
      return;
    }
    const stage = this.stageViews.get(this.activeView);
    stage?.onJumpToHeading?.(headingId, line);
  }

  toggleSidebar(): void {
    if (!this.sidebarPanels.length) return;
    this.sidebarOpen = !this.sidebarOpen;
    this.syncSidebarUI();
  }

  private confirmUnsavedBeforeNew(): Promise<'save' | 'discard' | 'cancel'> {
    return new Promise((resolve) => {
      document.getElementById('qmx-unsaved-confirm')?.remove();
      const backdrop = document.createElement('div');
      backdrop.id = 'qmx-unsaved-confirm';
      backdrop.className = 'qmx-confirm-backdrop';
      backdrop.innerHTML = `
        <div class="qmx-confirm-card" role="dialog" aria-modal="true" aria-labelledby="qmx-confirm-title">
          <h3 class="qmx-confirm-title" id="qmx-confirm-title">当前文档有未保存的更改</h3>
          <p class="qmx-confirm-desc">「${escapeHtml(this.fileName)}」尚未保存到本地文件。新建空白 <code>.md</code> 前，如何处理当前内容？</p>
          <div class="qmx-confirm-actions">
            <button type="button" class="qmx-btn" data-act="cancel">取消</button>
            <button type="button" class="qmx-btn qmx-btn-outline" data-act="discard">不保存直接新建</button>
            <button type="button" class="qmx-btn qmx-btn-primary" data-act="save">保存并新建</button>
          </div>
        </div>
      `;
      const finish = (choice: 'save' | 'discard' | 'cancel') => {
        window.removeEventListener('keydown', onKey, true);
        backdrop.remove();
        resolve(choice);
      };
      const onKey = (ev: KeyboardEvent) => {
        if (ev.key === 'Escape') {
          ev.preventDefault();
          ev.stopPropagation();
          finish('cancel');
        }
      };
      backdrop.addEventListener('click', (ev) => {
        if (ev.target === backdrop) finish('cancel');
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
        btn.addEventListener('click', () => finish(btn.dataset.act as 'save' | 'discard' | 'cancel'));
      });
      this.rootEl.appendChild(backdrop);
      window.addEventListener('keydown', onKey, true);
      (backdrop.querySelector('[data-act="save"]') as HTMLButtonElement | null)?.focus();
    });
  }

  private suggestSaveFileName(): string {
    if (this.fileHandle || this.fileName !== '未命名.md') return this.fileName;
    const fm = parseFrontMatter(this.markdown);
    const rawTitle =
      fm.data.title?.trim() ||
      fm.body.match(/^\s*#\s+(.+?)\s*#*\s*$/m)?.[1]?.replace(/[`*_~[\]()]/g, '').trim();
    if (!rawTitle) return this.fileName;
    const safe = rawTitle.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!safe) return this.fileName;
    return safe.endsWith('.md') ? safe : `${safe}.md`;
  }

  async runNewFile(): Promise<void> {
    if (!this.fileHandle && !this.dirty && this.markdown.trim() === '') {
      if (this.activeView !== 'live' && this.activeView !== 'source') this.setActiveView('live');
      this.editor.focus();
      this.toast('当前已是空白文档');
      return;
    }

    if (this.dirty && this.markdown.trim().length > 0) {
      const choice = await this.confirmUnsavedBeforeNew();
      if (choice === 'cancel') return;
      if (choice === 'save') {
        await this.runSave();
        if (this.dirty) return; // User canceled save dialog or save failed
      }
    }

    if (this.draftTimer) {
      window.clearTimeout(this.draftTimer);
      this.draftTimer = undefined;
    }
    this.setMarkdown('', { fileName: '未命名.md', fileHandle: undefined, markDirty: false });
    if (this.activeView !== 'live' && this.activeView !== 'source') {
      this.setActiveView('live');
    } else {
      this.editor.focus();
    }
    this.toast('已新建空白文档（Ctrl+S 可随时保存为 .md）');
  }

  async runOpenFile(): Promise<void> {
    try {
      const res = await openLocalMarkdown();
      if (!res) return;
      this.setMarkdown(res.content, { fileName: res.name, fileHandle: res.handle, markDirty: false });
      this.toast(`已打开 ${res.name}`);
    } catch (err) {
      this.toast(`打开失败：${(err as Error).message}`);
    }
  }

  async runSave(): Promise<void> {
    try {
      const suggestedName = this.suggestSaveFileName();
      const res = await saveLocalMarkdown(this.markdown, suggestedName, this.fileHandle);
      if (!res) return;
      this.fileName = res.name;
      if (res.handle) this.fileHandle = res.handle;
      if (isTauriDesktop()) {
        const np = getNativePath(this.fileHandle);
        try {
          if (np) localStorage.setItem(LS_DESKTOP_LAST_FILE, np);
        } catch {
          // ignore
        }
      }
      this.dirty = false;
      this.updateTitle();
      this.emit('doc:save', { fileName: res.name });
      this.toast(res.method === 'disk' ? `已保存：${res.name}` : `已下载：${res.name}`);
    } catch (err) {
      this.toast(`保存失败：${(err as Error).message}`);
    }
  }

  private async handlePasteImage(file: File): Promise<void> {
    // Allow installed modules (like images-export or custom R2/PicGo plugin) to handle image paste first
    for (const h of this.pasteHandlers) {
      try {
        const res = await h.fn({ file, workspaceRoot: this.workspaceRootHandle });
        if (res) {
          this.editor.insertText(`![图片](${res.markdownUrl})`);
          if (res.toast) this.toast(res.toast);
          return;
        }
      } catch (err) {
        this.toast(`图片处理失败：${(err as Error).message}`);
        return;
      }
    }
    // Minimal bare fallback: inline Data URL so paste still works out of the box
    const reader = new FileReader();
    reader.onload = () => {
      this.editor.insertText(`![图片](${String(reader.result || '')})`);
      this.toast('已内嵌粘贴图片（开启「图片托管」模块可自动转 WebP 存本地/图床）');
    };
    reader.readAsDataURL(file);
  }

  /* ── Slot & Shell Synchronizers ── */
  private renderSlot(slot: SlotName): void {
    const container = document.getElementById(`slot-${slot}`);
    if (!container) return;
    this.slotItems[slot].sort((a, b) => a.order - b.order);
    container.innerHTML = '';
    for (const item of this.slotItems[slot]) {
      container.appendChild(item.el);
    }
  }

  private syncStatusbarVisibility(): void {
    const bar = document.getElementById('qmx-statusbar');
    const hasStatus = this.slotItems.statusLeft.length > 0 || this.slotItems.statusRight.length > 0;
    if (bar) bar.hidden = !hasStatus;
    this.rootEl.setAttribute('data-has-status', hasStatus ? '1' : '0');
  }

  private syncSidebarUI(): void {
    const toggleBtn = document.getElementById('qmx-btn-sidebar');
    const aside = document.getElementById('qmx-sidebar');
    const tabsEl = document.getElementById('qmx-side-tabs');
    const paneEl = document.getElementById('qmx-side-pane');

    const hasPanels = this.sidebarPanels.length > 0;
    if (toggleBtn) toggleBtn.hidden = !hasPanels;
    if (aside) aside.hidden = !hasPanels;
    this.rootEl.setAttribute('data-has-sidebar', hasPanels ? '1' : '0');
    this.rootEl.setAttribute('data-sidebar-open', hasPanels && this.sidebarOpen ? '1' : '0');

    if (this.activeSidebarCleanup) {
      this.activeSidebarCleanup();
      this.activeSidebarCleanup = null;
    }
    if (!hasPanels || !tabsEl || !paneEl) return;

    if (!this.activeSidebarPanelId || !this.sidebarPanels.some((p) => p.id === this.activeSidebarPanelId)) {
      this.activeSidebarPanelId = this.sidebarPanels[0].id;
    }

    tabsEl.innerHTML = '';
    tabsEl.hidden = this.sidebarPanels.length <= 1;
    for (const p of this.sidebarPanels) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'qmx-side-tab' + (p.id === this.activeSidebarPanelId ? ' is-active' : '');
      btn.textContent = p.title;
      btn.addEventListener('click', () => {
        this.activeSidebarPanelId = p.id;
        this.syncSidebarUI();
      });
      tabsEl.appendChild(btn);
    }

    paneEl.innerHTML = '';
    const cur = this.sidebarPanels.find((p) => p.id === this.activeSidebarPanelId);
    if (cur) {
      const cleanup = cur.render(paneEl);
      if (typeof cleanup === 'function') this.activeSidebarCleanup = cleanup;
    }
  }

  private syncEditorExtensions(): void {
    this.editor.setModuleExtensions(Array.from(this.editorExts.values()));
  }

  private async syncMarkdownLanguages(): Promise<void> {
    if (this.langLoaders.size === 0) {
      this.editor.setMarkdownCodeLanguages(undefined);
      return;
    }
    const merged: LanguageDescription[] = [];
    for (const loader of this.langLoaders.values()) {
      try {
        const res = await loader();
        if (Array.isArray(res)) merged.push(...(res as LanguageDescription[]));
      } catch {
        // ignore
      }
    }
    this.editor.setMarkdownCodeLanguages(merged.length ? merged : undefined);
  }

  async openDesktopPath(fullPath: string, silent = false): Promise<boolean> {
    if (!isTauriDesktop()) return false;
    try {
      if (/\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i.test(fullPath)) {
        const fh = createDesktopFileHandle(fullPath);
        const file = await fh.getFile();
        await this.handlePasteImage(file);
        return true;
      }
      const res = await desktopOpenFileByPath(fullPath);
      if (!res) return false;
      this.setMarkdown(res.content, { fileName: res.name, fileHandle: res.handle, markDirty: false });
      if (!silent) this.toast(`已打开 ${res.name}`);
      return true;
    } catch (err) {
      if (!silent) this.toast(`打开失败：${(err as Error).message}`);
      return false;
    }
  }

  getLastDesktopFilePath(): string | null {
    try {
      return localStorage.getItem(LS_DESKTOP_LAST_FILE);
    } catch {
      return null;
    }
  }

  isDirty(): boolean {
    return this.dirty;
  }

  registerCoreCommand(cmd: QmxCommand): void {
    this.commands.set(cmd.id, cmd);
  }

  private updateTitle(): void {
    const wrap = document.getElementById('qmx-doc-title');
    const nameEl = document.getElementById('qmx-doc-name');
    if (nameEl) nameEl.textContent = this.fileName;
    if (wrap) wrap.classList.toggle('is-dirty', this.dirty);
    const fullTitle = `${this.dirty ? '• ' : ''}${this.fileName} — Qmarkdownx`;
    document.title = fullTitle;
    desktopSetWindowTitle(fullTitle);
  }

  private updateModuleBadge(): void {
    const el = document.getElementById('qmx-mod-count');
    if (el) el.textContent = String(this.activeModules.size);
  }

  emit<K extends KernelEventName>(event: K, payload: KernelEvents[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  toast(msg: string): void {
    const el = document.getElementById('qmx-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-show');
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.remove('is-show'), 2400);
  }

  /* ── Left Floating Markdown Syntax Cheat Sheet (Alt+T, 10s auto-dismiss or click) ── */
  private ensureSyntaxHintEl(): HTMLElement {
    if (this.syntaxHintEl) return this.syntaxHintEl;
    const panel = document.createElement('aside');
    panel.id = 'qmx-syntax-hint';
    panel.className = 'qmx-syntax-hint';
    panel.setAttribute('role', 'complementary');
    panel.setAttribute('aria-label', 'Markdown 语法速查');
    panel.setAttribute('aria-hidden', 'true');

    const bodyHtml = SYNTAX_HINT_SECTIONS.map(
      (sec) => `
        <div class="qmx-sh-group">
          <div class="qmx-sh-group-title">${escapeHtml(sec.group)}</div>
          <ul class="qmx-sh-list">
            ${sec.items
              .map(
                (it) => `
                  <li class="qmx-sh-item">
                    <code class="qmx-sh-code">${escapeHtml(it.syntax)}</code>
                    <span class="qmx-sh-label">${escapeHtml(it.label)}${it.key ? `<kbd class="qmx-sh-kbd">${escapeHtml(it.key)}</kbd>` : ''}</span>
                  </li>
                `
              )
              .join('')}
          </ul>
        </div>
      `
    ).join('');

    panel.innerHTML = `
      <div class="qmx-sh-head">
        <div class="qmx-sh-title-wrap">
          <span class="qmx-sh-title">Markdown 语法速查</span>
          <span class="qmx-sh-timer" data-sh-timer>10s</span>
        </div>
        <button type="button" class="qmx-sh-close" data-sh-close title="关闭语法提示 (Alt+T / Esc)" aria-label="关闭语法提示">×</button>
      </div>
      <div class="qmx-sh-body">${bodyHtml}</div>
      <div class="qmx-sh-foot">
        <span>点击悬浮窗或按 Alt+T 立即关闭</span>
        <div class="qmx-sh-progress" aria-hidden="true"><span class="qmx-sh-bar" data-sh-bar></span></div>
      </div>
    `;

    // Clicking anywhere on the floating card (or the × button) dismisses immediately
    panel.addEventListener('click', () => this.hideSyntaxHint());
    this.rootEl.appendChild(panel);
    this.syntaxHintEl = panel;
    return panel;
  }

  showSyntaxHint(): void {
    const panel = this.ensureSyntaxHintEl();
    this.clearSyntaxHintTimers();

    const timerEl = panel.querySelector<HTMLElement>('[data-sh-timer]');
    const barEl = panel.querySelector<HTMLElement>('[data-sh-bar]');
    const startedAt = Date.now();
    if (timerEl) timerEl.textContent = '10s';

    // Restart 10s linear shrink animation cleanly
    if (barEl) {
      barEl.style.animation = 'none';
      void barEl.offsetWidth;
      barEl.style.animation = `qmx-sh-countdown ${SYNTAX_HINT_DURATION_MS}ms linear forwards`;
    }

    panel.classList.add('is-open');
    panel.setAttribute('aria-hidden', 'false');

    this.syntaxHintTick = window.setInterval(() => {
      const remain = Math.max(0, Math.ceil((SYNTAX_HINT_DURATION_MS - (Date.now() - startedAt)) / 1000));
      if (timerEl) timerEl.textContent = `${remain}s`;
    }, 250);

    this.syntaxHintTimer = window.setTimeout(() => {
      this.hideSyntaxHint();
    }, SYNTAX_HINT_DURATION_MS);
  }

  hideSyntaxHint(): void {
    this.clearSyntaxHintTimers();
    if (!this.syntaxHintEl) return;
    this.syntaxHintEl.classList.remove('is-open');
    this.syntaxHintEl.setAttribute('aria-hidden', 'true');
  }

  toggleSyntaxHint(): void {
    if (this.syntaxHintEl?.classList.contains('is-open')) {
      this.hideSyntaxHint();
    } else {
      this.showSyntaxHint();
    }
  }

  private clearSyntaxHintTimers(): void {
    if (this.syntaxHintTimer) {
      window.clearTimeout(this.syntaxHintTimer);
      this.syntaxHintTimer = undefined;
    }
    if (this.syntaxHintTick) {
      window.clearInterval(this.syntaxHintTick);
      this.syntaxHintTick = undefined;
    }
  }

  /* ── Expose Clean Global SDK for Third-Party Developers ── */
  private exposeGlobalSDK(): void {
    (window as unknown as Record<string, unknown>).QMarkdownx = {
      version: this.version,
      registerModule: (mod: unknown) => this.registerRuntimeModule(mod),
      enableModule: (id: string) => this.enableBuiltinModule(id),
      disableModule: (id: string) => this.disableModule(id),
      listActiveModules: () => Array.from(this.activeModules.keys()),
      getMarkdown: () => this.markdown,
      setMarkdown: (md: string) => this.setMarkdown(md),
      newFile: () => this.runNewFile(),
      toggleSyntaxHint: () => this.toggleSyntaxHint(),
      insertText: (txt: string) => this.editor.insertText(txt),
      getActiveView: () => this.activeView,
      setActiveView: (v: string) => this.setActiveView(v)
    };
  }
}
