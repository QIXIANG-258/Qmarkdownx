import { EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import { downloadBlob } from '../kernel/fsCore';
import { escapeHtml } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';
import {
  clearBuiltinPackCache,
  deleteStoredPack,
  fetchBuiltinPackCatalog,
  importPackFromFolderFiles,
  importPackFromZipFile,
  listStoredPacks,
  loadThemePackById,
  parseThemePackManifest,
  removeAssetOverride,
  resolvePackRuntime,
  saveStoredPack,
  setAssetOverride,
  type BuiltinPackCatalogEntry,
  type PackAssetSlot,
  type ResolvedPackRuntime,
  type StoredThemePackRecord,
  type ThemeVariantKey
} from './themePackEngine';

interface ThemePackV1 {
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
  paperOpacity: number;
}

interface ActivePackPrefs {
  activePackId: string | null;
  variant: ThemeVariantKey;
  showSticker: boolean;
  showCaretCompanion: boolean;
  useCursor: boolean;
  enableEffects: boolean;
  showOrnaments: boolean;
  enableClickSplash: boolean;
  bgOverride: boolean;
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
  customThemes: ThemePackV1[];
  bg: BgConfig;
  pack: ActivePackPrefs;
}

const BUILTIN_THEMES: ThemePackV1[] = [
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
  quoteBar: '--qmx-quote-bar', quoteBg: '--qmx-quote-bg', syntaxMuted: '--qmx-syntax-muted',
  synStr: '--qmx-syn-str', synNum: '--qmx-syn-num', synProp: '--qmx-syn-prop', synFn: '--qmx-syn-fn'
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
  paperCard: true,
  paperOpacity: 0.84
};

const DEFAULT_PACK_PREFS: ActivePackPrefs = {
  activePackId: null,
  variant: 'dark',
  showSticker: true,
  showCaretCompanion: true,
  useCursor: true,
  enableEffects: true,
  showOrnaments: true,
  enableClickSplash: true,
  bgOverride: false
};

/** Lazy-loaded Theme Pack v2 Framework CSS (zero bytes in Bare Kernel, cleanly removed on unmount) */
const THEME_PACK_FRAMEWORK_CSS = `
/* Background position & customizable translucent paper card surface for Theme Pack v2 */
html[data-qmx-has-bg="1"]:not(.qmx-is-portal) .qmx-bg-layer::before {
  background-position: var(--qmx-bg-position, center center);
}
html[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not(.qmx-is-portal) .qmx-editor-host .cm-content,
html[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not(.qmx-is-portal) .qmx-reader-prose {
  background: color-mix(in srgb, var(--qmx-paper-base, var(--qmx-bg-elevated)) calc(var(--qmx-paper-opacity, 0.84) * 100%), transparent);
  backdrop-filter: blur(var(--qmx-paper-blur, 10px));
}
/* At 0% paper opacity, remove card frame/blur cleanly so text floats crystal-clear over wallpaper */
html[data-qmx-has-bg="1"][data-qmx-paper-card="1"][data-qmx-paper-clear="1"]:not(.qmx-is-portal) .qmx-editor-host .cm-content,
html[data-qmx-has-bg="1"][data-qmx-paper-card="1"][data-qmx-paper-clear="1"]:not(.qmx-is-portal) .qmx-reader-prose {
  background: transparent;
  backdrop-filter: none;
  border-color: transparent;
  box-shadow: none !important;
}

/* Theme Pack v2.5 Mouse-Click Particle Layer (wine / sparkle / petal / ink; zero overhead when idle) */
.qmx-click-splash-host {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 9998;
  overflow: hidden;
}
.qmx-splash-burst {
  position: fixed;
  width: 0;
  height: 0;
  pointer-events: none;
}
.qmx-splash-ring {
  position: absolute;
  left: -10px;
  top: -10px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 1.5px solid var(--splash-ring, var(--qmx-accent));
  box-sizing: border-box;
  will-change: transform, opacity;
}
.qmx-splash-drop {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 50% 50% 50% 15%;
  will-change: transform, opacity;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.24);
}
.qmx-splash-drop.is-sparkle {
  border-radius: 0;
  clip-path: polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%);
  box-shadow: none;
}
.qmx-splash-drop.is-petal {
  border-radius: 68% 32% 68% 32%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
}
.qmx-splash-drop.is-ink {
  border-radius: 50%;
  box-shadow: none;
}

/* Optional Custom Cursor (strictly keeps I-beam text caret inside editor & inputs!) */
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal),
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) .qmx-app {
  cursor: var(--qmx-pack-cursor, auto);
}
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) .cm-content,
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) input[type="text"],
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) input[type="url"],
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) input[type="search"],
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) textarea {
  cursor: text;
}
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) a,
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) button,
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) [role="button"],
html[data-qmx-pack-cursor="1"]:not(.qmx-is-portal) label {
  cursor: var(--qmx-pack-cursor-pointer, pointer);
}

/* Zero-Intrusion Corner Sticker Slots (strictly sidebar bottom-left or empty-doc corner; never overlaps text) */
.qmx-pack-sticker-sidebar {
  flex: 0 0 auto;
  padding: 6px 12px 10px;
  display: flex;
  justify-content: flex-start;
  align-items: flex-end;
  pointer-events: none;
  user-select: none;
  border-top: 1px dashed var(--qmx-border);
  background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--qmx-bg) 32%, transparent));
}
.qmx-pack-sticker-sidebar img {
  display: block;
  max-width: 112px;
  max-height: 112px;
  width: auto;
  height: auto;
  object-fit: contain;
  opacity: 0.9;
  filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.22));
}
.qmx-pack-sticker-empty {
  position: absolute;
  right: 28px;
  bottom: 24px;
  pointer-events: none;
  user-select: none;
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.26s var(--qmx-ease), transform 0.26s var(--qmx-ease);
  z-index: 1;
}
.qmx-pack-sticker-empty.is-visible {
  opacity: 0.82;
  transform: translateY(0);
}
.qmx-pack-sticker-empty img {
  display: block;
  max-width: 148px;
  max-height: 148px;
  width: auto;
  height: auto;
  object-fit: contain;
  filter: drop-shadow(0 8px 20px rgba(0, 0, 0, 0.20));
}
@media (max-width: 720px) {
  .qmx-pack-sticker-empty { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .qmx-pack-sticker-empty { transition: none; }
}

/* Zero-Intrusion Pixel Caret Companion (stands behind caret when idle, runs forward while typing!) */
.qmx-editor-host .cm-editor {
  position: relative;
}
.qmx-caret-companion {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 4;
  pointer-events: none;
  user-select: none;
  opacity: 0;
  will-change: transform, opacity;
  transition: transform 0.11s linear, opacity 0.18s ease;
}
.qmx-caret-companion.is-scroll-snap {
  transition: opacity 0.18s ease;
}
.qmx-caret-companion.is-visible {
  opacity: 1;
}
.qmx-caret-companion.is-visible.is-midline {
  opacity: 0.42;
}
.qmx-caret-sprite {
  width: var(--qmx-caret-size, 32px);
  height: var(--qmx-caret-size, 32px);
  background-repeat: no-repeat;
  background-position: 0 0;
  background-size: 100% 100%;
  background-image: var(--qmx-caret-idle);
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  transform-origin: center bottom;
  filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.24));
}
.qmx-caret-companion[data-dir="left"] .qmx-caret-sprite {
  transform: scaleX(-1);
}
.qmx-caret-companion[data-state="run"][data-has-run="1"] .qmx-caret-sprite {
  background-image: var(--qmx-caret-run);
  background-size: calc(var(--qmx-caret-size, 32px) * var(--qmx-caret-frames, 4)) var(--qmx-caret-size, 32px);
  animation-name: qmx-caret-run-strip;
  animation-duration: var(--qmx-caret-dur, 0.42s);
  animation-timing-function: steps(var(--qmx-caret-frames, 4), end);
  animation-iteration-count: infinite;
}
.qmx-caret-companion[data-state="run"][data-has-run="0"] .qmx-caret-sprite {
  animation: qmx-caret-fallback-hop 0.28s ease-in-out infinite;
}
@keyframes qmx-caret-run-strip {
  from { background-position: 0px 0px; }
  to { background-position: calc(var(--qmx-caret-size, 32px) * var(--qmx-caret-frames, 4) * -1) 0px; }
}
@keyframes qmx-caret-fallback-hop {
  0%, 100% { transform: translateY(0) rotate(0deg); }
  50% { transform: translateY(-3px) rotate(5deg); }
}
@media (prefers-reduced-motion: reduce) {
  .qmx-caret-companion { transition: none !important; }
  .qmx-caret-companion .qmx-caret-sprite { animation: none !important; }
}

/* Theme Pack v2 Drawer UI */
.qmx-pack-section {
  padding: 12px;
  border-radius: 10px;
  background: var(--qmx-bg);
  border: 1px solid var(--qmx-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.qmx-pack-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.qmx-pack-card {
  width: 100%;
  text-align: left;
  padding: 11px 12px;
  border-radius: 9px;
  border: 1.5px solid var(--qmx-border);
  background: var(--qmx-bg-elevated);
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.16s, box-shadow 0.16s, transform 0.14s;
}
.qmx-pack-card:hover {
  border-color: var(--qmx-border-strong);
}
.qmx-pack-card.is-active {
  border-color: var(--qmx-accent);
  box-shadow: 0 0 0 2px var(--qmx-accent-soft);
}
.qmx-pack-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.qmx-pack-prism-strip {
  display: flex;
  align-items: center;
  gap: 4px;
}
.qmx-pack-dot {
  width: 11px;
  height: 11px;
  border-radius: 50%;
  border: 1px solid rgba(128, 128, 128, 0.25);
  flex-shrink: 0;
}
.qmx-pack-tags {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.qmx-pack-tag {
  font-family: var(--qmx-font-mono);
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--qmx-bg-surface);
  color: var(--qmx-ink-muted);
  border: 1px solid var(--qmx-border);
}
.qmx-pack-tag.is-accent {
  background: var(--qmx-accent-soft);
  color: var(--qmx-accent);
  border-color: transparent;
  font-weight: 600;
}
.qmx-pack-title {
  font-size: 13.5px;
  font-weight: 700;
  color: var(--qmx-ink);
}
.qmx-pack-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--qmx-ink-muted);
}
.qmx-pack-controls {
  padding: 10px 11px;
  border-radius: 8px;
  background: var(--qmx-bg-surface);
  border: 1px solid var(--qmx-border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.qmx-pack-variant-seg {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
}
.qmx-pack-variant-btn {
  padding: 7px 10px;
  border-radius: 7px;
  border: 1.5px solid var(--qmx-border);
  background: var(--qmx-bg-elevated);
  color: var(--qmx-ink-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  transition: border-color 0.15s, color 0.15s, background-color 0.15s;
}
.qmx-pack-variant-btn small {
  font-size: 10.5px;
  font-weight: 400;
  color: var(--qmx-ink-faint);
}
.qmx-pack-variant-btn.is-active {
  border-color: var(--qmx-accent);
  background: var(--qmx-accent-soft);
  color: var(--qmx-ink);
}
.qmx-pack-toggles {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.qmx-pack-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--qmx-ink-muted);
  cursor: pointer;
}
.qmx-pack-assets {
  border-top: 1px dashed var(--qmx-border);
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.qmx-pack-asset-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 6px;
  background: var(--qmx-bg-elevated);
  border: 1px solid var(--qmx-border);
}
.qmx-pack-asset-info {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.qmx-pack-asset-info strong {
  font-size: 12px;
  font-weight: 600;
  color: var(--qmx-ink);
}
.qmx-pack-asset-info small {
  font-size: 11px;
  color: var(--qmx-ink-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.qmx-pack-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}
`;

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

/** Convert optional rgba(r, g, b, a) paperBg into a solid rgb(r, g, b) base so user opacity slider controls alpha cleanly. */
function toSolidBaseColor(color: string): string {
  const m = color.trim().match(/^rgba\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*[\d.]+\s*\)$/i);
  if (m) return `rgb(${m[1]}, ${m[2]}, ${m[3]})`;
  return color.trim();
}

const themesModule: QmxModule = {
  manifest: {
    id: 'themes',
    name: '主题、背景与字体',
    version: '2.5.0',
    author: 'Qmarkdownx Core',
    description:
      '内置 Theme Pack v2.5 声明式主题框架（JSON 驱动双态配色、语义高亮、4 套条框纹理预设、4 套点击粒子与像素伴行小人，支持文件夹/.zip 离线导入与零核心入侵卸载）。',
    category: 'appearance',
    weightHint: '零依赖 · 主题包按需懒加载'
  },
  setup(ctx) {
    const saved = ctx.storage.get<Partial<SavedState>>('state', {});
    let initialDarkIntent = false;
    try {
      initialDarkIntent = sessionStorage.getItem('qmx:initial-dark-intent') === '1';
    } catch {
      // ignore
    }
    const sysPrefersDark =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const defaultThemeId = initialDarkIntent || sysPrefersDark ? 'ink-night' : 'paper';

    const st: SavedState = {
      themeId: saved.themeId || defaultThemeId,
      fontPreset: saved.fontPreset || 'maple',
      monoPreset: saved.monoPreset || 'maple',
      customFont: saved.customFont || '',
      fontSize: saved.fontSize ?? 16,
      lineHeight: saved.lineHeight ?? 1.78,
      maxWidth: saved.maxWidth ?? 760,
      customCss: saved.customCss || '',
      customThemes: saved.customThemes || [],
      bg: { ...DEFAULT_BG, ...(saved.bg || {}) },
      pack: { ...DEFAULT_PACK_PREFS, ...(saved.pack || {}) }
    };
    if (st.fontPreset === 'mono') st.fontPreset = 'jetbrains';

    ctx.injectStyle(THEME_PACK_FRAMEWORK_CSS);

    const styleEl = document.createElement('style');
    styleEl.setAttribute('data-qmx-theme-css', '1');
    document.head.appendChild(styleEl);

    let disposed = false;
    let applySeq = 0;
    let activeRuntime: ResolvedPackRuntime | null = null;
    let activeObjectUrls: string[] = [];
    const activePackCustomVars = new Set<string>();
    let builtinCatalog: BuiltinPackCatalogEntry[] = [];
    let storedPacks: StoredThemePackRecord[] = [];
    let catalogLoaded = false;
    let sweepTimer: number | undefined;
    let sidebarStickerEl: HTMLElement | null = null;
    let emptyStickerEl: HTMLElement | null = null;
    let caretSyncHook: (() => void) | null = null;
    let splashHostEl: HTMLElement | null = null;

    const spawnClickSplash = (clientX: number, clientY: number) => {
      if (disposed || !st.pack.activePackId || !st.pack.enableClickSplash) return;
      const spec = activeRuntime?.clickSplash;
      if (!spec) return;
      if (document.documentElement.classList.contains('qmx-is-portal')) return;
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }

      if (!splashHostEl || !splashHostEl.isConnected) {
        splashHostEl = document.createElement('div');
        splashHostEl.className = 'qmx-click-splash-host';
        splashHostEl.setAttribute('data-qmx-click-splash', '1');
        splashHostEl.setAttribute('aria-hidden', 'true');
        document.body.appendChild(splashHostEl);
      }

      // Cap concurrent bursts to avoid DOM buildup on rapid clicking
      while (splashHostEl.childElementCount >= 5) {
        splashHostEl.firstElementChild?.remove();
      }

      const palette =
        spec.colors && spec.colors.length
          ? spec.colors
          : ['#D6384B', '#9E1428', '#F2526B', '#730A1A', '#E8B858'];

      const burst = document.createElement('div');
      burst.className = 'qmx-splash-burst';
      burst.style.left = `${clientX}px`;
      burst.style.top = `${clientY}px`;

      const style = spec.style || 'wine';

      // 1. Primary ripple ring
      const ring = document.createElement('span');
      ring.className = 'qmx-splash-ring';
      ring.style.setProperty('--splash-ring', palette[0]);
      burst.appendChild(ring);
      if (typeof ring.animate === 'function') {
        ring.animate(
          [
            { transform: 'scale(0.35)', opacity: style === 'ink' ? 0.56 : 0.72 },
            { transform: style === 'ink' ? 'scale(2.55)' : 'scale(2.15)', opacity: 0 }
          ],
          { duration: style === 'ink' ? 520 : 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
        );
      }

      // 2. Preset-driven radial particles (wine / sparkle / petal / ink)
      const dropCount = style === 'petal' ? 7 : style === 'sparkle' ? 8 : 9;
      for (let i = 0; i < dropCount; i++) {
        const drop = document.createElement('span');
        drop.className = `qmx-splash-drop${style !== 'wine' ? ` is-${style}` : ''}`;
        const angle = (Math.PI * 2 * i) / dropCount + (Math.random() - 0.5) * 0.55;
        const dist = (style === 'petal' ? 18 : 16) + Math.random() * 28;
        const dx = Math.cos(angle) * dist;
        const dy = Math.sin(angle) * dist;
        const gravityDrop = style === 'sparkle' ? 0 : style === 'petal' ? 18 + Math.random() * 16 : 8 + Math.random() * 14;
        const size =
          style === 'sparkle'
            ? 5.5 + Math.random() * 3.5
            : style === 'petal'
              ? 6.2 + Math.random() * 2.8
              : i % 3 === 0
                ? 5.8 + Math.random() * 1.8
                : 3.0 + Math.random() * 2.4;
        const color = palette[i % palette.length];
        const rotDeg = style === 'sparkle' ? Math.round(Math.random() * 45) : (angle * 180) / Math.PI + 135;

        drop.style.width = `${size.toFixed(1)}px`;
        drop.style.height = `${(size * (style === 'petal' ? 0.62 : style === 'sparkle' ? 1 : 1.18)).toFixed(1)}px`;
        drop.style.marginLeft = `${(-size / 2).toFixed(1)}px`;
        drop.style.marginTop = `${(-size / 2).toFixed(1)}px`;
        drop.style.background =
          style === 'wine'
            ? `radial-gradient(circle at 32% 30%, color-mix(in srgb, ${color} 68%, #fff), ${color} 72%)`
            : color;
        burst.appendChild(drop);

        if (typeof drop.animate === 'function') {
          const midRot = style === 'petal' ? rotDeg + 38 : style === 'sparkle' ? rotDeg + 45 : rotDeg;
          const endRot = style === 'petal' ? rotDeg + 95 : style === 'sparkle' ? rotDeg + 90 : rotDeg + 12;
          const swayX = style === 'petal' ? (i % 2 === 0 ? 10 : -10) : 0;
          drop.animate(
            [
              { transform: `translate3d(0, 0, 0) rotate(${rotDeg}deg) scale(0.45)`, opacity: 0.94 },
              {
                transform: `translate3d(${(dx * 0.82).toFixed(1)}px, ${(dy * 0.82).toFixed(1)}px, 0) rotate(${midRot}deg) scale(1.05)`,
                opacity: 0.88,
                offset: 0.45
              },
              {
                transform: `translate3d(${(dx + swayX).toFixed(1)}px, ${(dy + gravityDrop).toFixed(1)}px, 0) rotate(${endRot}deg) scale(${style === 'petal' ? '0.68' : '0.28'})`,
                opacity: 0
              }
            ],
            {
              duration: (style === 'petal' ? 540 : 420) + Math.round(Math.random() * 140),
              easing: 'cubic-bezier(0.18, 0.88, 0.32, 1)',
              fill: 'forwards'
            }
          );
        }
      }

      splashHostEl.appendChild(burst);
      window.setTimeout(() => burst.remove(), style === 'petal' ? 760 : 620);
    };

    const onPointerDownSplash = (e: PointerEvent) => {
      if (e.button !== 0) return;
      spawnClickSplash(e.clientX, e.clientY);
    };
    window.addEventListener('pointerdown', onPointerDownSplash, { passive: true });

    const getCaretCompanionState = () => ({
      enabled: Boolean(st.pack.activePackId && st.pack.showCaretCompanion && activeRuntime?.caretIdleUrl),
      idleUrl: activeRuntime?.caretIdleUrl || null,
      runUrl: activeRuntime?.caretRunUrl || null,
      runFrames: activeRuntime?.caretRunFrames || 4,
      size: activeRuntime?.caretSize || 32
    });

    const caretCompanionPlugin = ViewPlugin.fromClass(
      class {
        view: EditorView;
        wrap: HTMLElement;
        sprite: HTMLElement;
        stopTimer?: number;
        prevHead: number;
        onScrollBound: () => void;
        onResizeBound: () => void;

        constructor(view: EditorView) {
          this.view = view;
          this.prevHead = view.state.selection.main.head;
          this.wrap = document.createElement('div');
          this.wrap.className = 'qmx-caret-companion';
          this.wrap.setAttribute('data-qmx-caret-companion', '1');
          this.wrap.setAttribute('data-state', 'idle');
          this.wrap.setAttribute('data-dir', 'right');
          this.wrap.setAttribute('data-has-run', '0');
          this.wrap.setAttribute('aria-hidden', 'true');

          this.sprite = document.createElement('div');
          this.sprite.className = 'qmx-caret-sprite';
          this.wrap.appendChild(this.sprite);
          view.dom.appendChild(this.wrap);

          this.onScrollBound = () => this.scheduleMeasure(true);
          this.onResizeBound = () => this.scheduleMeasure(true);
          view.scrollDOM.addEventListener('scroll', this.onScrollBound, { passive: true });
          window.addEventListener('resize', this.onResizeBound, { passive: true });

          caretSyncHook = () => {
            this.applyAssets();
            this.scheduleMeasure(true);
          };
          this.applyAssets();
          this.scheduleMeasure(true);
        }

        applyAssets() {
          const cfg = getCaretCompanionState();
          if (!cfg.enabled || !cfg.idleUrl) {
            this.wrap.classList.remove('is-visible');
            this.wrap.setAttribute('data-state', 'idle');
            return;
          }
          const safeIdle = escapeCssUrl(cfg.idleUrl);
          this.wrap.style.setProperty('--qmx-caret-size', `${cfg.size}px`);
          this.wrap.style.setProperty('--qmx-caret-frames', String(cfg.runFrames));
          this.wrap.style.setProperty('--qmx-caret-dur', `${Math.max(0.28, cfg.runFrames * 0.062).toFixed(3)}s`);
          this.wrap.style.setProperty('--qmx-caret-idle', `url("${safeIdle}")`);
          if (cfg.runUrl) {
            this.wrap.style.setProperty('--qmx-caret-run', `url("${escapeCssUrl(cfg.runUrl)}")`);
            this.wrap.setAttribute('data-has-run', '1');
          } else {
            this.wrap.style.removeProperty('--qmx-caret-run');
            this.wrap.setAttribute('data-has-run', '0');
          }
        }

        triggerRun(dir: 'right' | 'left') {
          this.wrap.setAttribute('data-dir', dir);
          this.wrap.setAttribute('data-state', 'run');
          if (this.stopTimer) window.clearTimeout(this.stopTimer);
          this.stopTimer = window.setTimeout(() => {
            this.wrap.setAttribute('data-state', 'idle');
            this.wrap.setAttribute('data-dir', 'right');
          }, 340);
        }

        scheduleMeasure(snapScroll: boolean) {
          const cfg = getCaretCompanionState();
          if (!cfg.enabled || !cfg.idleUrl) {
            this.wrap.classList.remove('is-visible');
            return;
          }
          const viewName = ctx.getActiveView();
          if (viewName !== 'live' && viewName !== 'source') {
            this.wrap.classList.remove('is-visible');
            return;
          }
          this.view.requestMeasure({
            key: 'qmx-caret-companion',
            read: (view) => {
              const head = view.state.selection.main.head;
              const coords = view.coordsAtPos(head);
              if (!coords) return null;
              const hostRect = view.dom.getBoundingClientRect();
              const scrollRect = view.scrollDOM.getBoundingClientRect();
              if (coords.bottom < scrollRect.top + 4 || coords.top > scrollRect.bottom - 4) {
                return null;
              }
              const line = view.state.doc.lineAt(head);
              const isMidline = head < line.to;
              const size = cfg.size;
              let left = coords.right - hostRect.left + 4;
              const maxLeft = Math.max(8, hostRect.width - size - 8);
              if (left > maxLeft) left = maxLeft;
              const top = coords.bottom - hostRect.top - size + 3 - (isMidline ? 4 : 0);
              return { left, top, isMidline };
            },
            write: (pos) => {
              if (!pos) {
                this.wrap.classList.remove('is-visible');
                return;
              }
              this.wrap.classList.toggle('is-scroll-snap', snapScroll);
              this.wrap.classList.toggle('is-midline', pos.isMidline);
              this.wrap.style.transform = `translate3d(${Math.round(pos.left)}px, ${Math.round(pos.top)}px, 0)`;
              this.wrap.classList.add('is-visible');
            }
          });
        }

        update(u: ViewUpdate) {
          const cfg = getCaretCompanionState();
          if (!cfg.enabled || !cfg.idleUrl) {
            this.wrap.classList.remove('is-visible');
            this.prevHead = u.state.selection.main.head;
            return;
          }
          const head = u.state.selection.main.head;
          if (u.docChanged) {
            const dir = head < this.prevHead ? 'left' : 'right';
            this.triggerRun(dir);
            this.scheduleMeasure(false);
          } else if (u.selectionSet || u.viewportChanged || u.geometryChanged || u.focusChanged) {
            this.scheduleMeasure(u.viewportChanged || u.geometryChanged);
          }
          this.prevHead = head;
        }

        destroy() {
          if (this.stopTimer) window.clearTimeout(this.stopTimer);
          this.view.scrollDOM.removeEventListener('scroll', this.onScrollBound);
          window.removeEventListener('resize', this.onResizeBound);
          this.wrap.remove();
          caretSyncHook = null;
        }
      }
    );
    ctx.registerEditorExtension(caretCompanionPlugin);

    const allThemes = () => [...BUILTIN_THEMES, ...(st.customThemes || [])];
    const currentSolidTheme = () => allThemes().find((t) => t.id === st.themeId) || BUILTIN_THEMES[0];

    const persist = () => {
      try {
        ctx.storage.set('state', st);
      } catch {
        ctx.toast('图片体积超出本地存储限额，建议改用图片 URL 或主题包导入（IndexedDB）');
      }
    };

    const revokeActiveObjectUrls = () => {
      for (const u of activeObjectUrls) {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      }
      activeObjectUrls = [];
    };

    const clearPackCustomVars = () => {
      const root = document.documentElement;
      for (const name of activePackCustomVars) {
        root.style.removeProperty(name);
      }
      activePackCustomVars.clear();
    };

    const clearStickers = () => {
      sidebarStickerEl?.remove();
      sidebarStickerEl = null;
      emptyStickerEl?.remove();
      emptyStickerEl = null;
    };

    const syncEmptyStickerVisibility = () => {
      if (!emptyStickerEl) return;
      const isEmpty = ctx.getMarkdown().trim().length === 0;
      emptyStickerEl.classList.toggle('is-visible', isEmpty);
    };

    const mountStickers = (runtime: ResolvedPackRuntime | null) => {
      clearStickers();
      if (!runtime || !runtime.stickerUrl || !st.pack.showSticker) return;

      const placement = runtime.stickerPlacement;
      const url = runtime.stickerUrl;
      const alt = runtime.stickerAlt;

      if (placement === 'sidebar' || placement === 'both') {
        const sidebar = document.getElementById('qmx-sidebar');
        if (sidebar) {
          const wrap = document.createElement('div');
          wrap.className = 'qmx-pack-sticker-sidebar';
          wrap.setAttribute('data-qmx-pack-sticker', 'sidebar');
          wrap.setAttribute('aria-hidden', 'true');
          const img = document.createElement('img');
          img.alt = alt;
          img.decoding = 'async';
          img.onerror = () => {
            wrap.remove();
            if (sidebarStickerEl === wrap) sidebarStickerEl = null;
          };
          img.src = url;
          wrap.appendChild(img);
          sidebar.appendChild(wrap);
          sidebarStickerEl = wrap;
        }
      }

      if (placement === 'empty' || placement === 'both') {
        const editorHost = document.getElementById('qmx-editor-host');
        if (editorHost) {
          const wrap = document.createElement('div');
          wrap.className = 'qmx-pack-sticker-empty';
          wrap.setAttribute('data-qmx-pack-sticker', 'empty');
          wrap.setAttribute('aria-hidden', 'true');
          const img = document.createElement('img');
          img.alt = alt;
          img.decoding = 'async';
          img.onerror = () => {
            wrap.remove();
            if (emptyStickerEl === wrap) emptyStickerEl = null;
          };
          img.src = url;
          wrap.appendChild(img);
          editorHost.appendChild(wrap);
          emptyStickerEl = wrap;
          syncEmptyStickerVisibility();
        }
      }
    };

    const triggerPrismSweep = () => {
      if (disposed || !st.pack.activePackId || !st.pack.enableEffects) return;
      if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      const root = document.documentElement;
      if (root.classList.contains('qmx-is-portal')) return;
      if (sweepTimer) window.clearTimeout(sweepTimer);
      root.removeAttribute('data-qmx-prism-sweep');
      void root.offsetWidth; // restart CSS animation cleanly
      root.setAttribute('data-qmx-prism-sweep', '1');
      sweepTimer = window.setTimeout(() => {
        root.removeAttribute('data-qmx-prism-sweep');
      }, 1150);
    };

    const applyTypography = (themeFontBody?: string, themeFontHeading?: string) => {
      const root = document.documentElement;
      const bodyFont =
        st.fontPreset === 'custom' && st.customFont.trim()
          ? `${st.customFont.trim()}, ${CJK_FALLBACK}`
          : st.fontPreset === 'sans' && themeFontBody
            ? themeFontBody
            : BODY_FONTS[st.fontPreset]?.stack || BODY_FONTS.maple.stack;

      const monoFont = MONO_FONTS[st.monoPreset]?.stack || MONO_FONTS.maple.stack;

      root.style.setProperty('--qmx-font-body', bodyFont);
      root.style.setProperty(
        '--qmx-font-heading',
        themeFontHeading
          ? themeFontHeading
          : st.fontPreset === 'serif' || (st.fontPreset === 'sans' && themeFontBody)
            ? bodyFont
            : `${CJK_FALLBACK}`
      );
      root.style.setProperty('--qmx-font-mono', monoFont);
      root.style.setProperty('--qmx-font-size', `${st.fontSize}px`);
      root.style.setProperty('--qmx-line-height', String(st.lineHeight));
      root.style.setProperty('--qmx-max-width', `${st.maxWidth}px`);
    };

    const applySolidBackground = () => {
      const root = document.documentElement;
      root.removeAttribute('data-qmx-paper-custom');
      root.style.removeProperty('--qmx-paper-base');
      root.style.removeProperty('--qmx-paper-blur');
      root.style.removeProperty('--qmx-bg-position');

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
        const pOp = st.bg.paperOpacity ?? 0.84;
        root.style.setProperty('--qmx-paper-opacity', String(pOp));
        if (pOp <= 0.01) {
          root.setAttribute('data-qmx-paper-clear', '1');
        } else {
          root.removeAttribute('data-qmx-paper-clear');
        }
      } else {
        root.removeAttribute('data-qmx-has-bg');
        root.removeAttribute('data-qmx-paper-card');
        root.removeAttribute('data-qmx-paper-clear');
        root.style.setProperty('--qmx-bg-image', 'none');
        root.style.setProperty('--qmx-bg-wash', '1');
        root.style.setProperty('--qmx-bg-blur', '0px');
        root.style.removeProperty('--qmx-paper-opacity');
      }
    };

    const applyTokens = (tokens: Record<string, string>) => {
      const root = document.documentElement;
      clearPackCustomVars();
      // Reset core syntax override tokens to let defaults take over unless specified
      for (const cssVar of Object.values(TOKEN_CSS_MAP)) {
        root.style.removeProperty(cssVar);
      }
      for (const [k, val] of Object.entries(tokens)) {
        if (!val) continue;
        const mapped = TOKEN_CSS_MAP[k];
        if (mapped) {
          root.style.setProperty(mapped, val);
        } else if (k.startsWith('--')) {
          root.style.setProperty(k, val);
          activePackCustomVars.add(k);
        }
      }
    };

    const applySolidTheme = () => {
      const th = currentSolidTheme();
      const root = document.documentElement;
      revokeActiveObjectUrls();
      activeRuntime = null;
      clearStickers();

      root.removeAttribute('data-qmx-theme-pack');
      root.removeAttribute('data-qmx-theme-variant');
      root.removeAttribute('data-qmx-pack-effects');
      root.removeAttribute('data-qmx-pack-ornaments');
      root.removeAttribute('data-qmx-ornament-preset');
      root.removeAttribute('data-qmx-pack-cursor');
      root.removeAttribute('data-qmx-prism-sweep');
      root.style.removeProperty('--qmx-pack-cursor');
      root.style.removeProperty('--qmx-pack-cursor-pointer');

      root.setAttribute('data-qmx-dark', th.isDark ? '1' : '0');
      applyTokens(th.tokens);
      applyTypography(th.fontBody);
      applySolidBackground();

      styleEl.textContent = [th.extraCss || '', st.customCss || ''].filter(Boolean).join('\n\n');
      caretSyncHook?.();
      persist();
      ctx.emit('theme:change', { isDark: th.isDark, themeId: th.id });
    };

    const applyPackRuntime = (runtime: ResolvedPackRuntime, seedBgDefaults: boolean) => {
      const root = document.documentElement;
      const { pack, variant, variantKey } = runtime;

      revokeActiveObjectUrls();
      activeObjectUrls = [...runtime.objectUrls];
      activeRuntime = runtime;

      st.pack.variant = variantKey;

      root.setAttribute('data-qmx-theme-pack', pack.manifest.id);
      root.setAttribute('data-qmx-theme-variant', variantKey);
      root.setAttribute('data-qmx-dark', variant.isDark ? '1' : '0');
      root.setAttribute('data-qmx-pack-effects', st.pack.enableEffects ? '1' : '0');
      root.setAttribute('data-qmx-pack-ornaments', st.pack.showOrnaments ? '1' : '0');
      root.setAttribute('data-qmx-ornament-preset', runtime.ornamentPreset);

      applyTokens(variant.tokens);
      applyTypography(variant.fontBody, variant.fontHeading);

      // Background composition: pack wallpaper / fallback aura vs explicit user background override
      if (st.pack.bgOverride) {
        applySolidBackground();
      } else {
        const bgSpec = variant.bg;
        if (seedBgDefaults) {
          st.bg.wash = bgSpec?.wash ?? (variant.isDark ? 0.84 : 0.88);
          st.bg.blur = bgSpec?.blur ?? 0;
          st.bg.fit = bgSpec?.fit ?? 'cover';
          st.bg.paperCard = bgSpec?.paperCard ?? true;
          st.bg.paperOpacity = bgSpec?.paperOpacity ?? (variant.isDark ? 0.84 : 0.88);
        }
        const hasWallpaper = Boolean(runtime.wallpaperUrl);
        const hasFallback = Boolean(bgSpec?.fallbackImage);
        if (hasWallpaper || hasFallback) {
          const bgImg = hasWallpaper ? `url("${escapeCssUrl(runtime.wallpaperUrl!)}")` : bgSpec!.fallbackImage!;
          const fit = st.bg.fit || bgSpec?.fit || 'cover';
          root.setAttribute('data-qmx-has-bg', '1');
          root.setAttribute('data-qmx-paper-card', st.bg.paperCard ? '1' : '0');
          root.style.setProperty('--qmx-bg-image', bgImg);
          root.style.setProperty('--qmx-bg-wash', String(st.bg.wash));
          root.style.setProperty('--qmx-bg-blur', `${hasWallpaper ? st.bg.blur : 0}px`);
          root.style.setProperty('--qmx-bg-size', fit === 'tile' ? 'auto' : fit);
          root.style.setProperty('--qmx-bg-repeat', fit === 'tile' ? 'repeat' : 'no-repeat');
          root.style.setProperty('--qmx-bg-position', bgSpec?.position || (hasWallpaper ? 'right center' : 'center center'));
          const pOp = st.bg.paperOpacity ?? 0.84;
          root.style.setProperty('--qmx-paper-opacity', String(pOp));
          root.style.setProperty('--qmx-paper-blur', `${pOp <= 0.01 ? 0 : (bgSpec?.paperBlur ?? 8)}px`);
          if (pOp <= 0.01) {
            root.setAttribute('data-qmx-paper-clear', '1');
          } else {
            root.removeAttribute('data-qmx-paper-clear');
          }
          if (bgSpec?.paperBg) {
            root.setAttribute('data-qmx-paper-custom', '1');
            root.style.setProperty('--qmx-paper-base', toSolidBaseColor(bgSpec.paperBg));
          } else {
            root.removeAttribute('data-qmx-paper-custom');
            root.style.removeProperty('--qmx-paper-base');
          }
        } else {
          root.removeAttribute('data-qmx-has-bg');
          root.removeAttribute('data-qmx-paper-card');
          root.removeAttribute('data-qmx-paper-custom');
          root.removeAttribute('data-qmx-paper-clear');
          root.style.removeProperty('--qmx-paper-base');
          root.style.removeProperty('--qmx-paper-opacity');
          root.style.removeProperty('--qmx-paper-blur');
          root.style.removeProperty('--qmx-bg-position');
          root.style.setProperty('--qmx-bg-image', 'none');
          root.style.setProperty('--qmx-bg-wash', '1');
          root.style.setProperty('--qmx-bg-blur', '0px');
        }
      }

      // Optional Custom Cursor (strictly degrades cleanly if absent)
      if (runtime.cursorUrl && st.pack.useCursor) {
        const [hx, hy] = runtime.cursorHotspot;
        const safeUrl = escapeCssUrl(runtime.cursorUrl);
        root.setAttribute('data-qmx-pack-cursor', '1');
        root.style.setProperty('--qmx-pack-cursor', `url("${safeUrl}") ${hx} ${hy}, auto`);
        root.style.setProperty('--qmx-pack-cursor-pointer', `url("${safeUrl}") ${hx} ${hy}, pointer`);
      } else {
        root.removeAttribute('data-qmx-pack-cursor');
        root.style.removeProperty('--qmx-pack-cursor');
        root.style.removeProperty('--qmx-pack-cursor-pointer');
      }

      // Optional Non-Overlapping Corner Sticker & Caret Companion sync
      mountStickers(runtime);
      caretSyncHook?.();

      styleEl.textContent = [runtime.compiledCss, runtime.cssText, st.customCss || ''].filter(Boolean).join('\n\n');
      persist();
      ctx.emit('theme:change', { isDark: variant.isDark, themeId: `${pack.manifest.id}:${variantKey}` });
    };

    const apply = async (opts?: { seedBgDefaults?: boolean; sweep?: boolean }) => {
      const seq = ++applySeq;
      if (!st.pack.activePackId) {
        applySolidTheme();
        return;
      }

      const pack = await loadThemePackById(st.pack.activePackId);
      if (disposed || seq !== applySeq) return;
      if (!pack) {
        // Pack disappeared (e.g. cleared IDB): fall back silently to classic solid theme
        st.pack.activePackId = null;
        applySolidTheme();
        return;
      }

      const runtime = await resolvePackRuntime(pack, st.pack.variant);
      if (disposed || seq !== applySeq) {
        for (const u of runtime.objectUrls) {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // ignore
          }
        }
        return;
      }

      applyPackRuntime(runtime, Boolean(opts?.seedBgDefaults));
      if (opts?.sweep) triggerPrismSweep();
      if (panelOpen) renderPanel();
    };

    /** Synchronous light re-apply when dragging sliders/toggles on already-loaded pack */
    const applyFast = () => {
      if (st.pack.activePackId && activeRuntime && activeRuntime.pack.manifest.id === st.pack.activePackId) {
        const cloned: ResolvedPackRuntime = { ...activeRuntime, objectUrls: [...activeObjectUrls] };
        // Keep current object URLs alive without revoking & recreating them during slider drag
        const savedUrls = activeObjectUrls;
        activeObjectUrls = [];
        applyPackRuntime(cloned, false);
        activeObjectUrls = savedUrls;
        return;
      }
      void apply();
    };

    const refreshCatalog = async () => {
      const [builtins, stored] = await Promise.all([fetchBuiltinPackCatalog(), listStoredPacks()]);
      if (disposed) return;
      builtinCatalog = builtins;
      storedPacks = stored;
      catalogLoaded = true;
      if (panelOpen) renderPanel();
    };

    // Initial boot: only loads active pack if user explicitly chose one (0 bytes for unselected packs!)
    void apply();

    // Events for zero-intrusion prism sweep, mode change & empty-doc sticker visibility
    ctx.on('doc:save', () => triggerPrismSweep());
    ctx.on('doc:change', () => syncEmptyStickerVisibility());
    ctx.on('doc:load', () => syncEmptyStickerVisibility());
    ctx.on('mode:change', () => caretSyncHook?.());

    // Observe Focus Mode toggle via #app data-quiet / status button without touching core/focus code
    const appEl = document.getElementById('app');
    const quietObserver = appEl
      ? new MutationObserver((mutations) => {
          for (const m of mutations) {
            if (m.attributeName === 'data-quiet') {
              triggerPrismSweep();
              break;
            }
          }
        })
      : null;
    if (appEl && quietObserver) {
      quietObserver.observe(appEl, { attributes: true, attributeFilter: ['data-quiet'] });
    }
    const onStatusClick = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.qmx-status-toggle')) {
        triggerPrismSweep();
      }
    };
    document.getElementById('slot-statusRight')?.addEventListener('click', onStatusClick);

    // Drawer overlay managed solely by this module
    const overlay = document.createElement('div');
    overlay.innerHTML = `
      <div class="qmx-drawer-backdrop" data-td-bg></div>
      <aside class="qmx-drawer" data-td-panel aria-label="主题、背景与字体定制">
        <div class="qmx-drawer-head">
          <div>
            <h2>主题、背景与字体</h2>
            <div class="qmx-drawer-sub">支持角色主题包、纯色叠图与开源字体定制</div>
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
      if (open) {
        renderPanel();
        if (!catalogLoaded) {
          void refreshCatalog();
        } else {
          void listStoredPacks().then((s) => {
            if (disposed) return;
            storedPacks = s;
            if (panelOpen) renderPanel();
          });
        }
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && panelOpen) setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    bg.addEventListener('click', () => setOpen(false));
    overlay.querySelector('[data-td-close]')?.addEventListener('click', () => setOpen(false));

    const activatePack = async (packId: string, variant?: ThemeVariantKey) => {
      const pack = await loadThemePackById(packId);
      if (!pack) {
        ctx.toast(`无法加载主题包：${packId}`);
        return;
      }
      st.pack.activePackId = pack.manifest.id;
      st.pack.variant = variant || pack.manifest.defaultVariant;
      st.pack.bgOverride = false;
      await apply({ seedBgDefaults: true, sweep: true });
      if (panelOpen) renderPanel();
    };

    const getMergedPackEntries = (): Array<{
      id: string;
      name: string;
      author?: string;
      description: string;
      tags: string[];
      defaultVariant: ThemeVariantKey;
      previewSwatches: string[];
      isImported: boolean;
      overridesBuiltin: boolean;
    }> => {
      const storedMap = new Map(storedPacks.map((p) => [p.id, p]));
      const builtinIds = new Set(builtinCatalog.map((b) => b.id));
      const items: Array<{
        id: string;
        name: string;
        author?: string;
        description: string;
        tags: string[];
        defaultVariant: ThemeVariantKey;
        previewSwatches: string[];
        isImported: boolean;
        overridesBuiltin: boolean;
      }> = [];

      for (const b of builtinCatalog) {
        const ov = storedMap.get(b.id);
        if (ov) {
          items.push({
            id: ov.id,
            name: ov.manifest.name,
            author: ov.manifest.author,
            description: ov.manifest.description,
            tags: [...(ov.manifest.tags || []), '本地覆写'],
            defaultVariant: ov.manifest.defaultVariant,
            previewSwatches: ov.manifest.previewSwatches || b.previewSwatches,
            isImported: true,
            overridesBuiltin: true
          });
        } else {
          items.push({
            id: b.id,
            name: b.name,
            author: b.author,
            description: b.description,
            tags: b.tags || ['内置包'],
            defaultVariant: b.defaultVariant,
            previewSwatches: b.previewSwatches,
            isImported: false,
            overridesBuiltin: false
          });
        }
      }

      for (const s of storedPacks) {
        if (builtinIds.has(s.id)) continue;
        items.push({
          id: s.id,
          name: s.manifest.name,
          author: s.manifest.author,
          description: s.manifest.description,
          tags: [...(s.manifest.tags || []), '已导入'],
          defaultVariant: s.manifest.defaultVariant,
          previewSwatches: s.manifest.previewSwatches || [],
          isImported: true,
          overridesBuiltin: false
        });
      }
      return items;
    };

    const renderActivePackControls = (): string => {
      if (!st.pack.activePackId || !activeRuntime || activeRuntime.pack.manifest.id !== st.pack.activePackId) {
        return '';
      }
      const { pack, variantKey, wallpaperSource, stickerSource, cursorSource, caretSource, uiLabels } = activeRuntime;
      const manifest = pack.manifest;
      const darkV = manifest.variants.dark;
      const lightV = manifest.variants.light;
      const hasBothVariants = Boolean(darkV && lightV);
      const lblEffects = uiLabels.effectsToggle || '顶部流光细边与保存动效';
      const lblOrnaments = uiLabels.ornamentsToggle || '条框暗纹与角落细饰';
      const lblSplash = uiLabels.clickSplashToggle || '鼠标点击粒子特效';
      const lblSticker = uiLabels.stickerToggle || '显示角落透明挂件（侧栏左下 / 空文档）';
      const lblCaret = uiLabels.caretToggle || '光标伴行像素小人（停笔站立 · 打字往前跑）';
      const lblCursor = uiLabels.cursorToggle || '启用定制鼠标指针（编辑正文保留文本光标）';

      const wpStatus =
        wallpaperSource === 'override'
          ? '已挂载本地自定义壁纸'
          : wallpaperSource === 'pack'
            ? '主题包内置壁纸'
            : activeRuntime.variant.bg?.fallbackImage
              ? '未放图（纯 CSS 氛围晕染降级）'
              : '未配置（纯色降级）';
      const stStatus =
        stickerSource === 'override'
          ? '已挂载本地角落挂件'
          : stickerSource === 'pack'
            ? '主题包内置挂件'
            : '未配置（静默隐藏，零破图）';
      const curStatus =
        cursorSource === 'override'
          ? '已挂载本地 32×32 指针'
          : cursorSource === 'pack'
            ? '主题包内置指针'
            : '未配置（使用系统默认指针）';
      const caretStatus =
        caretSource === 'override'
          ? '已挂载本地光标小人'
          : caretSource === 'pack'
            ? '主题包内置（停笔站立 · 打字奔跑）'
            : '未配置（静默隐藏）';

      return `
        <div class="qmx-pack-controls" data-pack-controls>
          ${
            hasBothVariants
              ? `<div class="qmx-pack-variant-seg">
                  <button type="button" class="qmx-pack-variant-btn${variantKey === 'dark' ? ' is-active' : ''}" data-pack-variant="dark">
                    <span>暗色 · ${escapeHtml(darkV!.label)}</span>
                    <small>${escapeHtml(darkV!.subtitle || '推荐遮罩 84%')}</small>
                  </button>
                  <button type="button" class="qmx-pack-variant-btn${variantKey === 'light' ? ' is-active' : ''}" data-pack-variant="light">
                    <span>浅色 · ${escapeHtml(lightV!.label)}</span>
                    <small>${escapeHtml(lightV!.subtitle || '推荐遮罩 88%')}</small>
                  </button>
                </div>`
              : ''
          }

          <div class="qmx-pack-toggles">
            <div class="qmx-field" style="gap:4px;margin-bottom:2px;">
              <div class="qmx-field-row">
                <label style="font-size:12px;font-weight:600;color:var(--qmx-ink);">写字区纸面不透明度（0% 全透）</label>
                <span class="qmx-val-badge" data-vpcard-top>${Math.round((st.bg.paperOpacity ?? 0.84) * 100)}%</span>
              </div>
              <input type="range" class="qmx-range" data-rpcard-top min="0" max="1" step="0.02" value="${st.bg.paperOpacity ?? 0.84}" />
            </div>
            ${
              activeRuntime.hasTopBarEffect
                ? `<label class="qmx-pack-toggle-row">
                    <span>${escapeHtml(lblEffects)}</span>
                    <input type="checkbox" data-pack-effects ${st.pack.enableEffects ? 'checked' : ''} />
                  </label>`
                : ''
            }
            ${
              activeRuntime.hasOrnaments
                ? `<label class="qmx-pack-toggle-row">
                    <span>${escapeHtml(lblOrnaments)}</span>
                    <input type="checkbox" data-pack-ornaments ${st.pack.showOrnaments ? 'checked' : ''} />
                  </label>`
                : ''
            }
            ${
              activeRuntime.clickSplash
                ? `<label class="qmx-pack-toggle-row">
                    <span>${escapeHtml(lblSplash)}</span>
                    <input type="checkbox" data-pack-splash ${st.pack.enableClickSplash ? 'checked' : ''} />
                  </label>`
                : ''
            }
            <label class="qmx-pack-toggle-row">
              <span>${escapeHtml(lblSticker)}</span>
              <input type="checkbox" data-pack-sticker ${st.pack.showSticker ? 'checked' : ''} />
            </label>
            <label class="qmx-pack-toggle-row">
              <span>${escapeHtml(lblCaret)}</span>
              <input type="checkbox" data-pack-caret ${st.pack.showCaretCompanion ? 'checked' : ''} />
            </label>
            <label class="qmx-pack-toggle-row">
              <span>${escapeHtml(lblCursor)}</span>
              <input type="checkbox" data-pack-cursor ${st.pack.useCursor ? 'checked' : ''} />
            </label>
          </div>

          <div class="qmx-pack-assets">
            <div class="qmx-field-row">
              <span style="font-size:11.5px;font-weight:600;color:var(--qmx-ink-muted);">素材槽位（本地补图 · IndexedDB 离线保存）</span>
            </div>
            <div class="qmx-pack-asset-row">
              <div class="qmx-pack-asset-info">
                <strong>衬底壁纸（${variantKey === 'dark' ? '暗色版' : '浅色版'}）</strong>
                <small>${escapeHtml(wpStatus)}</small>
              </div>
              <div class="qmx-row-gap">
                <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-upload="wallpaper">选图</button>
                ${wallpaperSource === 'override' ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-clear="wallpaper">清除</button>' : ''}
              </div>
            </div>
            <div class="qmx-pack-asset-row">
              <div class="qmx-pack-asset-info">
                <strong>角落挂件（sticker.webp）</strong>
                <small>${escapeHtml(stStatus)}</small>
              </div>
              <div class="qmx-row-gap">
                <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-upload="sticker">选图</button>
                ${stickerSource === 'override' ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-clear="sticker">清除</button>' : ''}
              </div>
            </div>
            <div class="qmx-pack-asset-row">
              <div class="qmx-pack-asset-info">
                <strong>定制指针（cursor.png · 32×32）</strong>
                <small>${escapeHtml(curStatus)}</small>
              </div>
              <div class="qmx-row-gap">
                <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-upload="cursor">选图</button>
                ${cursorSource === 'override' ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-clear="cursor">清除</button>' : ''}
              </div>
            </div>
            <div class="qmx-pack-asset-row">
              <div class="qmx-pack-asset-info">
                <strong>光标伴行小人（caret-idle.webp）</strong>
                <small>${escapeHtml(caretStatus)}</small>
              </div>
              <div class="qmx-row-gap">
                <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-upload="caretIdle">选图</button>
                ${caretSource === 'override' ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-asset-clear="caretIdle">清除</button>' : ''}
              </div>
            </div>
          </div>

          <div class="qmx-pack-foot">
            <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-pack-export>导出 theme.json</button>
            ${
              pack.source === 'imported'
                ? '<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-pack-delete style="color:#c44536;">移除此导入包</button>'
                : `<span style="font-size:11px;color:var(--qmx-ink-faint);">${
                    activeRuntime.ornamentPreset !== 'none'
                      ? `细饰预设：${escapeHtml(activeRuntime.ornamentPreset)} · 零核心入侵`
                      : '按需懒加载 · 零核心入侵'
                  }</span>`
            }
          </div>
        </div>
      `;
    };

    const renderPanel = () => {
      const packEntries = getMergedPackEntries();
      const usingPack = Boolean(st.pack.activePackId);
      const packHasLiveBg =
        usingPack &&
        !st.pack.bgOverride &&
        Boolean(activeRuntime?.wallpaperUrl || activeRuntime?.variant.bg?.fallbackImage);

      const hasCustomImg = (!usingPack || st.pack.bgOverride) && st.bg.mode === 'custom' && Boolean(st.bg.src.trim());
      const hasPresetBg = (!usingPack || st.pack.bgOverride) && st.bg.mode === 'preset' && st.bg.presetId !== 'none';
      const hasAnyBg = hasCustomImg || hasPresetBg || packHasLiveBg;
      const showBlurSlider = hasCustomImg || (packHasLiveBg && Boolean(activeRuntime?.wallpaperUrl));

      body.innerHTML = `
        <div class="qmx-pack-section">
          <div class="qmx-field-row">
            <label>扩展主题包 (v2)</label>
            <div class="qmx-row-gap">
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-pack-imp-dir title="选择包含 theme.json 的本地文件夹">导入文件夹</button>
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-pack-imp-zip title="导入 .zip 主题包或 .json 主题清单">导入 .zip</button>
            </div>
          </div>

          <div class="qmx-pack-list" data-pack-list>
            ${
              packEntries.length
                ? packEntries
                    .map((p) => {
                      const active = st.pack.activePackId === p.id;
                      const dots = (p.previewSwatches || [])
                        .map((c) => `<span class="qmx-pack-dot" style="background:${escapeHtml(c)}"></span>`)
                        .join('');
                      const tags = p.tags
                        .slice(0, 3)
                        .map((t) => `<span class="qmx-pack-tag">${escapeHtml(t)}</span>`)
                        .join('');
                      return `
                        <button type="button" class="qmx-pack-card${active ? ' is-active' : ''}" data-pack-id="${escapeHtml(p.id)}">
                          <div class="qmx-pack-card-top">
                            <div class="qmx-pack-prism-strip">${dots}</div>
                            <div class="qmx-pack-tags">
                              ${active ? '<span class="qmx-pack-tag is-accent">已启用</span>' : ''}
                              ${tags}
                            </div>
                          </div>
                          <div class="qmx-pack-title">${escapeHtml(p.name)}</div>
                          <div class="qmx-pack-desc">${escapeHtml(p.description)}</div>
                        </button>
                      `;
                    })
                    .join('')
                : '<div style="font-size:12px;color:var(--qmx-ink-faint);padding:6px 2px;">正在加载主题包目录…</div>'
            }
          </div>

          ${renderActivePackControls()}
        </div>

        <div class="qmx-field">
          <div class="qmx-field-row">
            <label>纯色经典底盘（可与背景图组合）</label>
            <div class="qmx-row-gap">
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-exp>导出</button>
              <button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-imp>导入 JSON</button>
            </div>
          </div>
          <div class="qmx-theme-grid" data-grid></div>
        </div>

        <div class="qmx-field qmx-bg-panel">
          <div class="qmx-field-row">
            <label>背景图层与纯色融合</label>
            ${
              hasAnyBg
                ? `<button type="button" class="qmx-btn qmx-btn-outline qmx-btn-sm" data-bg-clear>${packHasLiveBg ? '隐藏包衬底' : '恢复纯色'}</button>`
                : '<span class="qmx-val-badge">当前纯色</span>'
            }
          </div>

          <div class="qmx-bg-preset-row" data-bg-presets>
            ${BG_PRESETS.map((p) => {
              const active =
                !packHasLiveBg &&
                ((p.id === 'none' && st.bg.mode === 'none') ||
                  (st.bg.mode === 'preset' && st.bg.presetId === p.id));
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
                    <input type="range" class="qmx-range" data-rwash min="0" max="1" step="0.02" value="${st.bg.wash}" />
                  </div>
                  ${
                    showBlurSlider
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
                  ${
                    st.bg.paperCard
                      ? `<div class="qmx-field">
                          <div class="qmx-field-row">
                            <label>写字纸面不透明度</label>
                            <span class="qmx-val-badge" data-vpcard>${Math.round((st.bg.paperOpacity ?? 0.84) * 100)}%</span>
                          </div>
                          <input type="range" class="qmx-range" data-rpcard min="0" max="1" step="0.02" value="${st.bg.paperOpacity ?? 0.84}" />
                        </div>`
                      : ''
                  }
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

      // Theme Pack v2 card clicks
      body.querySelectorAll<HTMLButtonElement>('[data-pack-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.packId;
          if (!id) return;
          void activatePack(id).then(() => {
            if (activeRuntime && activeRuntime.pack.manifest.id === id) {
              ctx.toast(`已启用主题包：${activeRuntime.pack.manifest.name}（${activeRuntime.variant.label}）`);
            }
          });
        });
      });

      // Import Theme Pack from local directory
      body.querySelector('[data-pack-imp-dir]')?.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.multiple = true;
        inp.setAttribute('webkitdirectory', '');
        inp.onchange = async () => {
          if (!inp.files?.length) return;
          try {
            const record = await importPackFromFolderFiles(inp.files);
            await refreshCatalog();
            await activatePack(record.id, record.manifest.defaultVariant);
            ctx.toast(`已导入主题包：${record.manifest.name}（已持久化到本地 IndexedDB）`);
          } catch (err) {
            ctx.toast(`导入主题目录失败：${(err as Error).message}`);
          }
        };
        inp.click();
      });

      // Import Theme Pack from .zip (or v2 .json)
      body.querySelector('[data-pack-imp-zip]')?.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file';
        inp.accept = '.zip,.json,application/zip,application/json';
        inp.onchange = async () => {
          const f = inp.files?.[0];
          if (!f) return;
          try {
            if (f.name.toLowerCase().endsWith('.json')) {
              const manifest = parseThemePackManifest(JSON.parse(await f.text()), f.name.replace(/\.json$/i, ''));
              const record: StoredThemePackRecord = {
                id: manifest.id,
                manifest,
                cssText: '',
                assets: {},
                updatedAt: new Date().toISOString()
              };
              await saveStoredPack(record);
              await refreshCatalog();
              await activatePack(record.id, record.manifest.defaultVariant);
              ctx.toast(`已导入主题清单：${manifest.name}`);
            } else {
              const record = await importPackFromZipFile(f);
              await refreshCatalog();
              await activatePack(record.id, record.manifest.defaultVariant);
              ctx.toast(`已解压并启用主题包：${record.manifest.name}`);
            }
          } catch (err) {
            ctx.toast(`导入主题包失败：${(err as Error).message}`);
          }
        };
        inp.click();
      });

      // Active pack variant switching
      body.querySelectorAll<HTMLButtonElement>('[data-pack-variant]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const v = btn.dataset.packVariant === 'light' ? 'light' : 'dark';
          if (st.pack.variant === v && !st.pack.bgOverride) return;
          st.pack.variant = v;
          st.pack.bgOverride = false;
          void apply({ seedBgDefaults: true, sweep: true }).then(() => {
            if (activeRuntime) {
              ctx.toast(`已切换至：${activeRuntime.variant.label}`);
            }
          });
        });
      });

      // Active pack feature toggles
      body.querySelector<HTMLInputElement>('[data-pack-effects]')?.addEventListener('change', (e) => {
        st.pack.enableEffects = (e.target as HTMLInputElement).checked;
        applyFast();
        if (st.pack.enableEffects) triggerPrismSweep();
      });
      body.querySelector<HTMLInputElement>('[data-pack-ornaments]')?.addEventListener('change', (e) => {
        st.pack.showOrnaments = (e.target as HTMLInputElement).checked;
        applyFast();
      });
      body.querySelector<HTMLInputElement>('[data-pack-splash]')?.addEventListener('change', (e) => {
        st.pack.enableClickSplash = (e.target as HTMLInputElement).checked;
        persist();
      });
      body.querySelector<HTMLInputElement>('[data-pack-sticker]')?.addEventListener('change', (e) => {
        st.pack.showSticker = (e.target as HTMLInputElement).checked;
        applyFast();
      });
      body.querySelector<HTMLInputElement>('[data-pack-caret]')?.addEventListener('change', (e) => {
        st.pack.showCaretCompanion = (e.target as HTMLInputElement).checked;
        applyFast();
      });
      body.querySelector<HTMLInputElement>('[data-pack-cursor]')?.addEventListener('change', (e) => {
        st.pack.useCursor = (e.target as HTMLInputElement).checked;
        applyFast();
      });

      // Per-pack local asset slot upload / clear (IndexedDB persisted)
      body.querySelectorAll<HTMLButtonElement>('[data-asset-upload]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.assetUpload as PackAssetSlot;
          const packId = st.pack.activePackId;
          if (!packId) return;
          const inp = document.createElement('input');
          inp.type = 'file';
          inp.accept = slot === 'cursor' ? 'image/png,image/webp' : 'image/webp,image/png,image/jpeg,image/avif';
          inp.onchange = async () => {
            const f = inp.files?.[0];
            if (!f) return;
            if (f.size > 15 * 1024 * 1024) {
              ctx.toast('单张素材请控制在 15 MB 以内（推荐使用 WebP 压缩）');
              return;
            }
            const slotKey = slot === 'wallpaper' ? `wallpaper-${st.pack.variant}` : slot;
            try {
              await setAssetOverride(packId, slotKey, f, f.name);
              if (slot === 'wallpaper') st.pack.bgOverride = false;
              await apply();
              ctx.toast(
                slot === 'wallpaper'
                  ? `已挂载${st.pack.variant === 'dark' ? '暗色' : '浅色'}版衬底壁纸：${f.name}`
                  : slot === 'sticker'
                    ? `已挂载角落挂件：${f.name}`
                    : slot === 'caretIdle'
                      ? `已挂载光标伴行小人：${f.name}`
                      : `已挂载定制指针：${f.name}`
              );
            } catch (err) {
              ctx.toast(`保存素材失败：${(err as Error).message}`);
            }
          };
          inp.click();
        });
      });

      body.querySelectorAll<HTMLButtonElement>('[data-asset-clear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const slot = btn.dataset.assetClear as PackAssetSlot;
          const packId = st.pack.activePackId;
          if (!packId) return;
          const slotKey = slot === 'wallpaper' ? `wallpaper-${st.pack.variant}` : slot;
          void removeAssetOverride(packId, slotKey)
            .then(() => apply())
            .then(() => ctx.toast('已移除自定义素材并恢复默认降级'));
        });
      });

      body.querySelector('[data-pack-export]')?.addEventListener('click', () => {
        if (!activeRuntime) return;
        const m = activeRuntime.pack.manifest;
        downloadBlob(JSON.stringify(m, null, 2), `qmarkdownx-pack-${m.id}.json`, 'application/json');
        ctx.toast(`已导出主题包清单：${m.name}`);
      });

      body.querySelector('[data-pack-delete]')?.addEventListener('click', () => {
        if (!activeRuntime || activeRuntime.pack.source !== 'imported') return;
        const delId = activeRuntime.pack.manifest.id;
        const delName = activeRuntime.pack.manifest.name;
        void deleteStoredPack(delId).then(async () => {
          const isBuiltinToo = builtinCatalog.some((b) => b.id === delId);
          if (!isBuiltinToo) st.pack.activePackId = null;
          await refreshCatalog();
          await apply({ seedBgDefaults: true });
          ctx.toast(`已移除导入主题包：${delName}`);
        });
      });

      // Classic solid theme grid
      const grid = body.querySelector('[data-grid]')!;
      for (const th of allThemes()) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'qmx-theme-card' + (!usingPack && th.id === st.themeId ? ' is-active' : '');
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
          st.pack.activePackId = null;
          st.pack.bgOverride = false;
          st.themeId = th.id;
          void apply();
          renderPanel();
        });
        grid.appendChild(card);
      }

      // Legacy v1 JSON import / export
      body.querySelector('[data-exp]')?.addEventListener('click', () => {
        if (usingPack && activeRuntime) {
          const m = activeRuntime.pack.manifest;
          downloadBlob(JSON.stringify(m, null, 2), `qmarkdownx-pack-${m.id}.json`, 'application/json');
          ctx.toast(`已导出主题包：${m.name}`);
          return;
        }
        const cur = currentSolidTheme();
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
            const raw = JSON.parse(await f.text()) as Record<string, unknown>;
            if (raw.variants || raw.schemaVersion === 2) {
              const manifest = parseThemePackManifest(raw, f.name.replace(/\.json$/i, ''));
              await saveStoredPack({
                id: manifest.id,
                manifest,
                cssText: '',
                assets: {},
                updatedAt: new Date().toISOString()
              });
              await refreshCatalog();
              await activatePack(manifest.id, manifest.defaultVariant);
              ctx.toast(`已导入并启用 v2 主题包：${manifest.name}`);
              return;
            }
            const p = raw as unknown as ThemePackV1;
            if (!p?.id || !p?.name || !p?.tokens?.bg || !p?.tokens?.ink) throw new Error('字段不完整');
            st.customThemes = [...(st.customThemes || []).filter((x) => x.id !== p.id), p];
            st.pack.activePackId = null;
            st.themeId = p.id;
            void apply();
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
          if (usingPack) st.pack.bgOverride = true;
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
          applyFast();
          renderPanel();
        });
      });

      body.querySelector('[data-bg-clear]')?.addEventListener('click', () => {
        if (usingPack) st.pack.bgOverride = true;
        st.bg.mode = 'none';
        st.bg.presetId = 'none';
        st.bg.src = '';
        applyFast();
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
            if (usingPack) st.pack.bgOverride = true;
            st.bg.mode = 'custom';
            st.bg.src = dataUrl;
            if (st.bg.wash > 0.9 || st.bg.wash < 0.2) st.bg.wash = 0.78;
            applyFast();
            renderPanel();
            ctx.toast('自定义背景图已应用，可调节遮罩浓度与主题色调融合');
          } catch (err) {
            ctx.toast(`读取图片失败：${(err as Error).message}`);
          }
        };
        inp.click();
      });

      body.querySelector('[data-bg-apply-url]')?.addEventListener('click', () => {
        const urlInp = body.querySelector('[data-bg-url]') as HTMLInputElement;
        const val = urlInp.value.trim();
        if (usingPack) st.pack.bgOverride = true;
        if (!val) {
          st.bg.mode = 'none';
          st.bg.src = '';
          applyFast();
          renderPanel();
          return;
        }
        if (!/^https?:\/\//i.test(val) && !val.startsWith('data:image/')) {
          ctx.toast('请输入以 https:// 开头的图片直链');
          return;
        }
        st.bg.mode = 'custom';
        st.bg.src = val;
        if (st.bg.wash > 0.9) st.bg.wash = 0.78;
        applyFast();
        renderPanel();
        ctx.toast('已应用背景图片 URL');
      });

      body.querySelectorAll<HTMLButtonElement>('[data-bg-fit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          st.bg.fit = (btn.dataset.bgFit as BgConfig['fit']) || 'cover';
          applyFast();
          renderPanel();
        });
      });

      body.querySelector<HTMLInputElement>('[data-bg-card]')?.addEventListener('change', (e) => {
        st.bg.paperCard = (e.target as HTMLInputElement).checked;
        applyFast();
        renderPanel();
      });

      const syncPaperOpacitySliders = (val: number) => {
        st.bg.paperOpacity = val;
        if (!st.bg.paperCard) st.bg.paperCard = true;
        const pct = `${Math.round(val * 100)}%`;
        const v1 = body.querySelector('[data-vpcard]') as HTMLElement | null;
        const v2 = body.querySelector('[data-vpcard-top]') as HTMLElement | null;
        const r1 = body.querySelector('[data-rpcard]') as HTMLInputElement | null;
        const r2 = body.querySelector('[data-rpcard-top]') as HTMLInputElement | null;
        if (v1) v1.textContent = pct;
        if (v2) v2.textContent = pct;
        if (r1 && Number(r1.value) !== val) r1.value = String(val);
        if (r2 && Number(r2.value) !== val) r2.value = String(val);
        applyFast();
      };
      const pcardRange = body.querySelector('[data-rpcard]') as HTMLInputElement | null;
      pcardRange?.addEventListener('input', () => syncPaperOpacitySliders(Number(pcardRange.value)));
      const pcardTopRange = body.querySelector('[data-rpcard-top]') as HTMLInputElement | null;
      pcardTopRange?.addEventListener('input', () => syncPaperOpacitySliders(Number(pcardTopRange.value)));

      const washRange = body.querySelector('[data-rwash]') as HTMLInputElement | null;
      const washVal = body.querySelector('[data-vwash]') as HTMLElement | null;
      washRange?.addEventListener('input', () => {
        st.bg.wash = Number(washRange.value);
        if (washVal) washVal.textContent = `${Math.round(st.bg.wash * 100)}%`;
        applyFast();
      });

      const blurRange = body.querySelector('[data-rblur]') as HTMLInputElement | null;
      const blurVal = body.querySelector('[data-vblur]') as HTMLElement | null;
      blurRange?.addEventListener('input', () => {
        st.bg.blur = Number(blurRange.value);
        if (blurVal) blurVal.textContent = `${st.bg.blur}px`;
        applyFast();
      });

      // Body font selector
      const sel = body.querySelector('[data-font]') as HTMLSelectElement;
      const cf = body.querySelector('[data-cfont]') as HTMLInputElement;
      sel.addEventListener('change', () => {
        st.fontPreset = sel.value;
        cf.hidden = sel.value !== 'custom';
        if (sel.value in MONO_FONTS) {
          st.monoPreset = sel.value;
        }
        applyFast();
        renderPanel();
      });
      cf.addEventListener('input', () => {
        st.customFont = cf.value;
        applyFast();
      });

      // Mono font pills
      body.querySelectorAll<HTMLButtonElement>('[data-mono]').forEach((btn) => {
        btn.addEventListener('click', () => {
          st.monoPreset = btn.dataset.mono || 'maple';
          applyFast();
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
          applyFast();
        });
      };
      bind('[data-rfs]', '[data-vfs]', 'px', (n) => (st.fontSize = n));
      bind('[data-rlh]', '[data-vlh]', '', (n) => (st.lineHeight = n));
      bind('[data-rmw]', '[data-vmw]', 'px', (n) => (st.maxWidth = n));

      const cssEl = body.querySelector('[data-css]') as HTMLTextAreaElement;
      cssEl.addEventListener('input', () => {
        st.customCss = cssEl.value;
        applyFast();
      });
      body.querySelector('[data-clear-css]')?.addEventListener('click', () => {
        st.customCss = '';
        cssEl.value = '';
        applyFast();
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

    // Commands for classic themes
    for (const th of BUILTIN_THEMES) {
      ctx.registerCommand({
        id: `mod-themes:use-${th.id}`,
        title: `切换主题：${th.name}`,
        subtitle: th.description,
        run: () => {
          st.pack.activePackId = null;
          st.pack.bgOverride = false;
          st.themeId = th.id;
          void apply();
          ctx.toast(`已切换主题：${th.name}`);
        }
      });
    }

    // Commands for Flandre showcase pack & variant toggle (lazy-loads pack ONLY when executed!)
    ctx.registerCommand({
      id: 'mod-themes:pack-flandre-dark',
      title: '切换主题包：芙兰朵露 · 绯夜地下室（暗色）',
      subtitle: '东方 Project 角色主题示范包 · 暗色主版',
      run: async () => {
        await activatePack('flandre', 'dark');
        ctx.toast('已切换主题包：芙兰朵露 · 绯夜地下室');
      }
    });
    ctx.registerCommand({
      id: 'mod-themes:pack-flandre-light',
      title: '切换主题包：芙兰朵露 · 绯红羊皮纸（浅色）',
      subtitle: '东方 Project 角色主题示范包 · 日间版',
      run: async () => {
        await activatePack('flandre', 'light');
        ctx.toast('已切换主题包：芙兰朵露 · 绯红羊皮纸');
      }
    });
    ctx.registerCommand({
      id: 'mod-themes:toggle-pack-variant',
      title: '切换当前主题包明暗版本（暗色 / 浅色）',
      run: async () => {
        if (!st.pack.activePackId || !activeRuntime) {
          ctx.toast('当前未使用双态主题包');
          return;
        }
        const next: ThemeVariantKey = st.pack.variant === 'dark' ? 'light' : 'dark';
        if (!activeRuntime.pack.manifest.variants[next]) {
          ctx.toast('当前主题包仅包含单一明暗版本');
          return;
        }
        st.pack.variant = next;
        st.pack.bgOverride = false;
        await apply({ seedBgDefaults: true, sweep: true });
        if (activeRuntime) ctx.toast(`已切换至：${activeRuntime.variant.label}`);
      }
    });
    ctx.registerCommand({
      id: 'mod-themes:open',
      title: '打开主题、背景图与字体定制面板',
      run: () => setOpen(true)
    });

    // Clean unmount: restore pure default Paper tokens, remove stickers, revoke all ObjectURLs!
    return () => {
      disposed = true;
      if (sweepTimer) window.clearTimeout(sweepTimer);
      quietObserver?.disconnect();
      document.getElementById('slot-statusRight')?.removeEventListener('click', onStatusClick);
      window.removeEventListener('pointerdown', onPointerDownSplash);
      window.removeEventListener('keydown', onKeyDown);
      splashHostEl?.remove();
      splashHostEl = null;
      clearStickers();
      revokeActiveObjectUrls();
      clearPackCustomVars();
      clearBuiltinPackCache();
      styleEl.remove();

      const root = document.documentElement;
      root.removeAttribute('data-qmx-dark');
      root.removeAttribute('data-qmx-has-bg');
      root.removeAttribute('data-qmx-paper-card');
      root.removeAttribute('data-qmx-paper-custom');
      root.removeAttribute('data-qmx-paper-clear');
      root.removeAttribute('data-qmx-theme-pack');
      root.removeAttribute('data-qmx-theme-variant');
      root.removeAttribute('data-qmx-pack-effects');
      root.removeAttribute('data-qmx-pack-ornaments');
      root.removeAttribute('data-qmx-ornament-preset');
      root.removeAttribute('data-qmx-pack-cursor');
      root.removeAttribute('data-qmx-prism-sweep');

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
      root.style.removeProperty('--qmx-bg-position');
      root.style.removeProperty('--qmx-paper-base');
      root.style.removeProperty('--qmx-paper-opacity');
      root.style.removeProperty('--qmx-paper-blur');
      root.style.removeProperty('--qmx-pack-cursor');
      root.style.removeProperty('--qmx-pack-cursor-pointer');
    };
  }
};

export default themesModule;
