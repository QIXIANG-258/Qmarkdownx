export type ViewMode = 'live' | 'reader' | 'source';

export type SidebarTab = 'outline' | 'files';

export interface ThemeTokens {
  bg: string;
  bgSurface: string;
  bgElevated: string;
  bgCode: string;
  ink: string;
  inkMuted: string;
  inkFaint: string;
  accent: string;
  accentSoft: string;
  border: string;
  borderStrong: string;
  selection: string;
  quoteBar: string;
  quoteBg: string;
  syntaxMuted: string;
}

export interface ThemePack {
  id: string;
  name: string;
  description: string;
  isDark: boolean;
  fontBody?: string;
  fontHeading?: string;
  fontMono?: string;
  tokens: ThemeTokens;
  extraCss?: string;
  builtin?: boolean;
}

export interface SnippetItem {
  id: string;
  name: string;
  description: string;
  content: string;
  builtin?: boolean;
}

export interface TypographyConfig {
  fontPreset: 'sans' | 'serif' | 'mono' | 'custom';
  customFont: string;
  fontSize: number;      // px, 14..22
  lineHeight: number;    // 1.45..2.15
  maxWidth: number;      // px, 600..980
  paragraphSpacing: number; // em, 0.6..1.5
}

export interface AppSettings {
  themeId: string;
  typography: TypographyConfig;
  typewriterMode: boolean;
  focusMode: boolean;
  autoHideChrome: boolean;
  showWordCount: boolean;
  customCss: string;
  customThemes: ThemePack[];
  customSnippets: SnippetItem[];
}

export interface OutlineItem {
  level: number;
  text: string;
  id: string;
  line: number; // 1-based line number in raw markdown
}

export interface DocStats {
  words: number;
  cjkChars: number;
  latinWords: number;
  chars: number;
  lines: number;
  readMinutes: number;
}

export interface FrontMatterResult {
  raw: string | null;
  data: Record<string, string>;
  body: string;
  endLine: number; // 0 if none, otherwise 1-based closing --- line
}

export interface WorkspaceFileNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  handle?: FileSystemFileHandle | FileSystemDirectoryHandle;
  children?: WorkspaceFileNode[];
}

export interface QmxCommand {
  id: string;
  title: string;
  subtitle?: string;
  shortcut?: string;
  group?: string;
  run: () => void | Promise<void>;
}

export interface QmxExportContext {
  title: string;
  markdown: string;
  html: string;
}

export type QmxExportHook = (ctx: QmxExportContext) => QmxExportContext;

export interface QmxPlugin {
  id: string;
  name: string;
  version?: string;
  setup: (api: QMarkdownxAPI) => void;
}

export interface QMarkdownxAPI {
  version: string;
  getMarkdown: () => string;
  setMarkdown: (md: string) => void;
  insertText: (text: string) => void;
  getMode: () => ViewMode;
  setMode: (mode: ViewMode) => void;
  registerTheme: (theme: ThemePack) => void;
  applyTheme: (themeId: string) => void;
  registerCommand: (cmd: QmxCommand) => void;
  registerSnippet: (snippet: SnippetItem) => void;
  registerExportHook: (hook: QmxExportHook) => void;
  use: (plugin: QmxPlugin) => void;
}
