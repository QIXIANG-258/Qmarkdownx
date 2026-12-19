import type { Extension } from '@codemirror/state';

export type CoreMode = 'live' | 'source';

export type ModuleCategory = 'reading' | 'writing' | 'syntax' | 'appearance' | 'io' | 'community';

export type SlotName =
  | 'topLeft'
  | 'topCenter'
  | 'topRight'
  | 'statusLeft'
  | 'statusRight'
  | 'overlay';

export interface SettingField {
  key: string;
  label: string;
  description?: string;
  type: 'boolean' | 'number' | 'string' | 'select' | 'color' | 'textarea';
  default: boolean | number | string;
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ label: string; value: string }>;
  placeholder?: string;
}

export interface QmxModuleManifest {
  id: string;
  name: string;
  version: string;
  description: string;
  category: ModuleCategory;
  author?: string;
  weightHint?: string; // e.g. "零依赖 ~3 KB" | "懒加载 KaTeX"
  permissions?: string[];
  settingsSchema?: SettingField[];
  source?: 'builtin' | 'third-party-code' | 'third-party-url' | 'runtime';
  sourceUrl?: string;
}

export interface SidebarPanelRegistration {
  id: string;
  title: string;
  order?: number;
  render: (container: HTMLElement) => void | (() => void);
}

export interface StageViewRegistration {
  id: string;
  title: string;
  shortcut?: string;
  mount: (container: HTMLElement) => void | (() => void);
  onMarkdownChange?: (markdown: string) => void;
  onJumpToHeading?: (headingId: string, line: number) => void;
}

export interface QmxCommand {
  id: string;
  title: string;
  subtitle?: string;
  shortcut?: string;
  run: () => void | Promise<void>;
}

export interface QmxSnippet {
  id: string;
  name: string;
  description: string;
  content: string;
  builtin?: boolean;
}

export interface ReaderTransformContext {
  markdown: string;
  blocks: string[];
}

export interface ReaderHooks {
  /** Pre-markdown transform (e.g. extract $$math$$ before marked parses) */
  preprocessMarkdown?: (ctx: ReaderTransformContext) => ReaderTransformContext;
  /** Code highlighter for reader fenced blocks */
  highlightCode?: (code: string, lang: string) => string | null;
  /** Post-DOM hook after reader renders HTML */
  postRenderDom?: (proseEl: HTMLElement) => void;
}

export interface PasteImageContext {
  file: File;
  workspaceRoot?: FileSystemDirectoryHandle;
}

export type PasteImageHandler = (
  ctx: PasteImageContext
) => Promise<{ markdownUrl: string; toast?: string } | null>;

export interface ExportHookContext {
  title: string;
  markdown: string;
  html: string;
}

export type ExportHook = (ctx: ExportHookContext) => ExportHookContext;

export interface Disposable {
  dispose: () => void;
}

export interface KernelEvents {
  'doc:change': { markdown: string; dirty: boolean };
  'doc:load': { fileName: string; markdown: string };
  'doc:save': { fileName: string };
  'cursor:change': { line: number; col: number };
  'mode:change': { mode: string };
  'workspace:change': { rootName?: string; rootHandle?: FileSystemDirectoryHandle };
  'theme:change': { isDark: boolean; themeId: string };
  'settings:change': { moduleId: string; key: string; value: unknown };
}

export type KernelEventName = keyof KernelEvents;

export interface QmxModuleContext {
  readonly manifest: QmxModuleManifest;
  readonly kernelVersion: string;

  /** Document & Editor */
  getMarkdown: () => string;
  setMarkdown: (md: string, opts?: { markDirty?: boolean; fileName?: string; fileHandle?: FileSystemFileHandle }) => void;
  insertText: (text: string) => void;
  scrollToLine: (line: number) => void;
  jumpToHeading: (headingId: string, line: number) => void;
  getFileName: () => string;
  getCursor: () => { line: number; col: number };
  focusEditor: () => void;

  /** Modes & Views */
  getActiveView: () => string; // 'live' | 'source' | registered stage view id (e.g. 'reader')
  setActiveView: (viewId: string) => void;
  registerStageView: (view: StageViewRegistration) => Disposable;

  /** Workspace handle (shared across modules like workspace + images + reader) */
  getWorkspaceRoot: () => FileSystemDirectoryHandle | undefined;
  setWorkspaceRoot: (rootName?: string, handle?: FileSystemDirectoryHandle) => void;

  /** UI Slots (auto-cleaned on module disable!) */
  registerSlot: (slot: SlotName, el: HTMLElement, order?: number) => Disposable;
  registerSidebarPanel: (panel: SidebarPanelRegistration) => Disposable;
  openSidebar: (panelId?: string) => void;
  toggleSidebar: () => void;

  /** CodeMirror 6 Dynamic Extensions (auto-removed on module disable!) */
  registerEditorExtension: (ext: Extension) => Disposable;
  registerMarkdownLanguages: (loader: () => Promise<unknown>) => Disposable;

  /** Styles & CSS */
  injectStyle: (css: string) => Disposable;

  /** Commands, Shortcuts, Snippets, Hooks */
  registerCommand: (cmd: QmxCommand) => Disposable;
  registerShortcut: (combo: string, handler: (e: KeyboardEvent) => void) => Disposable;
  registerSnippet: (snippet: QmxSnippet) => Disposable;
  registerReaderHooks: (hooks: ReaderHooks) => Disposable;
  registerPasteImageHandler: (handler: PasteImageHandler, priority?: number) => Disposable;
  registerExportHook: (hook: ExportHook) => Disposable;

  /** Read cross-module registries (for palette, export, reader, etc.) */
  getCommands: () => QmxCommand[];
  getSnippets: () => QmxSnippet[];
  getReaderHooks: () => ReaderHooks[];
  getExportHooks: () => ExportHook[];
  runNewFile: () => Promise<void>;
  runSave: () => Promise<void>;
  runOpenFile: () => Promise<void>;

  /** Module-scoped settings & storage */
  getSetting: <T = unknown>(key: string) => T;
  setSetting: (key: string, value: unknown) => void;
  storage: {
    get: <T = unknown>(key: string, fallback: T) => T;
    set: (key: string, value: unknown) => void;
    remove: (key: string) => void;
  };

  /** Events & UI feedback */
  on: <K extends KernelEventName>(event: K, fn: (payload: KernelEvents[K]) => void) => Disposable;
  emit: <K extends KernelEventName>(event: K, payload: KernelEvents[K]) => void;
  toast: (msg: string) => void;
}

export interface QmxModule {
  manifest: QmxModuleManifest;
  setup: (ctx: QmxModuleContext) => void | (() => void) | Promise<void | (() => void)>;
}

export interface BuiltinModuleEntry {
  manifest: QmxModuleManifest;
  load: () => Promise<{ default: QmxModule }>;
}

export interface PresetProfile {
  id: 'bare' | 'writer' | 'studio';
  name: string;
  tagline: string;
  badge?: string;
  pros: string[];
  tradeoffs: string[];
  modules: string[];
}

export interface StoredThirdPartyModule {
  id: string;
  name: string;
  sourceType: 'code' | 'url';
  code?: string;
  url?: string;
  enabled: boolean;
  installedAt: string;
}

export interface OutlineItem {
  level: number;
  text: string;
  id: string;
  line: number;
}

export interface FrontMatterResult {
  raw: string | null;
  data: Record<string, string>;
  body: string;
  endLine: number;
}
