/* ==========================================================================
 * Qmarkdownx — Theme Pack v2 Engine (Zero-Intrusion, Lazy-Loaded, Offline IDB)
 *
 * 1. 支持内置目录主题包（public/themes/<id>/），按需懒加载（未选中 0 KB 流量）
 * 2. 支持用户离线导入本地文件夹 / .zip 主题包，持久化到 IndexedDB
 * 3. 支持为任意主题包单独附加/替换本地素材（壁纸 / 角落贴纸 / 32×32 光标）
 * 4. 可选素材缺失时严格优雅降级：0 报错、0 404 请求、0 破图、0 空 src=""
 * 5. 内置零依赖纯前端 ZIP 解压（STORE + 原生 DecompressionStream DEFLATE）
 * ========================================================================== */

import { compilePackDeclarativeCss } from './themePackCompiler';

export type ThemeVariantKey = 'dark' | 'light';
export type PackAssetSlot = 'wallpaper' | 'sticker' | 'cursor' | 'caretIdle' | 'caretRun';
export type ThemeOrnamentPreset = 'none' | 'gothic-victorian' | 'minimal-frame' | 'cyber-hud' | 'washi-ink';
export type ClickSplashStyle = 'wine' | 'sparkle' | 'petal' | 'ink';

export interface ThemePackBgSpec {
  /** Optional relative asset path inside the pack (e.g. "./wallpaper.webp") */
  wallpaper?: string | null;
  /** Pure-CSS background-image fallback when no wallpaper image is present */
  fallbackImage?: string;
  /** Mask opacity (0 - 1). */
  wash?: number;
  /** Background blur in px */
  blur?: number;
  fit?: 'cover' | 'contain' | 'tile';
  /** CSS background-position, e.g. "right center" for right-biased illustration */
  position?: string;
  /** Disable default 1.03 scale edge-bleed when wallpaper edges are already composed cleanly */
  noCrop?: boolean;
  paperCard?: boolean;
  /** Optional translucent paper card base color (e.g. "#1B1316" or "rgba(27, 19, 22, 0.84)") */
  paperBg?: string;
  /** Optional default writing paper card opacity (0 - 1) */
  paperOpacity?: number;
  /** Optional frosted-glass backdrop blur in px for paper card (0 - 20) */
  paperBlur?: number;
}

export interface ThemePackClickSplashSpec {
  enabled?: boolean;
  style?: ClickSplashStyle;
  colors?: string[];
}

export interface ThemePackTopBarSpec {
  enabled?: boolean;
  colors?: string[];
  height?: number;
  opacity?: number;
  sweepOnSave?: boolean;
}

export interface ThemePackEffectsSpec {
  topBar?: ThemePackTopBarSpec | null;
}

export interface ThemePackMarkdownSpec {
  heading?: string;
  headingBorder?: string;
  codeText?: string;
  codeBorder?: string;
  link?: string;
  linkUnderline?: string;
  quote?: string;
  quoteBg?: string;
  checked?: string;
  checkedInk?: string;
  ghost?: string;
}

export interface ThemePackOrnamentsSpec {
  preset: ThemeOrnamentPreset;
  primary?: string;
  secondary?: string;
  jewels?: string[];
  patternOpacity?: number;
  grainOpacity?: number;
  sidebarPattern?: boolean;
  sidebarDivider?: boolean;
  paperCorners?: boolean;
  paperGrain?: boolean;
  barHairline?: boolean;
  modePill?: boolean;
  statusSeparators?: boolean;
  proseEchoes?: boolean;
}

export interface ThemePackUiLabels {
  effectsToggle?: string;
  ornamentsToggle?: string;
  clickSplashToggle?: string;
  stickerToggle?: string;
  caretToggle?: string;
  cursorToggle?: string;
}

export interface ThemePackAssetsSpec {
  wallpaper?: string | null;
  sticker?: string | null;
  stickerAlt?: string;
  stickerPlacement?: 'sidebar' | 'empty' | 'both';
  cursor?: string | null;
  cursorHotspot?: [number, number];
  /** Optional pixel/chibi companion standing behind the typing caret (runs when typing!) */
  caretIdle?: string | null;
  caretRun?: string | null;
  caretRunFrames?: number;
  caretSize?: number;
  /** Optional mouse-click splash particle effect (e.g. Scarlet Mansion red-wine droplets) */
  clickSplash?: ThemePackClickSplashSpec | null;
}

export interface ThemePackVariant {
  label: string;
  subtitle?: string;
  isDark: boolean;
  fontBody?: string;
  fontHeading?: string;
  /** Maps to --qmx-* tokens (camelCase keys like bg, bgSurface, ink) or raw "--*" custom CSS vars */
  tokens: Record<string, string>;
  /** Declarative Markdown semantic highlight colors (CM6 Live + Reader prose) */
  markdown?: ThemePackMarkdownSpec;
  /** Declarative surface ornaments & textures preset + palette */
  ornaments?: ThemePackOrnamentsSpec;
  /** Optional variant-level top accent bar / sweep override */
  effects?: ThemePackEffectsSpec;
  bg?: ThemePackBgSpec;
  assets?: ThemePackAssetsSpec;
}

export interface ThemePackManifestV2 {
  schemaVersion: 2;
  id: string;
  name: string;
  author?: string;
  version?: string;
  description: string;
  tags?: string[];
  defaultVariant: ThemeVariantKey;
  previewSwatches?: string[];
  css?: string | null;
  /** Pack-level default decorative effects (can be overridden per variant) */
  effects?: ThemePackEffectsSpec;
  /** Pack-level default surface ornaments (can be overridden per variant) */
  ornaments?: ThemePackOrnamentsSpec;
  /** Optional custom UI toggle labels in the Theme Customizer drawer */
  uiLabels?: ThemePackUiLabels;
  assets?: ThemePackAssetsSpec;
  variants: Partial<Record<ThemeVariantKey, ThemePackVariant>>;
}

export interface BuiltinPackCatalogEntry {
  id: string;
  name: string;
  author?: string;
  version?: string;
  description: string;
  tags?: string[];
  defaultVariant: ThemeVariantKey;
  previewSwatches: string[];
  variantLabels: Partial<Record<ThemeVariantKey, string>>;
}

export interface StoredThemePackRecord {
  id: string;
  manifest: ThemePackManifestV2;
  cssText: string;
  /** Normalized relative path (e.g. "wallpaper.webp") -> Blob */
  assets: Record<string, Blob>;
  updatedAt: string;
}

export interface AssetOverrideRecord {
  key: string; // `${packId}:${slotKey}` e.g. `flandre:wallpaper-dark` | `flandre:sticker`
  packId: string;
  slotKey: string;
  fileName: string;
  blob: Blob;
  updatedAt: string;
}

export interface LoadedThemePack {
  source: 'builtin' | 'imported';
  manifest: ThemePackManifestV2;
  cssText: string;
  baseUrl?: string; // e.g. "/themes/flandre/" for builtin packs
  storedAssets?: Record<string, Blob>;
}

export interface ResolvedPackRuntime {
  pack: LoadedThemePack;
  variantKey: ThemeVariantKey;
  variant: ThemePackVariant;
  /** Declarative CSS compiled from theme.json (markdown + effects + ornaments) */
  compiledCss: string;
  /** Pack author's optional custom theme.css (after relative URL rewriting) */
  cssText: string;
  hasTopBarEffect: boolean;
  hasOrnaments: boolean;
  ornamentPreset: ThemeOrnamentPreset;
  uiLabels: ThemePackUiLabels;
  wallpaperUrl: string | null;
  wallpaperSource: 'override' | 'pack' | 'none';
  stickerUrl: string | null;
  stickerAlt: string;
  stickerPlacement: 'sidebar' | 'empty' | 'both';
  stickerSource: 'override' | 'pack' | 'none';
  cursorUrl: string | null;
  cursorHotspot: [number, number];
  cursorSource: 'override' | 'pack' | 'none';
  caretIdleUrl: string | null;
  caretRunUrl: string | null;
  caretRunFrames: number;
  caretSize: number;
  caretSource: 'override' | 'pack' | 'none';
  clickSplash: ThemePackClickSplashSpec | null;
  objectUrls: string[];
}

const IDB_NAME = 'qmarkdownx-theme-packs-v1';
const IDB_VERSION = 1;
const STORE_PACKS = 'packs';
const STORE_OVERRIDES = 'assetOverrides';

const MAX_ZIP_FILES = 64;
const MAX_PACK_BYTES = 35 * 1024 * 1024; // 35 MB max per theme pack

const ALLOWED_ASSET_EXTS = new Set([
  'json',
  'css',
  'webp',
  'png',
  'jpg',
  'jpeg',
  'avif',
  'gif',
  'svg',
  'woff2',
  'txt',
  'md'
]);

const MIME_BY_EXT: Record<string, string> = {
  json: 'application/json',
  css: 'text/css',
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  avif: 'image/avif',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  woff2: 'font/woff2',
  txt: 'text/plain',
  md: 'text/markdown'
};

/** Fallback catalog in case index.json cannot be fetched offline/dev; kept tiny (<0.4 KB). */
const FALLBACK_BUILTIN_CATALOG: BuiltinPackCatalogEntry[] = [
  {
    id: 'flandre',
    name: '芙兰朵露 · 红魔馆',
    author: 'Qmarkdownx Showcase',
    version: '1.0.0',
    description: '暗色「绯夜地下室」× 浅色「绯红羊皮纸」双态角色主题，克制七彩棱镜顶栏与语义高亮。',
    tags: ['双态', '角色主题', '东方Project'],
    defaultVariant: 'dark',
    previewSwatches: ['#140E10', '#D6384B', '#E8B858', '#38BDF8', '#A855F7', '#52B788'],
    variantLabels: { dark: '绯夜地下室', light: '绯红羊皮纸' }
  }
];

const builtinPackCache = new Map<string, LoadedThemePack>();
let builtinCatalogCache: BuiltinPackCatalogEntry[] | null = null;
let idbPromise: Promise<IDBDatabase> | null = null;

function getAppBaseUrl(): string {
  const meta = import.meta as ImportMeta & { env?: { BASE_URL?: string } };
  const base = (meta.env?.BASE_URL || '/').trim();
  return base.endsWith('/') ? base : `${base}/`;
}

export function sanitizePackId(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `pack-${Date.now().toString(36)}`;
}

export function normalizeRelativePath(raw: string): string | null {
  const clean = raw.replace(/\\/g, '/').replace(/^\.\/+/, '').replace(/^\/+/, '').trim();
  if (!clean || clean.includes('\0')) return null;
  const parts = clean.split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p === '.')) return null;
  if (parts[0] === '__MACOSX') return null;
  const last = parts[parts.length - 1];
  if (last === '.DS_Store' || last.startsWith('._')) return null;
  return parts.join('/');
}

function getExt(path: string): string {
  const dot = path.lastIndexOf('.');
  return dot >= 0 ? path.slice(dot + 1).toLowerCase() : '';
}

function mimeForPath(path: string): string {
  return MIME_BY_EXT[getExt(path)] || 'application/octet-stream';
}

/* ── IndexedDB Persistence ── */

function openDb(): Promise<IDBDatabase> {
  if (idbPromise) return idbPromise;
  idbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PACKS)) {
        db.createObjectStore(STORE_PACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_OVERRIDES)) {
        db.createObjectStore(STORE_OVERRIDES, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      idbPromise = null;
      reject(req.error || new Error('无法打开主题包本地存储'));
    };
  });
  return idbPromise;
}

export async function listStoredPacks(): Promise<StoredThemePackRecord[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKS, 'readonly');
      const req = tx.objectStore(STORE_PACKS).getAll();
      req.onsuccess = () => resolve((req.result as StoredThemePackRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function getStoredPack(id: string): Promise<StoredThemePackRecord | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_PACKS, 'readonly');
      const req = tx.objectStore(STORE_PACKS).get(id);
      req.onsuccess = () => resolve((req.result as StoredThemePackRecord) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function saveStoredPack(record: StoredThemePackRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_PACKS, 'readwrite');
    tx.objectStore(STORE_PACKS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('保存主题包失败'));
  });
}

export async function deleteStoredPack(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([STORE_PACKS, STORE_OVERRIDES], 'readwrite');
    tx.objectStore(STORE_PACKS).delete(id);
    // Clean any asset overrides attached to this pack
    const ovStore = tx.objectStore(STORE_OVERRIDES);
    const curReq = ovStore.openCursor();
    curReq.onsuccess = () => {
      const cursor = curReq.result;
      if (!cursor) return;
      const rec = cursor.value as AssetOverrideRecord;
      if (rec.packId === id) cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('删除主题包失败'));
  });
}

export async function listAssetOverrides(packId: string): Promise<Map<string, AssetOverrideRecord>> {
  const map = new Map<string, AssetOverrideRecord>();
  try {
    const db = await openDb();
    const all = await new Promise<AssetOverrideRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_OVERRIDES, 'readonly');
      const req = tx.objectStore(STORE_OVERRIDES).getAll();
      req.onsuccess = () => resolve((req.result as AssetOverrideRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    for (const item of all) {
      if (item.packId === packId) map.set(item.slotKey, item);
    }
  } catch {
    // ignore
  }
  return map;
}

export async function setAssetOverride(
  packId: string,
  slotKey: string,
  file: Blob,
  fileName: string
): Promise<void> {
  const db = await openDb();
  const record: AssetOverrideRecord = {
    key: `${packId}:${slotKey}`,
    packId,
    slotKey,
    fileName,
    blob: file,
    updatedAt: new Date().toISOString()
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OVERRIDES, 'readwrite');
    tx.objectStore(STORE_OVERRIDES).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('保存主题素材失败'));
  });
}

export async function removeAssetOverride(packId: string, slotKey: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_OVERRIDES, 'readwrite');
    tx.objectStore(STORE_OVERRIDES).delete(`${packId}:${slotKey}`);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('移除主题素材失败'));
  });
}

/* ── Built-in Catalog & Lazy Loader ── */

export async function fetchBuiltinPackCatalog(): Promise<BuiltinPackCatalogEntry[]> {
  if (builtinCatalogCache) return builtinCatalogCache;
  try {
    const resp = await fetch(`${getAppBaseUrl()}themes/index.json`, { cache: 'no-cache' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const data = await resp.json();
    const list = Array.isArray(data?.packs) ? data.packs : Array.isArray(data) ? data : [];
    const parsed: BuiltinPackCatalogEntry[] = list
      .filter((x: unknown): x is BuiltinPackCatalogEntry => Boolean(x && typeof x === 'object' && 'id' in x && 'name' in x))
      .map((x: BuiltinPackCatalogEntry) => ({
        id: sanitizePackId(String(x.id)),
        name: String(x.name),
        author: x.author ? String(x.author) : undefined,
        version: x.version ? String(x.version) : undefined,
        description: String(x.description || ''),
        tags: Array.isArray(x.tags) ? x.tags.map(String) : undefined,
        defaultVariant: x.defaultVariant === 'light' ? 'light' : 'dark',
        previewSwatches: Array.isArray(x.previewSwatches) ? x.previewSwatches.map(String).slice(0, 7) : [],
        variantLabels: x.variantLabels || {}
      }));
    if (parsed.length > 0) {
      builtinCatalogCache = parsed;
      return parsed;
    }
  } catch {
    // Fallback gracefully
  }
  builtinCatalogCache = FALLBACK_BUILTIN_CATALOG;
  return FALLBACK_BUILTIN_CATALOG;
}

/**
 * Validate and normalize either a v2 ThemePackManifest or a v1 single-theme JSON into ThemePackManifestV2.
 */
export function parseThemePackManifest(raw: unknown, fallbackId?: string): ThemePackManifestV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('theme.json 必须是一个 JSON 对象');
  }
  const obj = raw as Record<string, unknown>;
  const id = sanitizePackId(String(obj.id || fallbackId || ''));
  const name = String(obj.name || '').trim();
  if (!name) throw new Error('theme.json 缺少 name 字段');

  // Legacy v1 single-variant theme.json compatibility
  if (!obj.variants && obj.tokens && typeof obj.tokens === 'object') {
    const isDark = Boolean(obj.isDark);
    const vKey: ThemeVariantKey = isDark ? 'dark' : 'light';
    const tokens = normalizeTokensRecord(obj.tokens as Record<string, unknown>);
    if (!tokens.bg || !tokens.ink) {
      throw new Error('theme.json 的 tokens 至少需要 bg 与 ink 字段');
    }
    return {
      schemaVersion: 2,
      id,
      name,
      author: obj.author ? String(obj.author) : undefined,
      version: obj.version ? String(obj.version) : '1.0.0',
      description: String(obj.description || ''),
      tags: Array.isArray(obj.tags) ? obj.tags.map(String) : undefined,
      defaultVariant: vKey,
      previewSwatches: [tokens.bg, tokens.ink, tokens.accent || tokens.ink].filter(Boolean),
      css: typeof obj.css === 'string' ? obj.css : null,
      assets: normalizeAssetsSpec(obj.assets),
      variants: {
        [vKey]: {
          label: isDark ? '暗色版' : '浅色版',
          isDark,
          fontBody: typeof obj.fontBody === 'string' ? obj.fontBody : undefined,
          tokens,
          bg: normalizeBgSpec(obj.bg),
          assets: normalizeAssetsSpec(obj.assets)
        }
      }
    };
  }

  // Theme Pack v2
  const rawVariants = obj.variants as Record<string, unknown> | undefined;
  if (!rawVariants || typeof rawVariants !== 'object') {
    throw new Error('theme.json 缺少 variants（或 v1 tokens）字段');
  }

  const variants: Partial<Record<ThemeVariantKey, ThemePackVariant>> = {};
  for (const key of ['dark', 'light'] as const) {
    const rv = rawVariants[key];
    if (!rv || typeof rv !== 'object') continue;
    const vObj = rv as Record<string, unknown>;
    const tokens = normalizeTokensRecord((vObj.tokens as Record<string, unknown>) || {});
    if (!tokens.bg || !tokens.ink) {
      throw new Error(`theme.json variants.${key}.tokens 缺少 bg 或 ink`);
    }
    variants[key] = {
      label: String(vObj.label || (key === 'dark' ? '暗色版' : '浅色版')),
      subtitle: vObj.subtitle ? String(vObj.subtitle) : undefined,
      isDark: typeof vObj.isDark === 'boolean' ? vObj.isDark : key === 'dark',
      fontBody: typeof vObj.fontBody === 'string' ? vObj.fontBody : undefined,
      fontHeading: typeof vObj.fontHeading === 'string' ? vObj.fontHeading : undefined,
      tokens,
      markdown: normalizeMarkdownSpec(vObj.markdown),
      ornaments: normalizeOrnamentsSpec(vObj.ornaments),
      effects: normalizeEffectsSpec(vObj.effects),
      bg: normalizeBgSpec(vObj.bg),
      assets: normalizeAssetsSpec(vObj.assets)
    };
  }

  if (!variants.dark && !variants.light) {
    throw new Error('theme.json 的 variants 至少需要包含 dark 或 light 之一');
  }

  const requestedDefault = obj.defaultVariant === 'light' ? 'light' : 'dark';
  const defaultVariant: ThemeVariantKey = variants[requestedDefault]
    ? requestedDefault
    : variants.dark
      ? 'dark'
      : 'light';

  const defaultTokens = variants[defaultVariant]!.tokens;
  const previewSwatches =
    Array.isArray(obj.previewSwatches) && obj.previewSwatches.length > 0
      ? obj.previewSwatches.map(String).slice(0, 7)
      : [defaultTokens.bg, defaultTokens.ink, defaultTokens.accent || defaultTokens.ink].filter(Boolean);

  return {
    schemaVersion: 2,
    id,
    name,
    author: obj.author ? String(obj.author) : undefined,
    version: obj.version ? String(obj.version) : '1.0.0',
    description: String(obj.description || ''),
    tags: Array.isArray(obj.tags) ? obj.tags.map(String) : undefined,
    defaultVariant,
    previewSwatches,
    css: typeof obj.css === 'string' ? obj.css : null,
    effects: normalizeEffectsSpec(obj.effects),
    ornaments: normalizeOrnamentsSpec(obj.ornaments),
    uiLabels: normalizeUiLabels(obj.uiLabels),
    assets: normalizeAssetsSpec(obj.assets),
    variants
  };
}

/** Supports both Qmarkdownx camelCase token keys and friendly spec aliases (--bg-canvas, etc.). */
function normalizeTokensRecord(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  const aliasMap: Record<string, string> = {
    '--bg-canvas': 'bg',
    'bg-canvas': 'bg',
    '--text-primary': 'ink',
    'text-primary': 'ink',
    '--text-muted': 'inkMuted',
    'text-muted': 'inkMuted',
    '--ghost-text': 'inkFaint',
    'ghost-text': 'inkFaint',
    '--accent': 'accent',
    '--accent-soft': 'accentSoft',
    'accent-soft': 'accentSoft',
    '--border': 'border'
  };
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v !== 'string' || !v.trim()) continue;
    const mapped = aliasMap[k];
    if (mapped) {
      if (!out[mapped]) out[mapped] = v.trim();
      if (k.startsWith('--')) out[k] = v.trim();
    } else {
      out[k] = v.trim();
    }
  }
  return out;
}

function normalizeBgSpec(raw: unknown): ThemePackBgSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const b = raw as Record<string, unknown>;
  const fit = b.fit === 'contain' || b.fit === 'tile' ? b.fit : b.fit === 'cover' ? 'cover' : undefined;
  return {
    wallpaper: typeof b.wallpaper === 'string' && b.wallpaper.trim() ? b.wallpaper.trim() : null,
    fallbackImage: typeof b.fallbackImage === 'string' ? b.fallbackImage.trim() : undefined,
    wash: typeof b.wash === 'number' && Number.isFinite(b.wash) ? Math.min(1, Math.max(0, b.wash)) : undefined,
    blur: typeof b.blur === 'number' && Number.isFinite(b.blur) ? Math.min(24, Math.max(0, b.blur)) : undefined,
    fit,
    position: typeof b.position === 'string' && b.position.trim() ? b.position.trim() : undefined,
    noCrop: typeof b.noCrop === 'boolean' ? b.noCrop : undefined,
    paperCard: typeof b.paperCard === 'boolean' ? b.paperCard : undefined,
    paperBg: typeof b.paperBg === 'string' && b.paperBg.trim() ? b.paperBg.trim() : undefined,
    paperOpacity:
      typeof b.paperOpacity === 'number' && Number.isFinite(b.paperOpacity)
        ? Math.min(1, Math.max(0, b.paperOpacity))
        : undefined,
    paperBlur:
      typeof b.paperBlur === 'number' && Number.isFinite(b.paperBlur)
        ? Math.min(20, Math.max(0, b.paperBlur))
        : undefined
  };
}

function normalizeMarkdownSpec(raw: unknown): ThemePackMarkdownSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const m = raw as Record<string, unknown>;
  const pick = (k: string) => (typeof m[k] === 'string' && m[k].trim() ? m[k].trim() : undefined);
  const out: ThemePackMarkdownSpec = {
    heading: pick('heading'),
    headingBorder: pick('headingBorder'),
    codeText: pick('codeText'),
    codeBorder: pick('codeBorder'),
    link: pick('link'),
    linkUnderline: pick('linkUnderline'),
    quote: pick('quote'),
    quoteBg: pick('quoteBg'),
    checked: pick('checked'),
    checkedInk: pick('checkedInk'),
    ghost: pick('ghost')
  };
  return Object.values(out).some(Boolean) ? out : undefined;
}

const VALID_ORNAMENT_PRESETS = new Set<ThemeOrnamentPreset>([
  'none',
  'gothic-victorian',
  'minimal-frame',
  'cyber-hud',
  'washi-ink'
]);

function normalizeOrnamentsSpec(raw: unknown): ThemePackOrnamentsSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Record<string, unknown>;
  const rawPreset = typeof o.preset === 'string' ? (o.preset.trim() as ThemeOrnamentPreset) : 'none';
  const preset: ThemeOrnamentPreset = VALID_ORNAMENT_PRESETS.has(rawPreset) ? rawPreset : 'none';
  const clamp = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
  const boolOrUndef = (v: unknown) => (typeof v === 'boolean' ? v : undefined);
  return {
    preset,
    primary: typeof o.primary === 'string' && o.primary.trim() ? o.primary.trim() : undefined,
    secondary: typeof o.secondary === 'string' && o.secondary.trim() ? o.secondary.trim() : undefined,
    jewels: Array.isArray(o.jewels) ? o.jewels.map(String).filter(Boolean).slice(0, 3) : undefined,
    patternOpacity: clamp(o.patternOpacity, 0, 0.14),
    grainOpacity: clamp(o.grainOpacity, 0, 0.08),
    sidebarPattern: boolOrUndef(o.sidebarPattern),
    sidebarDivider: boolOrUndef(o.sidebarDivider),
    paperCorners: boolOrUndef(o.paperCorners),
    paperGrain: boolOrUndef(o.paperGrain),
    barHairline: boolOrUndef(o.barHairline),
    modePill: boolOrUndef(o.modePill),
    statusSeparators: boolOrUndef(o.statusSeparators),
    proseEchoes: boolOrUndef(o.proseEchoes)
  };
}

function normalizeEffectsSpec(raw: unknown): ThemePackEffectsSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const e = raw as Record<string, unknown>;
  if (!e.topBar || typeof e.topBar !== 'object') return undefined;
  const tb = e.topBar as Record<string, unknown>;
  return {
    topBar: {
      enabled: tb.enabled !== false,
      colors: Array.isArray(tb.colors) ? tb.colors.map(String).filter(Boolean).slice(0, 10) : undefined,
      height:
        typeof tb.height === 'number' && Number.isFinite(tb.height)
          ? Math.max(1, Math.min(4, Math.round(tb.height)))
          : undefined,
      opacity:
        typeof tb.opacity === 'number' && Number.isFinite(tb.opacity)
          ? Math.max(0.1, Math.min(1, tb.opacity))
          : undefined,
      sweepOnSave: tb.sweepOnSave !== false
    }
  };
}

function normalizeUiLabels(raw: unknown): ThemePackUiLabels | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const u = raw as Record<string, unknown>;
  const pick = (k: string) => (typeof u[k] === 'string' && u[k].trim() ? u[k].trim().slice(0, 48) : undefined);
  const out: ThemePackUiLabels = {
    effectsToggle: pick('effectsToggle'),
    ornamentsToggle: pick('ornamentsToggle'),
    clickSplashToggle: pick('clickSplashToggle'),
    stickerToggle: pick('stickerToggle'),
    caretToggle: pick('caretToggle'),
    cursorToggle: pick('cursorToggle')
  };
  return Object.values(out).some(Boolean) ? out : undefined;
}

function normalizeAssetsSpec(raw: unknown): ThemePackAssetsSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const a = raw as Record<string, unknown>;
  let cursorHotspot: [number, number] | undefined;
  if (
    Array.isArray(a.cursorHotspot) &&
    a.cursorHotspot.length >= 2 &&
    Number.isFinite(Number(a.cursorHotspot[0])) &&
    Number.isFinite(Number(a.cursorHotspot[1]))
  ) {
    cursorHotspot = [Number(a.cursorHotspot[0]), Number(a.cursorHotspot[1])];
  }
  const placement =
    a.stickerPlacement === 'empty' || a.stickerPlacement === 'both' ? a.stickerPlacement : 'sidebar';
  const caretRunFrames =
    typeof a.caretRunFrames === 'number' && Number.isFinite(a.caretRunFrames)
      ? Math.max(1, Math.min(12, Math.round(a.caretRunFrames)))
      : undefined;
  const caretSize =
    typeof a.caretSize === 'number' && Number.isFinite(a.caretSize)
      ? Math.max(20, Math.min(48, Math.round(a.caretSize)))
      : undefined;
  let clickSplash: ThemePackClickSplashSpec | null | undefined;
  if (a.clickSplash && typeof a.clickSplash === 'object') {
    const cs = a.clickSplash as Record<string, unknown>;
    const style: ClickSplashStyle =
      cs.style === 'sparkle' || cs.style === 'petal' || cs.style === 'ink' ? cs.style : 'wine';
    clickSplash = {
      enabled: cs.enabled !== false,
      style,
      colors: Array.isArray(cs.colors) ? cs.colors.map(String).filter(Boolean).slice(0, 8) : undefined
    };
  }
  return {
    wallpaper: typeof a.wallpaper === 'string' && a.wallpaper.trim() ? a.wallpaper.trim() : null,
    sticker: typeof a.sticker === 'string' && a.sticker.trim() ? a.sticker.trim() : null,
    stickerAlt: typeof a.stickerAlt === 'string' ? a.stickerAlt.trim() : undefined,
    stickerPlacement: placement,
    cursor: typeof a.cursor === 'string' && a.cursor.trim() ? a.cursor.trim() : null,
    cursorHotspot,
    caretIdle: typeof a.caretIdle === 'string' && a.caretIdle.trim() ? a.caretIdle.trim() : null,
    caretRun: typeof a.caretRun === 'string' && a.caretRun.trim() ? a.caretRun.trim() : null,
    caretRunFrames,
    caretSize,
    clickSplash
  };
}

export async function loadThemePackById(id: string): Promise<LoadedThemePack | null> {
  // 1. User-imported pack in IndexedDB takes precedence (lets users override builtin packs cleanly!)
  const stored = await getStoredPack(id);
  if (stored) {
    return {
      source: 'imported',
      manifest: stored.manifest,
      cssText: stored.cssText,
      storedAssets: stored.assets
    };
  }

  // 2. Built-in pack lazy-fetched from public/themes/<id>/
  const cached = builtinPackCache.get(id);
  if (cached) return cached;

  const baseUrl = `${getAppBaseUrl()}themes/${encodeURIComponent(id)}/`;
  try {
    const manifestResp = await fetch(`${baseUrl}theme.json`, { cache: 'no-cache' });
    if (!manifestResp.ok) return null;
    const manifest = parseThemePackManifest(await manifestResp.json(), id);

    let cssText = '';
    if (manifest.css) {
      const relCss = normalizeRelativePath(manifest.css);
      if (relCss) {
        try {
          const cssResp = await fetch(`${baseUrl}${relCss}`, { cache: 'no-cache' });
          if (cssResp.ok) cssText = await cssResp.text();
        } catch {
          // Optional theme.css missing -> graceful degrade
        }
      }
    }

    const loaded: LoadedThemePack = {
      source: 'builtin',
      manifest,
      cssText,
      baseUrl
    };
    builtinPackCache.set(id, loaded);
    return loaded;
  } catch {
    return null;
  }
}

/* ── Safe Asset Resolution & URL Rewriting (Zero 404 / Zero Broken Img) ── */

function probeImageUrl(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => done(false), 4500);
    img.onload = () => done(img.naturalWidth > 0);
    img.onerror = () => done(false);
    img.src = url;
  });
}

function findConventionalAsset(
  storedAssets: Record<string, Blob>,
  slot: PackAssetSlot,
  variantKey: ThemeVariantKey
): string | null {
  const candidatesBySlot: Record<PackAssetSlot, string[]> = {
    wallpaper: [
      `wallpaper-${variantKey}.webp`,
      `wallpaper-${variantKey}.png`,
      `wallpaper-${variantKey}.jpg`,
      `wallpaper-${variantKey}.jpeg`,
      `wallpaper-${variantKey}.avif`,
      'wallpaper.webp',
      'wallpaper.png',
      'wallpaper.jpg',
      'wallpaper.jpeg',
      'wallpaper.avif'
    ],
    sticker: [
      `sticker-${variantKey}.webp`,
      `sticker-${variantKey}.png`,
      'sticker.webp',
      'sticker.png'
    ],
    cursor: [`cursor-${variantKey}.png`, `cursor-${variantKey}.webp`, 'cursor.png', 'cursor.webp'],
    caretIdle: ['caret-idle.webp', 'caret-idle.png', 'caret-idle.gif'],
    caretRun: ['caret-run.webp', 'caret-run.png', 'caret-run.gif']
  };
  for (const name of candidatesBySlot[slot]) {
    if (name in storedAssets) return name;
  }
  return null;
}

function rewritePackCssUrls(
  cssText: string,
  pack: LoadedThemePack,
  objectUrls: string[]
): string {
  if (!cssText) return '';
  return cssText.replace(
    /url\(\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^)'"\s]+))\s*\)/gi,
    (full, dq?: string, sq?: string, uq?: string) => {
      const ref = (dq ?? sq ?? uq ?? '').trim();
      if (
        !ref ||
        ref.startsWith('data:') ||
        ref.startsWith('blob:') ||
        ref.startsWith('#') ||
        ref.startsWith('%23') ||
        ref.startsWith('/') ||
        /^https?:\/\//i.test(ref)
      ) {
        return full;
      }
      const rel = normalizeRelativePath(ref);
      if (!rel) return full;
      if (pack.source === 'imported' && pack.storedAssets) {
        const blob = pack.storedAssets[rel];
        if (!blob) return 'none';
        const u = URL.createObjectURL(blob);
        objectUrls.push(u);
        return `url("${u}")`;
      }
      if (pack.baseUrl) {
        return `url("${pack.baseUrl}${rel}")`;
      }
      return full;
    }
  );
}

export async function resolvePackRuntime(
  pack: LoadedThemePack,
  requestedVariant: ThemeVariantKey
): Promise<ResolvedPackRuntime> {
  const variantKey: ThemeVariantKey = pack.manifest.variants[requestedVariant]
    ? requestedVariant
    : pack.manifest.defaultVariant;
  const variant = pack.manifest.variants[variantKey] || pack.manifest.variants.dark || pack.manifest.variants.light!;

  const objectUrls: string[] = [];
  const overrides = await listAssetOverrides(pack.manifest.id);

  const resolveSlot = async (
    slot: PackAssetSlot
  ): Promise<{ url: string | null; source: 'override' | 'pack' | 'none' }> => {
    // 1. Check user-uploaded per-pack asset override in IndexedDB
    const variantSlotKey = `${slot}-${variantKey}`;
    const override = overrides.get(variantSlotKey) || overrides.get(slot);
    if (override?.blob) {
      const u = URL.createObjectURL(override.blob);
      objectUrls.push(u);
      return { url: u, source: 'override' };
    }

    // 2. Determine explicit declared path (variant overrides manifest)
    const declared =
      slot === 'wallpaper'
        ? variant.bg?.wallpaper || variant.assets?.wallpaper || pack.manifest.assets?.wallpaper || null
        : variant.assets?.[slot] || pack.manifest.assets?.[slot] || null;

    if (pack.source === 'imported' && pack.storedAssets) {
      const targetRel = (declared && normalizeRelativePath(declared)) || findConventionalAsset(pack.storedAssets, slot, variantKey);
      if (targetRel && pack.storedAssets[targetRel]) {
        const u = URL.createObjectURL(pack.storedAssets[targetRel]);
        objectUrls.push(u);
        return { url: u, source: 'pack' };
      }
      return { url: null, source: 'none' };
    }

    // 3. Built-in pack: ONLY probe if explicitly declared (prevents 404 console errors when optional assets are omitted!)
    if (declared && pack.baseUrl) {
      const rel = normalizeRelativePath(declared);
      if (rel) {
        const fullUrl = `${pack.baseUrl}${rel}`;
        const ok = await probeImageUrl(fullUrl);
        if (ok) return { url: fullUrl, source: 'pack' };
      }
    }

    return { url: null, source: 'none' };
  };

  const [wp, st, cur, cIdle, cRun] = await Promise.all([
    resolveSlot('wallpaper'),
    resolveSlot('sticker'),
    resolveSlot('cursor'),
    resolveSlot('caretIdle'),
    resolveSlot('caretRun')
  ]);

  const hotspot: [number, number] =
    variant.assets?.cursorHotspot || pack.manifest.assets?.cursorHotspot || [4, 4];
  const stickerAlt =
    variant.assets?.stickerAlt || pack.manifest.assets?.stickerAlt || `${pack.manifest.name} 角落装饰`;
  const stickerPlacement =
    variant.assets?.stickerPlacement || pack.manifest.assets?.stickerPlacement || 'sidebar';
  const caretRunFrames = variant.assets?.caretRunFrames || pack.manifest.assets?.caretRunFrames || 4;
  const caretSize = variant.assets?.caretSize || pack.manifest.assets?.caretSize || 32;
  const clickSplash = variant.assets?.clickSplash ?? pack.manifest.assets?.clickSplash ?? null;

  const mergedEffects: ThemePackEffectsSpec | undefined =
    variant.effects?.topBar || pack.manifest.effects?.topBar
      ? {
          topBar: {
            ...(pack.manifest.effects?.topBar || {}),
            ...(variant.effects?.topBar || {})
          }
        }
      : undefined;

  const mergedOrnaments: ThemePackOrnamentsSpec | undefined =
    variant.ornaments || pack.manifest.ornaments
      ? {
          ...(pack.manifest.ornaments || { preset: 'none' }),
          ...(variant.ornaments || {})
        }
      : undefined;

  const compiledCss = compilePackDeclarativeCss({
    packId: pack.manifest.id,
    variantKey,
    variant,
    effects: mergedEffects,
    ornaments: mergedOrnaments,
    markdown: variant.markdown
  });

  const rewrittenCss = rewritePackCssUrls(pack.cssText, pack, objectUrls);
  const ornamentPreset: ThemeOrnamentPreset = mergedOrnaments?.preset || 'none';
  const hasTopBarEffect = Boolean(
    (mergedEffects?.topBar &&
      mergedEffects.topBar.enabled !== false &&
      (mergedEffects.topBar.colors?.length || 0) >= 2) ||
      rewrittenCss.includes('data-qmx-pack-effects')
  );
  const hasOrnaments = Boolean(
    ornamentPreset !== 'none' || rewrittenCss.includes('data-qmx-pack-ornaments')
  );

  return {
    pack,
    variantKey,
    variant,
    compiledCss,
    cssText: rewrittenCss,
    hasTopBarEffect,
    hasOrnaments,
    ornamentPreset,
    uiLabels: pack.manifest.uiLabels || {},
    wallpaperUrl: wp.url,
    wallpaperSource: wp.source,
    stickerUrl: st.url,
    stickerAlt,
    stickerPlacement,
    stickerSource: st.source,
    cursorUrl: cur.url,
    cursorHotspot: hotspot,
    cursorSource: cur.source,
    caretIdleUrl: cIdle.url,
    caretRunUrl: cIdle.source === 'override' && cRun.source !== 'override' ? null : cRun.url,
    caretRunFrames,
    caretSize,
    caretSource: cIdle.source !== 'none' ? cIdle.source : cRun.source,
    clickSplash: clickSplash && clickSplash.enabled !== false ? clickSplash : null,
    objectUrls
  };
}

/* ── Zero-Dependency ZIP Extractor (STORE + Web DecompressionStream DEFLATE) ── */

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持原生 ZIP 解压，请改用「导入文件夹」');
  }
  const ds = new DecompressionStream('deflate-raw');
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new Blob([copy]).stream().pipeThrough(ds);
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export async function extractZipFiles(zipBlob: Blob): Promise<Map<string, Blob>> {
  const ab = await zipBlob.arrayBuffer();
  const bytes = new Uint8Array(ab);
  const view = new DataView(ab);

  // Locate End of Central Directory (EOCD: 0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) {
    throw new Error('无法识别的 .zip 压缩包格式');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  if (totalEntries > MAX_ZIP_FILES * 2) {
    throw new Error(`主题包内文件数量过多（上限 ${MAX_ZIP_FILES} 个）`);
  }

  const decoder = new TextDecoder('utf-8');
  const rawEntries: Array<{ path: string; blob: Blob }> = [];
  let cursor = cdOffset;
  let totalUncompressed = 0;

  for (let idx = 0; idx < totalEntries; idx++) {
    if (cursor + 46 > bytes.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('ZIP 中央目录已损坏');
    }
    const method = view.getUint16(cursor + 10, true);
    const compSize = view.getUint32(cursor + 20, true);
    const uncompSize = view.getUint32(cursor + 24, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);

    const rawName = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    if (rawName.endsWith('/')) continue;
    const norm = normalizeRelativePath(rawName);
    if (!norm) continue;
    const ext = getExt(norm);
    if (!ALLOWED_ASSET_EXTS.has(ext)) continue;

    totalUncompressed += uncompSize;
    if (totalUncompressed > MAX_PACK_BYTES) {
      throw new Error('主题包解压后超过 35 MB 上限');
    }
    if (rawEntries.length >= MAX_ZIP_FILES) {
      throw new Error(`主题包有效文件超过 ${MAX_ZIP_FILES} 个上限`);
    }

    if (localOffset + 30 > bytes.byteLength || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error(`无法读取 ZIP 条目：${norm}`);
    }
    const localNameLen = view.getUint16(localOffset + 26, true);
    const localExtraLen = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.byteLength) {
      throw new Error(`ZIP 条目数据截断：${norm}`);
    }

    const slice = bytes.subarray(dataStart, dataEnd);
    let outputBytes: Uint8Array;
    if (method === 0) {
      outputBytes = new Uint8Array(slice);
    } else if (method === 8) {
      outputBytes = await inflateRaw(slice);
    } else {
      throw new Error(`不支持的 ZIP 压缩算法（method ${method}），请使用标准 Deflate 或无压缩打包`);
    }

    const safeBuf = new Uint8Array(outputBytes.byteLength);
    safeBuf.set(outputBytes);
    rawEntries.push({
      path: norm,
      blob: new Blob([safeBuf], { type: mimeForPath(norm) })
    });
  }

  return stripCommonTopFolder(rawEntries);
}

function stripCommonTopFolder(entries: Array<{ path: string; blob: Blob }>): Map<string, Blob> {
  const map = new Map<string, Blob>();
  if (!entries.length) return map;

  // If all files live inside one common top-level directory (e.g. "flandre/theme.json"), strip it
  const firstSegs = entries.map((e) => (e.path.includes('/') ? e.path.split('/')[0] : ''));
  const commonRoot = firstSegs[0] && firstSegs.every((s) => s === firstSegs[0]) ? firstSegs[0] : '';

  for (const e of entries) {
    const rel = commonRoot ? e.path.slice(commonRoot.length + 1) : e.path;
    const norm = normalizeRelativePath(rel);
    if (norm) map.set(norm, e.blob);
  }
  return map;
}

/* ── Import Builders (Folder / ZIP -> StoredThemePackRecord) ── */

export async function buildPackFromFileMap(
  files: Map<string, Blob>,
  fallbackId?: string
): Promise<StoredThemePackRecord> {
  const manifestBlob = files.get('theme.json');
  if (!manifestBlob) {
    throw new Error('主题包根目录下未找到 theme.json');
  }
  let manifestJson: unknown;
  try {
    manifestJson = JSON.parse(await manifestBlob.text());
  } catch {
    throw new Error('theme.json 不是合法的 JSON 格式');
  }

  const manifest = parseThemePackManifest(manifestJson, fallbackId);

  let cssText = '';
  const cssRel = manifest.css ? normalizeRelativePath(manifest.css) : 'theme.css';
  if (cssRel && files.has(cssRel)) {
    cssText = await files.get(cssRel)!.text();
  }

  const assets: Record<string, Blob> = {};
  for (const [rel, blob] of files.entries()) {
    if (rel === 'theme.json' || rel === cssRel) continue;
    assets[rel] = blob;
  }

  return {
    id: manifest.id,
    manifest,
    cssText,
    assets,
    updatedAt: new Date().toISOString()
  };
}

export async function importPackFromFolderFiles(fileList: FileList | File[]): Promise<StoredThemePackRecord> {
  const list = Array.from(fileList);
  if (!list.length) throw new Error('未选择任何文件');

  let totalBytes = 0;
  const rawEntries: Array<{ path: string; blob: Blob }> = [];
  let rootHint = '';

  for (const f of list) {
    const rawRel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (!rootHint && rawRel.includes('/')) rootHint = rawRel.split('/')[0];
    const norm = normalizeRelativePath(rawRel);
    if (!norm) continue;
    if (!ALLOWED_ASSET_EXTS.has(getExt(norm))) continue;
    totalBytes += f.size;
    if (totalBytes > MAX_PACK_BYTES) {
      throw new Error('所选主题包目录超过 35 MB 上限');
    }
    rawEntries.push({
      path: norm,
      blob: new Blob([await f.arrayBuffer()], { type: f.type || mimeForPath(norm) })
    });
  }

  const fileMap = stripCommonTopFolder(rawEntries);
  const record = await buildPackFromFileMap(fileMap, rootHint);
  await saveStoredPack(record);
  return record;
}

export async function importPackFromZipFile(file: File): Promise<StoredThemePackRecord> {
  const fileMap = await extractZipFiles(file);
  const fallbackId = file.name.replace(/\.zip$/i, '');
  const record = await buildPackFromFileMap(fileMap, fallbackId);
  await saveStoredPack(record);
  return record;
}

export function clearBuiltinPackCache(): void {
  builtinPackCache.clear();
  builtinCatalogCache = null;
}
