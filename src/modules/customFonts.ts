import { escapeHtml } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

/* ==========================================================================
 * Qmarkdownx — 自定义字体工坊 (Independent Modular Suite)
 *
 * 零外部依赖、按需懒加载、热卸载零残留：
 * 1. 正文 / 标题 / 代码等宽 三轨独立配字（与「主题、背景与字体」和平共存）
 * 2. 本地 .ttf / .otf / .woff2 / .woff 字体文件离线导入（IndexedDB + FontFace API）
 * 3. 本机已装字体一键扫描（queryLocalFonts + 跨浏览器降级）与实时命中检测
 * 4. 在线 Web 字体 CSS 样式表接入（https://）
 * 5. 标题/正文字重微调、防伪加粗（font-synthesis-weight: none）与等宽数字开关
 * ========================================================================== */

interface CustomFontMeta {
  id: string;
  family: string;
  fileName: string;
  format: string;
  weight: string;
  style: 'normal' | 'italic';
  sizeBytes: number;
  addedAt: string;
}

interface WebFontLink {
  id: string;
  url: string;
  label: string;
}

type FallbackKind = 'sans' | 'serif' | 'mono' | 'none';

interface FontSlotConfig {
  mode: 'inherit' | 'sync-body' | 'custom';
  family: string;
  fallback: FallbackKind;
}

interface CustomFontsState {
  body: FontSlotConfig;
  heading: FontSlotConfig;
  mono: FontSlotConfig;
  headingWeight: 'default' | '500' | '600' | '700';
  bodyWeight: 'default' | '400' | '500';
  noFauxBold: boolean;
  tabularNums: boolean;
  importedFonts: CustomFontMeta[];
  webLinks: WebFontLink[];
}

type DrawerTab = 'assign' | 'library' | 'system';

interface LocalFontData {
  family: string;
  fullName?: string;
  style?: string;
}

type WindowWithLocalFonts = Window & {
  queryLocalFonts?: () => Promise<LocalFontData[]>;
};

const IDB_NAME = 'qmarkdownx-custom-fonts-v1';
const IDB_STORE = 'files';
const MAX_FONT_FILE_BYTES = 45 * 1024 * 1024; // 45 MB (covers full CJK OTF/TTF)
const ALLOWED_EXTS = new Set(['woff2', 'woff', 'otf', 'ttf']);

const FALLBACK_STACKS: Record<FallbackKind, string> = {
  sans: '"PingFang SC", "Hiragino Sans GB", "Segoe UI", "Microsoft YaHei UI", system-ui, -apple-system, sans-serif',
  serif: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif',
  mono: '"Maple Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", monospace',
  none: ''
};

const FALLBACK_LABELS: Record<FallbackKind, string> = {
  sans: '自动补中文无衬线回退',
  serif: '自动补中文衬线回退',
  mono: '自动补等宽代码回退',
  none: '不追加回退栈（纯手写）'
};

const WEIGHT_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '400 700', label: '常规–粗体通用 (400–700)' },
  { value: '100 900', label: '可变字体全字重 (100–900)' },
  { value: '300', label: '细体 Light (300)' },
  { value: '400', label: '常规 Regular (400)' },
  { value: '500', label: '中等 Medium (500)' },
  { value: '600', label: '半粗 SemiBold (600)' },
  { value: '700', label: '粗体 Bold (700)' }
];

const CURATED_LOCAL_PRESETS: Record<'body' | 'heading' | 'mono', Array<{ label: string; family: string }>> = {
  body: [
    { label: '霞鹜文楷', family: 'LXGW WenKai' },
    { label: '思源黑体', family: 'Noto Sans SC' },
    { label: '思源宋体', family: 'Noto Serif SC' },
    { label: 'MiSans', family: 'MiSans' },
    { label: '鸿蒙黑体', family: 'HarmonyOS Sans SC' },
    { label: '更纱黑体', family: 'Sarasa Gothic SC' },
    { label: '微软雅黑', family: 'Microsoft YaHei UI' },
    { label: '苹方', family: 'PingFang SC' }
  ],
  heading: [
    { label: '思源宋体', family: 'Noto Serif SC' },
    { label: '霞鹜文楷', family: 'LXGW WenKai' },
    { label: '方正书宋', family: 'FZShuSong-Z01' },
    { label: '华文宋体', family: 'Songti SC' },
    { label: '思源黑体', family: 'Noto Sans SC' },
    { label: 'Georgia', family: 'Georgia' }
  ],
  mono: [
    { label: 'Maple Mono', family: 'Maple Mono' },
    { label: 'JetBrains Mono', family: 'JetBrains Mono' },
    { label: 'Fira Code', family: 'Fira Code' },
    { label: 'Cascadia Code', family: 'Cascadia Code' },
    { label: '更纱等宽', family: 'Sarasa Mono SC' },
    { label: 'Iosevka', family: 'Iosevka' },
    { label: 'Consolas', family: 'Consolas' }
  ]
};

const ICON_TYPE =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19 9.5 5 15 19"/><path d="M6 14.5h7"/><path d="M19.5 19v-5.2a2.8 2.8 0 0 0-4.7-2"/><circle cx="17.2" cy="16.4" r="2.3"/></svg>';
const ICON_CLOSE =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

const MODULE_CSS = `
.qmx-cf-specimen {
  padding: 13px 15px;
  border-radius: 9px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.qmx-cf-specimen-kicker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--qmx-font-mono);
  font-size: 10.5px;
  letter-spacing: 0.06em;
  color: var(--qmx-ink-faint);
}
.qmx-cf-spec-h {
  font-family: var(--qmx-font-heading);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--qmx-ink);
}
.qmx-cf-spec-b {
  font-family: var(--qmx-font-body);
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--qmx-ink-muted);
}
.qmx-cf-spec-m {
  font-family: var(--qmx-font-mono);
  font-size: 12px;
  line-height: 1.5;
  padding: 5px 8px;
  border-radius: 5px;
  background: var(--qmx-bg-code);
  color: var(--qmx-accent);
  overflow-x: auto;
  white-space: nowrap;
}
.qmx-cf-card {
  padding: 12px;
  border-radius: 9px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.qmx-cf-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.qmx-cf-card-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--qmx-ink);
}
.qmx-cf-tag {
  font-family: var(--qmx-font-mono);
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--qmx-bg-surface);
  border: 1px solid var(--qmx-border);
  color: var(--qmx-ink-faint);
}
.qmx-cf-tag.is-on {
  background: var(--qmx-accent-soft);
  border-color: color-mix(in srgb, var(--qmx-accent) 40%, transparent);
  color: var(--qmx-accent);
}
.qmx-cf-status {
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 5px;
  font-family: var(--qmx-font-mono);
}
.qmx-cf-status.is-hit {
  color: var(--qmx-accent);
  background: var(--qmx-accent-soft);
}
.qmx-cf-status.is-miss {
  color: #b45309;
  background: rgba(180, 83, 9, 0.11);
}
[data-qmx-dark="1"] .qmx-cf-status.is-miss {
  color: #f5b971;
  background: rgba(245, 185, 113, 0.14);
}
[data-qmx-dark="1"] .qmx-cf-card .qmx-btn-primary {
  color: #0e1613;
  font-weight: 600;
}
.qmx-cf-dropzone {
  padding: 18px 14px;
  border-radius: 9px;
  border: 1.5px dashed var(--qmx-border-strong);
  background: var(--qmx-bg);
  text-align: center;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  transition: border-color 0.16s, background-color 0.16s;
}
.qmx-cf-dropzone:hover,
.qmx-cf-dropzone.is-drag {
  border-color: var(--qmx-accent);
  background: var(--qmx-accent-soft);
}
.qmx-cf-dropzone strong {
  font-size: 13px;
  color: var(--qmx-ink);
}
.qmx-cf-dropzone small {
  font-size: 11.5px;
  color: var(--qmx-ink-faint);
  line-height: 1.5;
}
.qmx-cf-lib-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.qmx-cf-lib-item {
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.qmx-cf-lib-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.qmx-cf-lib-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--qmx-ink);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.qmx-cf-lib-sample {
  font-size: 14px;
  color: var(--qmx-ink-muted);
  padding: 4px 8px;
  border-radius: 5px;
  background: var(--qmx-bg-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.qmx-cf-lib-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 11px;
  font-family: var(--qmx-font-mono);
  color: var(--qmx-ink-faint);
}
.qmx-cf-pill-imported {
  border-style: dashed;
  border-color: color-mix(in srgb, var(--qmx-accent) 45%, var(--qmx-border));
}
.qmx-cf-sys-list {
  max-height: 230px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 2px;
}
.qmx-cf-sys-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 9px;
  border-radius: 6px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
}
.qmx-cf-sys-name {
  font-size: 13px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.qmx-cf-note {
  font-size: 11.5px;
  line-height: 1.55;
  color: var(--qmx-ink-faint);
  margin: 0;
}
.qmx-cf-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
`;

/* ── Minimal Zero-Dependency IndexedDB Store for Binary Font Files ── */

function openFontDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('无法打开字体数据库'));
  });
}

async function idbPutFont(id: string, buffer: ArrayBuffer): Promise<void> {
  const db = await openFontDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ id, buffer });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('写入字体库失败'));
    });
  } finally {
    db.close();
  }
}

async function idbGetFont(id: string): Promise<ArrayBuffer | null> {
  const db = await openFontDb();
  try {
    return await new Promise<ArrayBuffer | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => {
        const rec = req.result as { id: string; buffer?: ArrayBuffer } | undefined;
        resolve(rec?.buffer ?? null);
      };
      req.onerror = () => reject(req.error || new Error('读取字体库失败'));
    });
  } finally {
    db.close();
  }
}

async function idbDeleteFont(id: string): Promise<void> {
  const db = await openFontDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('删除字体失败'));
    });
  } finally {
    db.close();
  }
}

/* ── Font Parsing, Formatting & Hit-Detection Helpers ── */

function defaultState(): CustomFontsState {
  return {
    body: { mode: 'inherit', family: '', fallback: 'sans' },
    heading: { mode: 'inherit', family: '', fallback: 'serif' },
    mono: { mode: 'inherit', family: '', fallback: 'mono' },
    headingWeight: 'default',
    bodyWeight: 'default',
    noFauxBold: false,
    tabularNums: false,
    importedFonts: [],
    webLinks: []
  };
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function cleanSingleFamily(raw: string): string {
  return raw.trim().replace(/^["']+|["']+$/g, '').replace(/[;\n\r{}]/g, '').trim();
}

/** Format user-entered family name or comma-separated stack safely for CSS font-family. */
function formatCssFontStack(raw: string, fallback: FallbackKind): string {
  const parts = raw
    .split(',')
    .map((p) => cleanSingleFamily(p))
    .filter(Boolean)
    .map((name) => {
      const generic = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace)$/i.test(
        name
      );
      return generic ? name : `"${name.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    });
  const fb = FALLBACK_STACKS[fallback];
  if (!parts.length) return fb;
  return fb ? `${parts.join(', ')}, ${fb}` : parts.join(', ');
}

function extractPrimaryFamily(raw: string): string {
  const first = raw.split(',')[0] || '';
  return cleanSingleFamily(first);
}

/** Infer family name, weight and italic style from an uploaded font filename. */
function parseFontFileName(fileName: string): {
  family: string;
  format: string;
  weight: string;
  style: 'normal' | 'italic';
} {
  const extMatch = fileName.match(/\.([a-z0-9]+)$/i);
  const format = (extMatch?.[1] || 'ttf').toLowerCase();
  const base = fileName.replace(/\.[^.]+$/, '');
  const style: 'normal' | 'italic' = /(?:^|[-_\s])(italic|oblique)(?:$|[-_\s])/i.test(base) ? 'italic' : 'normal';

  let weight = '400 700';
  if (/variable|vf(?:$|[-_\s])/i.test(base)) weight = '100 900';
  else if (/extra[-_\s]?bold|ultra[-_\s]?bold/i.test(base)) weight = '800';
  else if (/semi[-_\s]?bold|demi[-_\s]?bold/i.test(base)) weight = '600';
  else if (/bold/i.test(base)) weight = '700';
  else if (/medium/i.test(base)) weight = '500';
  else if (/light/i.test(base)) weight = '300';
  else if (/regular|book|normal/i.test(base)) weight = '400';

  const stripped = base
    .replace(
      /[-_\s]*(variable|vf|regular|book|normal|medium|semi[-_\s]?bold|demi[-_\s]?bold|extra[-_\s]?bold|ultra[-_\s]?bold|bold|light|thin|black|italic|oblique|subset|latin|sc|tc|cn|\d{3})+$/gi,
      ''
    )
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const family = cleanSingleFamily(stripped || base) || 'CustomFont';
  return { family, format, weight, style };
}

let probeCanvasCtx: CanvasRenderingContext2D | null = null;
function getProbeCtx(): CanvasRenderingContext2D | null {
  if (!probeCanvasCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    probeCanvasCtx = c.getContext('2d');
  }
  return probeCanvasCtx;
}

/** Check whether a font family is loaded via FontFace API / webfont or installed locally on OS. */
function detectFontAvailability(familyRaw: string, loadedFamilies: Set<string>): boolean {
  const family = extractPrimaryFamily(familyRaw);
  if (!family) return false;
  if (/^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-sans-serif|ui-serif|ui-monospace)$/i.test(family)) {
    return true;
  }
  const lower = family.toLowerCase();
  if (loadedFamilies.has(lower)) return true;

  // Check document.fonts for any loaded CSS @font-face or FontFace
  if (typeof document !== 'undefined' && document.fonts) {
    for (const face of document.fonts) {
      const fName = cleanSingleFamily(face.family).toLowerCase();
      if (fName === lower && face.status === 'loaded') return true;
    }
  }

  // Canvas 3-baseline width probe for OS-installed fonts (works across Windows/macOS/Linux)
  const ctx2d = getProbeCtx();
  if (!ctx2d) return true;
  const sample = 'mmmmmmmmmmlliWM0123中文字体测绘';
  const safeName = `"${family.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  const baselines = ['monospace', 'sans-serif', 'serif'] as const;
  for (const base of baselines) {
    ctx2d.font = `48px ${base}`;
    const baseW = ctx2d.measureText(sample).width;
    ctx2d.font = `48px ${safeName}, ${base}`;
    const testW = ctx2d.measureText(sample).width;
    if (Math.abs(testW - baseW) > 0.25) return true;
  }
  return false;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* ── Main Module Implementation ── */

const customFontsModule: QmxModule = {
  manifest: {
    id: 'custom-fonts',
    name: '自定义字体工坊',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description:
      '独立字体定制套件：离线导入本地 .ttf/.otf/.woff2 字体文件（IndexedDB 持久化）、标题/正文/代码三轨独立配字、本机字体扫描、在线字体 CSS 接入与实时命中检测。',
    category: 'appearance',
    weightHint: '零依赖 ~11 KB'
  },

  setup(ctx) {
    const saved = ctx.storage.get<Partial<CustomFontsState>>('state', {});
    const def = defaultState();
    const st: CustomFontsState = {
      body: { ...def.body, ...(saved.body || {}) },
      heading: { ...def.heading, ...(saved.heading || {}) },
      mono: { ...def.mono, ...(saved.mono || {}) },
      headingWeight: saved.headingWeight || 'default',
      bodyWeight: saved.bodyWeight || 'default',
      noFauxBold: Boolean(saved.noFauxBold),
      tabularNums: Boolean(saved.tabularNums),
      importedFonts: Array.isArray(saved.importedFonts) ? saved.importedFonts : [],
      webLinks: Array.isArray(saved.webLinks) ? saved.webLinks : []
    };

    let disposed = false;
    let panelOpen = false;
    let activeTab: DrawerTab = 'assign';
    let localFontsCache: string[] | null = null;
    let localFontsQuery = '';
    let scanningLocal = false;

    const loadedFaces = new Map<string, FontFace>();
    const mountedLinks = new Map<string, HTMLLinkElement>();

    const uiCssDisp = ctx.injectStyle(MODULE_CSS);
    const overrideStyleEl = document.createElement('style');
    overrideStyleEl.setAttribute('data-qmx-custom-fonts-css', '1');
    document.head.appendChild(overrideStyleEl);

    const persist = () => {
      try {
        ctx.storage.set('state', st);
      } catch {
        ctx.toast('保存字体配置失败（本地存储不可用）');
      }
    };

    const getLoadedFamiliesSet = (): Set<string> => {
      const set = new Set<string>();
      for (const m of st.importedFonts) {
        if (loadedFaces.has(m.id)) set.add(m.family.toLowerCase());
      }
      return set;
    };

    const syncWebLinks = () => {
      const wanted = new Set(st.webLinks.map((l) => l.id));
      for (const [id, el] of mountedLinks.entries()) {
        if (!wanted.has(id)) {
          el.remove();
          mountedLinks.delete(id);
        }
      }
      for (const link of st.webLinks) {
        if (mountedLinks.has(link.id)) continue;
        if (!/^https:\/\//i.test(link.url)) continue;
        const el = document.createElement('link');
        el.rel = 'stylesheet';
        el.href = link.url;
        el.setAttribute('data-qmx-cfont-link', link.id);
        el.addEventListener('load', () => {
          if (!disposed && panelOpen) renderPanel();
        });
        document.head.appendChild(el);
        mountedLinks.set(link.id, el);
      }
    };

    const registerFontFace = async (meta: CustomFontMeta, buffer: ArrayBuffer): Promise<void> => {
      const old = loadedFaces.get(meta.id);
      if (old) {
        document.fonts.delete(old);
        loadedFaces.delete(meta.id);
      }
      // Clone buffer so FontFace decoding never detaches the buffer stored/passed around
      const copy = buffer.slice(0);
      const quotedFamily = `"${meta.family.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
      const face = new FontFace(quotedFamily, copy, {
        weight: meta.weight || '400 700',
        style: meta.style || 'normal',
        display: 'swap'
      });
      await face.load();
      if (disposed) return;
      document.fonts.add(face);
      loadedFaces.set(meta.id, face);
    };

    const hydrateImportedFonts = async () => {
      if (!st.importedFonts.length) return;
      let loadedCount = 0;
      for (const meta of st.importedFonts) {
        if (disposed) return;
        try {
          const buf = await idbGetFont(meta.id);
          if (buf) {
            await registerFontFace(meta, buf);
            loadedCount++;
          }
        } catch {
          // ignore individual corrupt entry
        }
      }
      if (!disposed && loadedCount > 0) {
        apply();
        if (panelOpen) renderPanel();
      }
    };

    const apply = () => {
      if (disposed) return;
      syncWebLinks();
      const root = document.documentElement;
      const rules: string[] = [];

      const bodyActive = st.body.mode === 'custom' && Boolean(extractPrimaryFamily(st.body.family));
      const bodyStack = bodyActive ? formatCssFontStack(st.body.family, st.body.fallback) : '';
      if (bodyActive && bodyStack) {
        root.setAttribute('data-qmx-cfont-body', '1');
        rules.push(`:root[data-qmx-cfont-body="1"] { --qmx-font-body: ${bodyStack} !important; }`);
      } else {
        root.removeAttribute('data-qmx-cfont-body');
      }

      const headingCustom = st.heading.mode === 'custom' && Boolean(extractPrimaryFamily(st.heading.family));
      const headingSyncBody = st.heading.mode === 'sync-body' && bodyActive && Boolean(bodyStack);
      if (headingCustom) {
        const hStack = formatCssFontStack(st.heading.family, st.heading.fallback);
        root.setAttribute('data-qmx-cfont-heading', '1');
        rules.push(`:root[data-qmx-cfont-heading="1"] { --qmx-font-heading: ${hStack} !important; }`);
      } else if (headingSyncBody) {
        root.setAttribute('data-qmx-cfont-heading', '1');
        rules.push(`:root[data-qmx-cfont-heading="1"] { --qmx-font-heading: ${bodyStack} !important; }`);
      } else {
        root.removeAttribute('data-qmx-cfont-heading');
      }

      const monoActive = st.mono.mode === 'custom' && Boolean(extractPrimaryFamily(st.mono.family));
      if (monoActive) {
        const mStack = formatCssFontStack(st.mono.family, st.mono.fallback);
        root.setAttribute('data-qmx-cfont-mono', '1');
        rules.push(`:root[data-qmx-cfont-mono="1"] { --qmx-font-mono: ${mStack} !important; }`);
      } else {
        root.removeAttribute('data-qmx-cfont-mono');
      }

      if (st.headingWeight !== 'default') {
        rules.push(
          `.cm-qmx-heading, .qmx-reader-prose h1, .qmx-reader-prose h2, .qmx-reader-prose h3, .qmx-reader-prose h4, .qmx-reader-prose h5, .qmx-reader-prose h6, .qmx-cf-spec-h { font-weight: ${st.headingWeight} !important; }`
        );
      }
      if (st.bodyWeight !== 'default') {
        rules.push(
          `.qmx-editor-host .cm-content, .qmx-reader-prose, .qmx-cf-spec-b { font-weight: ${st.bodyWeight}; }`
        );
      }
      if (st.noFauxBold) {
        rules.push(
          `.qmx-editor-host, .qmx-reader-prose, .qmx-cf-specimen { font-synthesis-weight: none; }`
        );
      }
      if (st.tabularNums) {
        rules.push(
          `.qmx-editor-host, .qmx-reader-prose, .qmx-statusbar, .qmx-cf-specimen { font-variant-numeric: tabular-nums; }`
        );
      }

      overrideStyleEl.textContent = rules.join('\n');
      persist();
    };

    const assignFontToSlot = (slot: 'body' | 'heading' | 'mono', family: string) => {
      st[slot].mode = 'custom';
      st[slot].family = family;
      apply();
      if (panelOpen) renderPanel();
      const slotName = slot === 'body' ? '正文' : slot === 'heading' ? '标题' : '代码等宽';
      ctx.toast(`已将「${family}」设为${slotName}字体`);
    };

    const importFiles = async (files: FileList | File[]) => {
      const list = Array.from(files);
      if (!list.length) return;
      let added = 0;
      let lastMeta: CustomFontMeta | null = null;

      for (const file of list) {
        const parsed = parseFontFileName(file.name);
        if (!ALLOWED_EXTS.has(parsed.format)) {
          ctx.toast(`跳过不支持的格式：${file.name}（仅支持 .ttf / .otf / .woff2 / .woff）`);
          continue;
        }
        if (file.size > MAX_FONT_FILE_BYTES) {
          ctx.toast(`字体文件过大（超过 45 MB）：${file.name}`);
          continue;
        }
        try {
          const buffer = await file.arrayBuffer();
          const meta: CustomFontMeta = {
            id: makeId('font'),
            family: parsed.family,
            fileName: file.name,
            format: parsed.format,
            weight: parsed.weight,
            style: parsed.style,
            sizeBytes: file.size,
            addedAt: new Date().toISOString()
          };
          // Validate & load into browser FontFace engine BEFORE writing to IDB
          await registerFontFace(meta, buffer);
          await idbPutFont(meta.id, buffer);
          st.importedFonts = [meta, ...st.importedFonts];
          lastMeta = meta;
          added++;
        } catch (err) {
          ctx.toast(`导入 ${file.name} 失败：${(err as Error).message || '字体文件损坏或格式不兼容'}`);
        }
      }

      if (added > 0) {
        apply();
        if (panelOpen) renderPanel();
        ctx.toast(
          added === 1 && lastMeta
            ? `已离线导入字体「${lastMeta.family}」（${formatBytes(lastMeta.sizeBytes)}）`
            : `已离线导入 ${added} 个字体文件`
        );
      }
    };

    const removeImportedFont = async (id: string) => {
      const target = st.importedFonts.find((f) => f.id === id);
      const face = loadedFaces.get(id);
      if (face) {
        document.fonts.delete(face);
        loadedFaces.delete(id);
      }
      st.importedFonts = st.importedFonts.filter((f) => f.id !== id);
      try {
        await idbDeleteFont(id);
      } catch {
        // ignore IDB cleanup error
      }
      apply();
      if (panelOpen) renderPanel();
      if (target) ctx.toast(`已移除字体「${target.family}」`);
    };

    const updateImportedFontMeta = async (id: string, patch: Partial<Pick<CustomFontMeta, 'family' | 'weight'>>) => {
      const target = st.importedFonts.find((f) => f.id === id);
      if (!target) return;
      const oldFamily = target.family;
      if (patch.family !== undefined) {
        const cleaned = cleanSingleFamily(patch.family);
        if (!cleaned) return;
        target.family = cleaned;
      }
      if (patch.weight !== undefined) {
        target.weight = patch.weight;
      }
      try {
        const buf = await idbGetFont(id);
        if (buf) await registerFontFace(target, buf);
      } catch {
        // ignore
      }
      // Keep slot references synced when user renames a font family
      if (patch.family && oldFamily !== target.family) {
        for (const slot of ['body', 'heading', 'mono'] as const) {
          if (cleanSingleFamily(st[slot].family) === oldFamily) {
            st[slot].family = target.family;
          }
        }
      }
      apply();
      if (panelOpen) renderPanel();
    };

    const scanLocalFonts = async () => {
      const win = window as WindowWithLocalFonts;
      if (typeof win.queryLocalFonts !== 'function') {
        ctx.toast('当前浏览器不支持自动枚举本机字体（Chrome / Edge / 桌面端可用），可直接手动输入字体名或导入字体文件');
        return;
      }
      scanningLocal = true;
      if (panelOpen) renderPanel();
      try {
        const list = await win.queryLocalFonts();
        const unique = Array.from(new Set(list.map((x) => x.family).filter(Boolean))).sort((a, b) =>
          a.localeCompare(b, 'zh-CN')
        );
        localFontsCache = unique;
        ctx.toast(`已扫描到本机 ${unique.length} 个字体族`);
      } catch {
        ctx.toast('未授予本机字体读取权限，你仍可直接手动输入字体名或导入字体文件');
      } finally {
        scanningLocal = false;
        if (panelOpen) renderPanel();
      }
    };

    const resetAll = () => {
      const keepImported = st.importedFonts;
      const keepLinks = st.webLinks;
      const fresh = defaultState();
      st.body = fresh.body;
      st.heading = fresh.heading;
      st.mono = fresh.mono;
      st.headingWeight = fresh.headingWeight;
      st.bodyWeight = fresh.bodyWeight;
      st.noFauxBold = fresh.noFauxBold;
      st.tabularNums = fresh.tabularNums;
      st.importedFonts = keepImported;
      st.webLinks = keepLinks;
      apply();
      if (panelOpen) renderPanel();
      ctx.toast('已将三轨配字与微调恢复为跟随主题默认（已导入字体库保留）');
    };

    // Initial synchronous apply + async IDB hydration
    apply();
    void hydrateImportedFonts();

    /* ── Slide-out Drawer Overlay ── */
    const overlay = document.createElement('div');
    overlay.innerHTML = `
      <div class="qmx-drawer-backdrop" data-cf-bg></div>
      <aside class="qmx-drawer qmx-drawer-wide" data-cf-panel aria-label="自定义字体工坊">
        <div class="qmx-drawer-head">
          <div>
            <h2>自定义字体工坊</h2>
            <div class="qmx-drawer-sub">三轨独立配字 · 离线导入 .ttf/.otf/.woff2 · 本机扫描</div>
          </div>
          <button type="button" class="qmx-icon-btn qmx-drawer-close" data-cf-close aria-label="关闭" title="关闭 (Esc)">${ICON_CLOSE}</button>
        </div>
        <div class="qmx-drawer-tabs" role="tablist">
          <button type="button" class="qmx-drawer-tab is-active" data-cf-tab="assign">三轨配字</button>
          <button type="button" class="qmx-drawer-tab" data-cf-tab="library">本地字体库</button>
          <button type="button" class="qmx-drawer-tab" data-cf-tab="system">本机与在线</button>
        </div>
        <div class="qmx-drawer-body" data-cf-body></div>
      </aside>
    `;
    ctx.registerSlot('overlay', overlay, 22);

    const bgEl = overlay.querySelector('[data-cf-bg]') as HTMLElement;
    const panelEl = overlay.querySelector('[data-cf-panel]') as HTMLElement;
    const bodyEl = overlay.querySelector('[data-cf-body]') as HTMLElement;

    const setOpen = (open: boolean) => {
      panelOpen = open;
      bgEl.classList.toggle('is-open', open);
      panelEl.classList.toggle('is-open', open);
      if (open) renderPanel();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelOpen) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    bgEl.addEventListener('click', () => setOpen(false));
    overlay.querySelector('[data-cf-close]')?.addEventListener('click', () => setOpen(false));
    overlay.querySelectorAll<HTMLButtonElement>('[data-cf-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = (btn.dataset.cfTab as DrawerTab) || 'assign';
        renderPanel();
      });
    });

    const renderSlotCard = (
      slot: 'body' | 'heading' | 'mono',
      title: string,
      placeholder: string,
      loadedSet: Set<string>,
      uniqueImported: string[]
    ): string => {
      const cfg = st[slot];
      const isCustom = cfg.mode === 'custom';
      const activeText =
        cfg.mode === 'inherit'
          ? '跟随主题'
          : cfg.mode === 'sync-body'
            ? '跟随正文'
            : extractPrimaryFamily(cfg.family) || '未指定';
      const hasFamily = Boolean(extractPrimaryFamily(cfg.family));
      const hit = isCustom && hasFamily ? detectFontAvailability(cfg.family, loadedSet) : false;

      const importedPills = uniqueImported
        .map((fam) => {
          const active = isCustom && extractPrimaryFamily(cfg.family).toLowerCase() === fam.toLowerCase();
          return `<button type="button" class="qmx-font-pill qmx-cf-pill-imported${active ? ' is-active' : ''}" data-pick-slot="${slot}" data-pick-fam="${escapeHtml(fam)}" style="font-family:&quot;${escapeHtml(fam)}&quot;, sans-serif;">★ ${escapeHtml(fam)}</button>`;
        })
        .join('');

      const presetPills = CURATED_LOCAL_PRESETS[slot]
        .map((p) => {
          const active = isCustom && extractPrimaryFamily(cfg.family).toLowerCase() === p.family.toLowerCase();
          return `<button type="button" class="qmx-font-pill${active ? ' is-active' : ''}" data-pick-slot="${slot}" data-pick-fam="${escapeHtml(p.family)}">${escapeHtml(p.label)}</button>`;
        })
        .join('');

      return `
        <div class="qmx-cf-card">
          <div class="qmx-cf-card-head">
            <div class="qmx-cf-card-title">
              <span>${escapeHtml(title)}</span>
              <span class="qmx-cf-tag${cfg.mode !== 'inherit' ? ' is-on' : ''}">${escapeHtml(activeText)}</span>
            </div>
            ${
              isCustom && hasFamily
                ? `<span class="qmx-cf-status ${hit ? 'is-hit' : 'is-miss'}" data-hit-badge="${slot}">${hit ? '✓ 已命中' : '未检测到'}</span>`
                : ''
            }
          </div>

          <select class="qmx-select" data-slot-mode="${slot}">
            <option value="inherit" ${cfg.mode === 'inherit' ? 'selected' : ''}>跟随主题 / 默认</option>
            ${slot === 'heading' ? `<option value="sync-body" ${cfg.mode === 'sync-body' ? 'selected' : ''}>同步正文字体</option>` : ''}
            <option value="custom" ${cfg.mode === 'custom' ? 'selected' : ''}>自定义指定字体…</option>
          </select>

          ${
            isCustom
              ? `
            <input
              class="qmx-input"
              list="qmx-cf-datalist"
              data-slot-input="${slot}"
              placeholder="${escapeHtml(placeholder)}"
              value="${escapeHtml(cfg.family)}"
            />
            <div class="qmx-font-pills">
              ${importedPills}${presetPills}
            </div>
            <div class="qmx-field-row">
              <span style="font-size:11.5px;color:var(--qmx-ink-faint);">缺字回退</span>
              <select class="qmx-select" style="width:auto;padding:4px 8px;font-size:11.5px;" data-slot-fb="${slot}">
                ${(['sans', 'serif', 'mono', 'none'] as FallbackKind[])
                  .map((fb) => `<option value="${fb}" ${cfg.fallback === fb ? 'selected' : ''}>${escapeHtml(FALLBACK_LABELS[fb])}</option>`)
                  .join('')}
              </select>
            </div>
          `
              : ''
          }
        </div>
      `;
    };

    const renderPanel = () => {
      if (disposed) return;
      overlay.querySelectorAll<HTMLButtonElement>('[data-cf-tab]').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.cfTab === activeTab);
      });

      const prevScroll = bodyEl.scrollTop;
      const loadedSet = getLoadedFamiliesSet();
      const uniqueImported = Array.from(new Set(st.importedFonts.map((f) => f.family)));
      const allSuggestions = Array.from(
        new Set([
          ...uniqueImported,
          ...(localFontsCache || []),
          ...CURATED_LOCAL_PRESETS.body.map((x) => x.family),
          ...CURATED_LOCAL_PRESETS.heading.map((x) => x.family),
          ...CURATED_LOCAL_PRESETS.mono.map((x) => x.family)
        ])
      );

      const datalistHtml = `<datalist id="qmx-cf-datalist">${allSuggestions
        .map((n) => `<option value="${escapeHtml(n)}"></option>`)
        .join('')}</datalist>`;

      const specimenHtml = `
        <div class="qmx-cf-specimen">
          <div class="qmx-cf-specimen-kicker">
            <span>LIVE SPECIMEN · 实时活字样张</span>
            <button type="button" class="qmx-link-btn" style="font-size:11px;padding:0;" data-cf-reset>恢复默认</button>
          </div>
          <div class="qmx-cf-spec-h">素纸轻写 · Heading 01</div>
          <div class="qmx-cf-spec-b">轻快写作，中英混排 Typography 与数字 2026-12-21。</div>
          <div class="qmx-cf-spec-m">const font = new FontFace("QX", buf); // 0123456789</div>
        </div>
      `;

      if (activeTab === 'assign') {
        bodyEl.innerHTML = `
          ${datalistHtml}
          ${specimenHtml}
          ${renderSlotCard('heading', '标题字体 (H1–H6)', '如 Noto Serif SC / LXGW WenKai', loadedSet, uniqueImported)}
          ${renderSlotCard('body', '正文字体 (编辑与阅读)', '如 LXGW WenKai / MiSans / 思源黑体', loadedSet, uniqueImported)}
          ${renderSlotCard('mono', '代码与源码等宽字体', '如 Fira Code / Sarasa Mono SC / Maple Mono', loadedSet, uniqueImported)}

          <div class="qmx-cf-card">
            <div class="qmx-cf-card-head">
              <div class="qmx-cf-card-title"><span>排版细节微调</span></div>
            </div>
            <div class="qmx-cf-grid-2">
              <div class="qmx-field">
                <label style="font-size:11.5px;color:var(--qmx-ink-muted);">标题字重</label>
                <select class="qmx-select" data-hw>
                  <option value="default" ${st.headingWeight === 'default' ? 'selected' : ''}>默认 (700)</option>
                  <option value="500" ${st.headingWeight === '500' ? 'selected' : ''}>中等 Medium (500)</option>
                  <option value="600" ${st.headingWeight === '600' ? 'selected' : ''}>半粗 SemiBold (600)</option>
                  <option value="700" ${st.headingWeight === '700' ? 'selected' : ''}>粗体 Bold (700)</option>
                </select>
              </div>
              <div class="qmx-field">
                <label style="font-size:11.5px;color:var(--qmx-ink-muted);">正文字重</label>
                <select class="qmx-select" data-bw>
                  <option value="default" ${st.bodyWeight === 'default' ? 'selected' : ''}>默认 (400)</option>
                  <option value="400" ${st.bodyWeight === '400' ? 'selected' : ''}>常规 Regular (400)</option>
                  <option value="500" ${st.bodyWeight === '500' ? 'selected' : ''}>微粗 Medium (500)</option>
                </select>
              </div>
            </div>
            <label class="qmx-field-row" style="cursor:pointer;">
              <span style="font-size:12px;">禁用浏览器合成伪加粗（防止单字重宋体/楷体发虚）</span>
              <input type="checkbox" data-no-faux ${st.noFauxBold ? 'checked' : ''} />
            </label>
            <label class="qmx-field-row" style="cursor:pointer;">
              <span style="font-size:12px;">全局等宽数字对齐（tabular-nums）</span>
              <input type="checkbox" data-tabular ${st.tabularNums ? 'checked' : ''} />
            </label>
          </div>
        `;

        // Bind slot controls
        bodyEl.querySelectorAll<HTMLSelectElement>('[data-slot-mode]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const slot = sel.dataset.slotMode as 'body' | 'heading' | 'mono';
            st[slot].mode = sel.value as FontSlotConfig['mode'];
            apply();
            renderPanel();
          });
        });

        bodyEl.querySelectorAll<HTMLInputElement>('[data-slot-input]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const slot = inp.dataset.slotInput as 'body' | 'heading' | 'mono';
            st[slot].family = inp.value;
            apply();
            const badge = bodyEl.querySelector(`[data-hit-badge="${slot}"]`) as HTMLElement | null;
            if (badge) {
              const hit = detectFontAvailability(inp.value, getLoadedFamiliesSet());
              badge.className = `qmx-cf-status ${hit ? 'is-hit' : 'is-miss'}`;
              badge.textContent = hit ? '✓ 已命中' : '未检测到';
            }
          });
        });

        bodyEl.querySelectorAll<HTMLSelectElement>('[data-slot-fb]').forEach((sel) => {
          sel.addEventListener('change', () => {
            const slot = sel.dataset.slotFb as 'body' | 'heading' | 'mono';
            st[slot].fallback = sel.value as FallbackKind;
            apply();
          });
        });

        bodyEl.querySelectorAll<HTMLButtonElement>('[data-pick-slot]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const slot = btn.dataset.pickSlot as 'body' | 'heading' | 'mono';
            const fam = btn.dataset.pickFam || '';
            if (fam) assignFontToSlot(slot, fam);
          });
        });

        bodyEl.querySelector<HTMLSelectElement>('[data-hw]')?.addEventListener('change', (e) => {
          st.headingWeight = (e.target as HTMLSelectElement).value as CustomFontsState['headingWeight'];
          apply();
        });
        bodyEl.querySelector<HTMLSelectElement>('[data-bw]')?.addEventListener('change', (e) => {
          st.bodyWeight = (e.target as HTMLSelectElement).value as CustomFontsState['bodyWeight'];
          apply();
        });
        bodyEl.querySelector<HTMLInputElement>('[data-no-faux]')?.addEventListener('change', (e) => {
          st.noFauxBold = (e.target as HTMLInputElement).checked;
          apply();
        });
        bodyEl.querySelector<HTMLInputElement>('[data-tabular]')?.addEventListener('change', (e) => {
          st.tabularNums = (e.target as HTMLInputElement).checked;
          apply();
        });
      } else if (activeTab === 'library') {
        const totalBytes = st.importedFonts.reduce((acc, f) => acc + f.sizeBytes, 0);
        bodyEl.innerHTML = `
          <div class="qmx-cf-dropzone" data-cf-drop tabindex="0" role="button" aria-label="导入本地字体文件">
            <strong>点击或拖入本地字体文件（可多选）</strong>
            <small>支持 <code>.woff2</code> / <code>.ttf</code> / <code>.otf</code> / <code>.woff</code>，离线持久化于本机 IndexedDB，支持完整中文字体包</small>
            <input type="file" data-cf-file accept=".ttf,.otf,.woff2,.woff,font/ttf,font/otf,font/woff,font/woff2" multiple hidden />
          </div>

          <div class="qmx-field-row">
            <label style="font-size:12.5px;font-weight:600;">已导入字体库（${st.importedFonts.length}）</label>
            <span class="qmx-val-badge">${totalBytes > 0 ? formatBytes(totalBytes) : '空'}</span>
          </div>

          ${
            st.importedFonts.length
              ? `<div class="qmx-cf-lib-list">
                  ${st.importedFonts
                    .map(
                      (f) => `
                    <div class="qmx-cf-lib-item" data-lib-id="${escapeHtml(f.id)}">
                      <div class="qmx-cf-lib-top">
                        <input class="qmx-input" style="padding:4px 8px;font-size:12.5px;font-weight:600;flex:1;" data-lib-rename="${escapeHtml(f.id)}" value="${escapeHtml(f.family)}" title="字体族名（同名多字重自动合并）" />
                        <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-lib-del="${escapeHtml(f.id)}">删除</button>
                      </div>
                      <div class="qmx-cf-lib-sample" style="font-family:&quot;${escapeHtml(f.family)}&quot;, sans-serif;font-weight:${escapeHtml(f.weight.split(' ')[0] || '400')};font-style:${escapeHtml(f.style)};">
                        素纸轻写 Qmarkdownx · 0123456789
                      </div>
                      <div class="qmx-cf-lib-meta">
                        <span>${escapeHtml(f.fileName)} · ${f.format.toUpperCase()} · ${formatBytes(f.sizeBytes)}</span>
                        <select class="qmx-select" style="width:auto;padding:2px 6px;font-size:11px;" data-lib-weight="${escapeHtml(f.id)}">
                          ${WEIGHT_OPTIONS.map((w) => `<option value="${w.value}" ${f.weight === w.value ? 'selected' : ''}>${escapeHtml(w.label)}</option>`).join('')}
                        </select>
                      </div>
                      <div class="qmx-row-gap">
                        <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" style="flex:1;" data-lib-use-body="${escapeHtml(f.family)}">设为正文</button>
                        <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" style="flex:1;" data-lib-use-heading="${escapeHtml(f.family)}">设为标题</button>
                        <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" style="flex:1;" data-lib-use-mono="${escapeHtml(f.family)}">设为代码</button>
                      </div>
                    </div>
                  `
                    )
                    .join('')}
                </div>`
              : `<div class="qmx-empty-hint">尚未导入字体文件。<br/>可将霞鹜文楷、思源宋体、Sarasa Mono 等 <code>.ttf/.otf/.woff2</code> 直接拖到上方区域，断网也能正常渲染。</div>`
          }
        `;

        const drop = bodyEl.querySelector('[data-cf-drop]') as HTMLElement;
        const fileInp = bodyEl.querySelector('[data-cf-file]') as HTMLInputElement;
        drop.addEventListener('click', () => fileInp.click());
        drop.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInp.click();
          }
        });
        drop.addEventListener('dragover', (e) => {
          e.preventDefault();
          drop.classList.add('is-drag');
        });
        drop.addEventListener('dragleave', () => drop.classList.remove('is-drag'));
        drop.addEventListener('drop', (e) => {
          e.preventDefault();
          drop.classList.remove('is-drag');
          if (e.dataTransfer?.files?.length) void importFiles(e.dataTransfer.files);
        });
        fileInp.addEventListener('change', () => {
          if (fileInp.files?.length) void importFiles(fileInp.files);
          fileInp.value = '';
        });

        bodyEl.querySelectorAll<HTMLButtonElement>('[data-lib-del]').forEach((btn) => {
          btn.addEventListener('click', () => void removeImportedFont(btn.dataset.libDel!));
        });
        bodyEl.querySelectorAll<HTMLInputElement>('[data-lib-rename]').forEach((inp) => {
          inp.addEventListener('change', () => {
            void updateImportedFontMeta(inp.dataset.libRename!, { family: inp.value });
          });
        });
        bodyEl.querySelectorAll<HTMLSelectElement>('[data-lib-weight]').forEach((sel) => {
          sel.addEventListener('change', () => {
            void updateImportedFontMeta(sel.dataset.libWeight!, { weight: sel.value });
          });
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-lib-use-body]').forEach((btn) => {
          btn.addEventListener('click', () => assignFontToSlot('body', btn.dataset.libUseBody!));
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-lib-use-heading]').forEach((btn) => {
          btn.addEventListener('click', () => assignFontToSlot('heading', btn.dataset.libUseHeading!));
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-lib-use-mono]').forEach((btn) => {
          btn.addEventListener('click', () => assignFontToSlot('mono', btn.dataset.libUseMono!));
        });
      } else {
        // Tab 3: System font scanner + Web Font CSS URLs
        const filteredLocal = (localFontsCache || []).filter((n) =>
          !localFontsQuery.trim() ? true : n.toLowerCase().includes(localFontsQuery.trim().toLowerCase())
        );

        bodyEl.innerHTML = `
          <div class="qmx-cf-card">
            <div class="qmx-cf-card-head">
              <div class="qmx-cf-card-title"><span>本机已安装字体扫描</span></div>
              <button type="button" class="qmx-btn qmx-btn-primary qmx-btn-sm" data-cf-scan ${scanningLocal ? 'disabled' : ''}>
                ${scanningLocal ? '扫描中…' : localFontsCache ? `重新扫描 (${localFontsCache.length})` : '一键扫描本机字体'}
              </button>
            </div>
            <p class="qmx-cf-note">调用浏览器 / 桌面端 Local Font Access API 读取系统已安装字体列表，点选即可直接指定给正文、标题或代码。</p>
            ${
              localFontsCache
                ? `
              <input class="qmx-input" data-cf-sys-q placeholder="筛选本机字体（如 Song / WenKai / Mono / 楷）" value="${escapeHtml(localFontsQuery)}" />
              <div class="qmx-cf-sys-list">
                ${filteredLocal
                  .slice(0, 80)
                  .map(
                    (fam) => `
                  <div class="qmx-cf-sys-row">
                    <span class="qmx-cf-sys-name" style="font-family:&quot;${escapeHtml(fam)}&quot;, sans-serif;" title="${escapeHtml(fam)}">${escapeHtml(fam)}</span>
                    <div class="qmx-row-gap">
                      <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-sys-body="${escapeHtml(fam)}">正文</button>
                      <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-sys-heading="${escapeHtml(fam)}">标题</button>
                      <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-sys-mono="${escapeHtml(fam)}">代码</button>
                    </div>
                  </div>
                `
                  )
                  .join('')}
                ${filteredLocal.length > 80 ? `<p class="qmx-cf-note" style="text-align:center;">已显示前 80 项，请输入关键词缩小范围（共 ${filteredLocal.length} 项）</p>` : ''}
                ${!filteredLocal.length ? `<div class="qmx-empty-hint" style="padding:12px;">没有匹配的本机字体</div>` : ''}
              </div>
            `
                : ''
            }
          </div>

          <div class="qmx-cf-card">
            <div class="qmx-cf-card-head">
              <div class="qmx-cf-card-title"><span>在线 Web 字体样式表 (CSS URL)</span></div>
            </div>
            <p class="qmx-cf-note">支持 Google Fonts、中文网字镜像或自托管 <code>fonts.css</code>（需 <code>https://</code>）。挂载后即可在「三轨配字」中直接填写对应字体族名。</p>
            <div class="qmx-row-gap">
              <input type="url" class="qmx-input" style="flex:1;" data-cf-weburl placeholder="https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600&display=swap" />
              <button type="button" class="qmx-btn qmx-btn-outline" data-cf-addweb>添加</button>
            </div>
            ${
              st.webLinks.length
                ? `<div class="qmx-cf-lib-list" style="margin-top:4px;">
                    ${st.webLinks
                      .map(
                        (l) => `
                      <div class="qmx-cf-sys-row">
                        <span class="qmx-cf-sys-name" style="font-family:var(--qmx-font-mono);font-size:11.5px;" title="${escapeHtml(l.url)}">${escapeHtml(l.label || l.url)}</span>
                        <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-cf-delweb="${escapeHtml(l.id)}">移除</button>
                      </div>
                    `
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        `;

        bodyEl.querySelector('[data-cf-scan]')?.addEventListener('click', () => void scanLocalFonts());
        bodyEl.querySelector<HTMLInputElement>('[data-cf-sys-q]')?.addEventListener('input', (e) => {
          localFontsQuery = (e.target as HTMLInputElement).value;
          const pos = (e.target as HTMLInputElement).selectionStart || localFontsQuery.length;
          renderPanel();
          const next = bodyEl.querySelector<HTMLInputElement>('[data-cf-sys-q]');
          if (next) {
            next.focus();
            next.setSelectionRange(pos, pos);
          }
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-sys-body]').forEach((b) => {
          b.addEventListener('click', () => assignFontToSlot('body', b.dataset.sysBody!));
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-sys-heading]').forEach((b) => {
          b.addEventListener('click', () => assignFontToSlot('heading', b.dataset.sysHeading!));
        });
        bodyEl.querySelectorAll<HTMLButtonElement>('[data-sys-mono]').forEach((b) => {
          b.addEventListener('click', () => assignFontToSlot('mono', b.dataset.sysMono!));
        });

        bodyEl.querySelector('[data-cf-addweb]')?.addEventListener('click', () => {
          const inp = bodyEl.querySelector('[data-cf-weburl]') as HTMLInputElement;
          const url = inp.value.trim();
          if (!/^https:\/\//i.test(url)) {
            ctx.toast('请输入以 https:// 开头的字体 CSS 样式表链接');
            return;
          }
          if (st.webLinks.some((x) => x.url === url)) {
            ctx.toast('该样式表链接已添加');
            return;
          }
          let label = url;
          try {
            const u = new URL(url);
            const famParam = u.searchParams.get('family');
            label = famParam ? `${u.hostname} · ${famParam.split(':')[0]}` : `${u.hostname}${u.pathname}`;
          } catch {
            // keep raw url
          }
          st.webLinks = [...st.webLinks, { id: makeId('wlink'), url, label }];
          apply();
          renderPanel();
          ctx.toast('已挂载在线字体样式表');
        });

        bodyEl.querySelectorAll<HTMLButtonElement>('[data-cf-delweb]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.cfDelweb!;
            st.webLinks = st.webLinks.filter((x) => x.id !== id);
            apply();
            renderPanel();
            ctx.toast('已移除在线字体样式表');
          });
        });
      }

      bodyEl.querySelector('[data-cf-reset]')?.addEventListener('click', resetAll);
      bodyEl.scrollTop = prevScroll;
    };

    /* ── Topbar Entry & Command Palette Registration ── */
    const topBtn = document.createElement('button');
    topBtn.type = 'button';
    topBtn.className = 'qmx-icon-btn';
    topBtn.title = '自定义字体工坊';
    topBtn.setAttribute('aria-label', '自定义字体工坊');
    topBtn.innerHTML = ICON_TYPE;
    topBtn.addEventListener('click', () => setOpen(true));
    ctx.registerSlot('topRight', topBtn, 12);

    ctx.registerCommand({
      id: 'mod-custom-fonts:open',
      title: '打开自定义字体工坊（导入字体 / 三轨配字）',
      subtitle: '离线导入 .ttf/.otf/.woff2、标题/正文/代码独立字体与本机字体扫描',
      run: () => setOpen(true)
    });
    ctx.registerCommand({
      id: 'mod-custom-fonts:reset',
      title: '自定义字体工坊：恢复跟随主题默认',
      run: resetAll
    });

    /* ── Clean Hot-Unload (Zero Residual Side Effects) ── */
    return () => {
      disposed = true;
      window.removeEventListener('keydown', onKeyDown);
      uiCssDisp.dispose();
      overrideStyleEl.remove();
      for (const face of loadedFaces.values()) {
        document.fonts.delete(face);
      }
      loadedFaces.clear();
      for (const linkEl of mountedLinks.values()) {
        linkEl.remove();
      }
      mountedLinks.clear();
      const root = document.documentElement;
      root.removeAttribute('data-qmx-cfont-body');
      root.removeAttribute('data-qmx-cfont-heading');
      root.removeAttribute('data-qmx-cfont-mono');
    };
  }
};

export default customFontsModule;
