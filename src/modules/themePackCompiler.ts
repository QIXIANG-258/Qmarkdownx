/* ==========================================================================
 * Qmarkdownx — Theme Pack v2.5 Declarative CSS & SVG Ornament Compiler
 *
 * Pure, zero-DOM compiler that turns declarative `theme.json` blocks into
 * strictly-scoped, zero-intrusion CSS for the active theme pack:
 *   1. Markdown semantic colors (Live CM6 + Reader prose)
 *   2. Top accent/prism bar + save/focus sweep animation
 *   3. 4 built-in zero-request SVG ornament presets:
 *        - gothic-victorian  (哥特维多利亚卷草 + 菱格暗纹 + 宝石菱形)
 *        - minimal-frame     (极简画廊直角框 + 微点阵 + 细线标点)
 *        - cyber-hud         (赛博切角 HUD 框 + 科技斜格 + 像素点缀)
 *        - washi-ink         (东方宣纸回纹角框 + 青海波暗纹 + 朱印标点)
 *   4. Paper card elevation, no-crop wallpaper toggle, reduced-transparency fallback
 *
 * Security: All colors interpolated into SVG Data URIs are strictly sanitized
 * to `#RRGGBB` hex strings so community `.zip` packs cannot inject markup.
 * ========================================================================== */

import type {
  ThemeOrnamentPreset,
  ThemePackEffectsSpec,
  ThemePackMarkdownSpec,
  ThemePackOrnamentsSpec,
  ThemePackVariant
} from './themePackEngine';

const HEX6_RE = /^#([0-9a-f]{6})$/i;
const HEX3_RE = /^#([0-9a-f]{3})$/i;

export function sanitizeHexColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (HEX6_RE.test(s)) return s.toLowerCase();
  const m3 = s.match(HEX3_RE);
  if (m3) {
    const [r, g, b] = m3[1].toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

export function sanitizeCssColor(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (!s || s.length > 96) return fallback;
  // Block CSS injection tokens (braces, semicolons, quotes, url, expression)
  if (/[{};"'`\\]|url\(|expression\(/i.test(s)) return fallback;
  return s;
}

export function hexToRgba(hex: string, alpha: number): string {
  const safe = sanitizeHexColor(hex, '#888888');
  const r = parseInt(safe.slice(1, 3), 16);
  const g = parseInt(safe.slice(3, 5), 16);
  const b = parseInt(safe.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(a.toFixed(3))})`;
}

function encodeSvgColor(hex: string): string {
  return `%23${sanitizeHexColor(hex, '#888888').slice(1)}`;
}

function svgDataUri(svgMarkup: string): string {
  const encoded = svgMarkup
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .trim()
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E');
  return `url("data:image/svg+xml,${encoded}")`;
}

const GRAIN_SVG_URI = svgDataUri(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>`
);

interface PresetSvgs {
  patternUri: string;
  patternSize: string;
  cornerSize: string;
  cornerInset: string;
  cornerRadius: string;
  tl: string;
  tr: string;
  bl: string;
  br: string;
  wingL?: string;
  wingR?: string;
  wingWidth?: number;
  wingHeight?: number;
  sepShape: 'diamond' | 'square' | 'dot' | 'bar';
  dividerMarker: 'diamond' | 'tick' | 'notch' | 'seal';
}

function buildMirrorCorners(innerSvg: string, size: number): { tl: string; tr: string; bl: string; br: string } {
  const wrap = (body: string) =>
    svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}' fill='none'>${body}</svg>`
    );
  return {
    tl: wrap(innerSvg),
    tr: wrap(`<g transform='translate(${size},0) scale(-1,1)'>${innerSvg}</g>`),
    bl: wrap(`<g transform='translate(0,${size}) scale(1,-1)'>${innerSvg}</g>`),
    br: wrap(`<g transform='translate(${size},${size}) scale(-1,-1)'>${innerSvg}</g>`)
  };
}

function buildPresetSvgs(
  preset: Exclude<ThemeOrnamentPreset, 'none'>,
  primaryHex: string,
  secondaryHex: string,
  isDark: boolean
): PresetSvgs {
  const p = encodeSvgColor(primaryHex);
  const s = encodeSvgColor(secondaryHex);

  if (preset === 'gothic-victorian') {
    const pOp = isDark ? '0.64' : '0.62';
    const sOp = isDark ? '0.46' : '0.44';
    const curlOp = isDark ? '0.52' : '0.5';
    const diamOp = isDark ? '0.58' : '0.56';
    const patternUri = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48' fill='none'>` +
        `<path d='M24 1L47 24L24 47L1 24Z' stroke='${p}' stroke-width='${isDark ? '0.85' : '0.9'}'/>` +
        `<path d='M24 10L38 24L24 38L10 24Z' stroke='${p}' stroke-width='${isDark ? '0.6' : '0.65'}'/>` +
        `<path d='M24 18.5L29.5 24L24 29.5L18.5 24Z' fill='${p}' fill-opacity='${isDark ? '0.42' : '0.44'}'/>` +
        `<path d='M0 7A7 7 0 0 0 7 0M41 0A7 7 0 0 0 48 7M48 41A7 7 0 0 0 41 48M7 48A7 7 0 0 0 0 41' stroke='${p}' stroke-width='${isDark ? '0.65' : '0.68'}'/>` +
        `<circle cx='24' cy='1.5' r='1.1' fill='${p}'/><circle cx='46.5' cy='24' r='1.1' fill='${p}'/>` +
        `<circle cx='24' cy='46.5' r='1.1' fill='${p}'/><circle cx='1.5' cy='24' r='1.1' fill='${p}'/>` +
        `</svg>`
    );
    const cornerInner =
      `<path d='M0.8 27.2V9.5C0.8 4.7 4.7 0.8 9.5 0.8H27.2' stroke='${p}' stroke-opacity='${pOp}' stroke-width='1.05'/>` +
      `<path d='M4.6 22.2V11.2C4.6 7.55 7.55 4.6 11.2 4.6H22.2' stroke='${s}' stroke-opacity='${sOp}' stroke-width='0.8'/>` +
      `<path d='M4.6 17.4C4.6 14.8 7.4 14.2 8.2 15.8C8.8 17 7.3 18.1 6.5 17.1' stroke='${p}' stroke-opacity='${curlOp}' stroke-width='0.78' stroke-linecap='round'/>` +
      `<path d='M17.4 4.6C14.8 4.6 14.2 7.4 15.8 8.2C17 8.8 18.1 7.3 17.1 6.5' stroke='${p}' stroke-opacity='${curlOp}' stroke-width='0.78' stroke-linecap='round'/>` +
      `<path d='M8.8 12.6C8.8 10 10 8.8 12.6 8.8' stroke='${p}' stroke-opacity='0.5' stroke-width='0.75' stroke-linecap='round'/>` +
      `<path d='M6.4 4.5L8.3 6.4L6.4 8.3L4.5 6.4Z' fill='${p}' fill-opacity='${diamOp}'/>` +
      `<circle cx='0.8' cy='25.5' r='0.95' fill='${p}' fill-opacity='0.52'/>` +
      `<circle cx='25.5' cy='0.8' r='0.95' fill='${p}' fill-opacity='0.52'/>`;
    const corners = buildMirrorCorners(cornerInner, 28);
    const wingL = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='7' viewBox='0 0 48 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='0' y1='0' x2='39' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/>` +
        `<stop offset='0.55' stop-color='${s}' stop-opacity='${isDark ? '0.44' : '0.42'}'/>` +
        `<stop offset='1' stop-color='${p}' stop-opacity='0.64'/>` +
        `</linearGradient></defs>` +
        `<line x1='0' y1='3.5' x2='39' y2='3.5' stroke='url(%23g)' stroke-width='1'/>` +
        `<path d='M43.5 1L46 3.5L43.5 6L41 3.5Z' stroke='${p}' stroke-opacity='0.64' stroke-width='0.9'/>` +
        `</svg>`
    );
    const wingR = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='48' height='7' viewBox='0 0 48 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='48' y1='0' x2='9' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/>` +
        `<stop offset='0.55' stop-color='${s}' stop-opacity='${isDark ? '0.44' : '0.42'}'/>` +
        `<stop offset='1' stop-color='${p}' stop-opacity='0.64'/>` +
        `</linearGradient></defs>` +
        `<line x1='9' y1='3.5' x2='48' y2='3.5' stroke='url(%23g)' stroke-width='1'/>` +
        `<path d='M4.5 1L7 3.5L4.5 6L2 3.5Z' stroke='${p}' stroke-opacity='0.64' stroke-width='0.9'/>` +
        `</svg>`
    );
    return {
      patternUri,
      patternSize: '48px 48px',
      cornerSize: '26px 26px',
      cornerInset: '6px',
      cornerRadius: '9px',
      ...corners,
      wingL,
      wingR,
      wingWidth: 48,
      wingHeight: 7,
      sepShape: 'diamond',
      dividerMarker: 'diamond'
    };
  }

  if (preset === 'cyber-hud') {
    const patternUri = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40' fill='none'>` +
        `<path d='M40 0H0V40' stroke='${p}' stroke-width='0.6' stroke-opacity='0.7'/>` +
        `<path d='M0 20H40M20 0V40' stroke='${p}' stroke-width='0.35' stroke-dasharray='2 4'/>` +
        `<path d='M18 20H22M20 18V22' stroke='${s}' stroke-width='0.8'/>` +
        `</svg>`
    );
    const cornerInner =
      `<path d='M0.8 24V7.5L7.5 0.8H24' stroke='${p}' stroke-opacity='0.72' stroke-width='1.15'/>` +
      `<path d='M4.5 17V9.2L9.2 4.5H17' stroke='${s}' stroke-opacity='0.5' stroke-width='0.8'/>` +
      `<rect x='0.8' y='21.5' width='2.2' height='2.2' fill='${s}' fill-opacity='0.72'/>` +
      `<rect x='21.5' y='0.8' width='2.2' height='2.2' fill='${s}' fill-opacity='0.72'/>`;
    const corners = buildMirrorCorners(cornerInner, 26);
    const wingL = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='7' viewBox='0 0 44 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='0' y1='0' x2='36' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/><stop offset='1' stop-color='${p}' stop-opacity='0.68'/>` +
        `</linearGradient></defs>` +
        `<line x1='0' y1='3.5' x2='36' y2='3.5' stroke='url(%23g)' stroke-width='1'/>` +
        `<path d='M42 1L39 3.5L42 6' stroke='${s}' stroke-opacity='0.72' stroke-width='1'/>` +
        `</svg>`
    );
    const wingR = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='7' viewBox='0 0 44 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='44' y1='0' x2='8' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/><stop offset='1' stop-color='${p}' stop-opacity='0.68'/>` +
        `</linearGradient></defs>` +
        `<line x1='8' y1='3.5' x2='44' y2='3.5' stroke='url(%23g)' stroke-width='1'/>` +
        `<path d='M2 1L5 3.5L2 6' stroke='${s}' stroke-opacity='0.72' stroke-width='1'/>` +
        `</svg>`
    );
    return {
      patternUri,
      patternSize: '40px 40px',
      cornerSize: '24px 24px',
      cornerInset: '6px',
      cornerRadius: '4px',
      ...corners,
      wingL,
      wingR,
      wingWidth: 44,
      wingHeight: 7,
      sepShape: 'square',
      dividerMarker: 'notch'
    };
  }

  if (preset === 'washi-ink') {
    const patternUri = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='56' height='28' viewBox='0 0 56 28' fill='none'>` +
        `<path d='M0 28A28 28 0 0 1 56 28M8 28A20 20 0 0 1 48 28M16 28A12 12 0 0 1 40 28' stroke='${p}' stroke-width='0.75'/>` +
        `<path d='M-28 14A28 28 0 0 1 28 14M28 14A28 28 0 0 1 84 14' stroke='${p}' stroke-width='0.6' stroke-opacity='0.7'/>` +
        `</svg>`
    );
    // Traditional East Asian Huiwen (回纹) corner motif
    const cornerInner =
      `<path d='M1 26V1H26' stroke='${p}' stroke-opacity='0.62' stroke-width='1'/>` +
      `<path d='M4.5 22V4.5H22V9H9V17.5H13.5V13.5' stroke='${s}' stroke-opacity='0.44' stroke-width='0.82'/>` +
      `<rect x='1' y='1' width='2.6' height='2.6' fill='${p}' fill-opacity='0.45'/>`;
    const corners = buildMirrorCorners(cornerInner, 27);
    const wingL = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='42' height='7' viewBox='0 0 42 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='0' y1='0' x2='34' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/><stop offset='1' stop-color='${p}' stop-opacity='0.56'/>` +
        `</linearGradient></defs>` +
        `<line x1='0' y1='3.5' x2='34' y2='3.5' stroke='url(%23g)' stroke-width='0.9'/>` +
        `<rect x='37' y='1.5' width='4' height='4' stroke='${s}' stroke-opacity='0.64' stroke-width='0.85'/>` +
        `</svg>`
    );
    const wingR = svgDataUri(
      `<svg xmlns='http://www.w3.org/2000/svg' width='42' height='7' viewBox='0 0 42 7' fill='none'>` +
        `<defs><linearGradient id='g' x1='42' y1='0' x2='8' y2='0' gradientUnits='userSpaceOnUse'>` +
        `<stop offset='0' stop-color='${p}' stop-opacity='0'/><stop offset='1' stop-color='${p}' stop-opacity='0.56'/>` +
        `</linearGradient></defs>` +
        `<line x1='8' y1='3.5' x2='42' y2='3.5' stroke='url(%23g)' stroke-width='0.9'/>` +
        `<rect x='1' y='1.5' width='4' height='4' stroke='${s}' stroke-opacity='0.64' stroke-width='0.85'/>` +
        `</svg>`
    );
    return {
      patternUri,
      patternSize: '56px 28px',
      cornerSize: '26px 26px',
      cornerInset: '6px',
      cornerRadius: '2px',
      ...corners,
      wingL,
      wingR,
      wingWidth: 42,
      wingHeight: 7,
      sepShape: 'dot',
      dividerMarker: 'seal'
    };
  }

  // minimal-frame
  const patternUri = svgDataUri(
    `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32' fill='none'>` +
      `<path d='M16 14V18M14 16H18' stroke='${p}' stroke-width='0.8'/>` +
      `</svg>`
  );
  const cornerInner =
    `<path d='M1 20V5C1 2.8 2.8 1 5 1H20' stroke='${p}' stroke-opacity='0.54' stroke-width='0.95'/>` +
    `<circle cx='5' cy='5' r='1.1' fill='${s}' fill-opacity='0.48'/>`;
  const corners = buildMirrorCorners(cornerInner, 22);
  return {
    patternUri,
    patternSize: '32px 32px',
    cornerSize: '20px 20px',
    cornerInset: '8px',
    cornerRadius: '8px',
    ...corners,
    sepShape: 'bar',
    dividerMarker: 'tick'
  };
}

export interface CompilePackCssInput {
  packId: string;
  variantKey: 'dark' | 'light';
  variant: ThemePackVariant;
  effects?: ThemePackEffectsSpec;
  ornaments?: ThemePackOrnamentsSpec;
  markdown?: ThemePackMarkdownSpec;
}

/**
 * Compile declarative Theme Pack v2.5 fields into clean, strictly-scoped CSS.
 * Returns empty string if no declarative features are configured (v1 / v2.0 compatibility).
 */
export function compilePackDeclarativeCss(input: CompilePackCssInput): string {
  const { packId, variant, effects, ornaments, markdown } = input;
  const safeId = packId.replace(/[^a-z0-9_-]/gi, '');
  if (!safeId) return '';

  const isDark = variant.isDark;
  const scope = `html[data-qmx-theme-pack="${safeId}"]:not(.qmx-is-portal)`;
  const ornScope = `html[data-qmx-theme-pack="${safeId}"][data-qmx-pack-ornaments="1"]:not(.qmx-ornaments-off):not(.flandre-ornaments-off):not(.qmx-is-portal)`;
  const chunks: string[] = [];

  /* ── 1. Top Accent / Prism Bar + Save/Focus Sweep ── */
  const topBar = effects?.topBar;
  if (topBar && topBar.enabled !== false && topBar.colors && topBar.colors.length >= 2) {
    const safeColors = topBar.colors.map((c) => sanitizeCssColor(c)).filter(Boolean);
    if (safeColors.length >= 2) {
      const loopColors =
        safeColors[0].toLowerCase() === safeColors[safeColors.length - 1].toLowerCase()
          ? safeColors
          : [...safeColors, safeColors[0]];
      const stops = loopColors
        .map((c, idx) => `${c} ${Math.round((idx / (loopColors.length - 1)) * 100)}%`)
        .join(', ');
      const height = Math.max(1, Math.min(4, Math.round(topBar.height ?? 2)));
      const opacity = topBar.opacity ?? (isDark ? 0.86 : 0.78);
      chunks.push(`
@keyframes qmx-pack-accent-sweep {
  0% { background-position: 0% 50%; opacity: 0.92; filter: brightness(1); }
  45% { background-position: 100% 50%; opacity: 1; filter: brightness(1.26); }
  100% { background-position: 200% 50%; opacity: 0.85; filter: brightness(1); }
}
html[data-qmx-theme-pack="${safeId}"][data-qmx-pack-effects="1"]:not(.qmx-is-portal)::before {
  content: "";
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: ${height}px;
  pointer-events: none;
  z-index: 9999;
  background: linear-gradient(90deg, ${stops});
  background-size: 200% 100%;
  background-position: 0% 50%;
  opacity: ${opacity};
  transition: opacity 0.25s ease;
}
html[data-qmx-theme-pack="${safeId}"][data-qmx-pack-effects="1"][data-qmx-prism-sweep="1"]:not(.qmx-is-portal)::before {
  animation: qmx-pack-accent-sweep 1.05s cubic-bezier(0.22, 1, 0.36, 1) 1;
}
@media (prefers-reduced-motion: reduce) {
  ${scope}::before { animation: none !important; transition: none !important; }
}`);
    }
  }

  /* ── 2. Base Pack Polish (Paper Elevation, Caret/Selection, Scrollbars, No-Crop Bg) ── */
  const accentHex = sanitizeHexColor(variant.tokens.accent, isDark ? '#d6384b' : '#b8293d');
  chunks.push(`
${scope}[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not([data-qmx-paper-clear="1"]) .qmx-editor-host .cm-content,
${scope}[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not([data-qmx-paper-clear="1"]) .qmx-reader-prose {
  box-shadow: ${
    isDark
      ? `0 18px 48px rgba(8, 3, 5, 0.52), 0 0 0 1px ${hexToRgba(accentHex, 0.08)}`
      : `0 14px 36px rgba(38, 26, 29, 0.09), 0 0 0 1px ${hexToRgba(accentHex, 0.06)}`
  };
}
${scope} .qmx-editor-host .cm-content { caret-color: var(--qmx-accent); }
${scope} .qmx-editor-host ::selection,
${scope} .qmx-reader-prose ::selection { background: var(--qmx-selection) !important; }
${scope} .qmx-editor-host .cm-scroller::-webkit-scrollbar-thumb,
${scope} .qmx-reader-host::-webkit-scrollbar-thumb,
${scope} .qmx-side-pane::-webkit-scrollbar-thumb,
${scope} .qmx-drawer-body::-webkit-scrollbar-thumb {
  background: color-mix(in srgb, var(--qmx-accent) 26%, transparent);
}
${scope} .qmx-editor-host .cm-scroller::-webkit-scrollbar-thumb:hover,
${scope} .qmx-reader-host::-webkit-scrollbar-thumb:hover,
${scope} .qmx-side-pane::-webkit-scrollbar-thumb:hover,
${scope} .qmx-drawer-body::-webkit-scrollbar-thumb:hover {
  background: color-mix(in srgb, var(--qmx-accent) 48%, transparent);
}`);

  if (variant.bg?.noCrop) {
    chunks.push(`
${scope} .qmx-bg-layer::before {
  inset: 0;
  transform: none;
}`);
  }

  /* ── 3. Declarative Markdown Semantic Highlighting (CM6 Live + Reader Prose) ── */
  if (markdown) {
    const heading = sanitizeCssColor(markdown.heading);
    const headingBorder = sanitizeCssColor(markdown.headingBorder);
    const codeText = sanitizeCssColor(markdown.codeText);
    const codeBorder = sanitizeCssColor(markdown.codeBorder);
    const link = sanitizeCssColor(markdown.link);
    const linkUnderline = sanitizeCssColor(markdown.linkUnderline);
    const quote = sanitizeCssColor(markdown.quote);
    const quoteBg = sanitizeCssColor(markdown.quoteBg);
    const checked = sanitizeCssColor(markdown.checked);
    const checkedInk = sanitizeCssColor(markdown.checkedInk);
    const ghost = sanitizeCssColor(markdown.ghost);

    if (heading) {
      chunks.push(`
${scope} .cm-qmx-h1,
${scope} .cm-qmx-h1 span:not(.cm-qmx-syntax):not(.cm-qmx-inline-code),
${scope} .cm-qmx-h2,
${scope} .cm-qmx-h2 span:not(.cm-qmx-syntax):not(.cm-qmx-inline-code),
${scope} .cm-qmx-h3,
${scope} .cm-qmx-h3 span:not(.cm-qmx-syntax):not(.cm-qmx-inline-code),
${scope} .qmx-reader-prose h1,
${scope} .qmx-reader-prose h2,
${scope} .qmx-reader-prose h3 { color: ${heading}; }
${scope} .cm-qmx-h1,
${scope} .qmx-reader-prose h1 { border-bottom-color: ${headingBorder || `color-mix(in srgb, ${heading} 28%, var(--qmx-border))`}; }`);
    }
    if (codeText || codeBorder) {
      chunks.push(`
${scope} .cm-qmx-inline-code,
${scope} .cm-qmx-inline-code span,
${scope} .qmx-reader-prose :not(pre) > code {
  ${codeText ? `color: ${codeText};` : ''}
  ${codeBorder ? `border: 1px solid ${codeBorder};` : ''}
}`);
    }
    if (link || linkUnderline) {
      chunks.push(`
${scope} .cm-qmx-link,
${scope} .cm-qmx-link span,
${scope} .qmx-reader-prose a {
  ${link ? `color: ${link};` : ''}
  ${linkUnderline ? `text-decoration-color: ${linkUnderline};` : ''}
}`);
    }
    if (quote || quoteBg) {
      chunks.push(`
${scope} .cm-qmx-quote,
${scope} .qmx-reader-prose blockquote {
  ${quote ? `border-left-color: ${quote};` : ''}
  ${quoteBg ? `background: ${quoteBg};` : ''}
}`);
    }
    if (checked) {
      chunks.push(`
${scope} .cm-qmx-checkbox:checked,
${scope} .qmx-reader-prose input[type="checkbox"]:checked {
  background: ${checked};
  border-color: ${checked};
}`);
    }
    if (checkedInk) {
      chunks.push(`
${scope} .cm-qmx-checkbox:checked::after,
${scope} .qmx-reader-prose input[type="checkbox"]:checked::after {
  border-color: ${checkedInk};
}`);
    }
    if (ghost) {
      chunks.push(`${scope} .cm-qmx-ghost { color: ${ghost}; }`);
    }
  }

  /* ── 4. Declarative Surface Ornaments & Textures Engine ── */
  if (ornaments && ornaments.preset !== 'none') {
    const primaryHex = sanitizeHexColor(
      ornaments.primary,
      isDark ? '#d8b680' : '#9e7438'
    );
    const secondaryHex = sanitizeHexColor(
      ornaments.secondary,
      accentHex
    );
    const j0 = sanitizeHexColor(ornaments.jewels?.[0], secondaryHex);
    const j1 = sanitizeHexColor(ornaments.jewels?.[1], primaryHex);
    const j2 = sanitizeHexColor(ornaments.jewels?.[2], isDark ? '#6fa9d8' : '#497fae');

    const patternOp = ornaments.patternOpacity ?? (isDark ? 0.048 : 0.068);
    const grainOp = ornaments.grainOpacity ?? (isDark ? 0.028 : 0.022);

    const pMain = hexToRgba(primaryHex, isDark ? 0.36 : 0.38);
    const pSoft = hexToRgba(primaryHex, isDark ? 0.18 : 0.20);
    const pDiamond = hexToRgba(primaryHex, isDark ? 0.56 : 0.54);
    const pInset = hexToRgba(primaryHex, isDark ? 0.09 : 0.10);
    const pFrame = hexToRgba(primaryHex, isDark ? 0.14 : 0.16);
    const sMain = hexToRgba(secondaryHex, isDark ? 0.44 : 0.36);
    const cardShadow = isDark ? 'rgba(6, 2, 4, 0.48)' : 'rgba(38, 26, 29, 0.11)';

    const prismLine = `linear-gradient(90deg, transparent 0%, ${hexToRgba(j0, isDark ? 0.34 : 0.26)} 22%, ${hexToRgba(j1, isDark ? 0.40 : 0.32)} 50%, ${hexToRgba(j2, isDark ? 0.30 : 0.24)} 78%, transparent 100%)`;
    const svgs = buildPresetSvgs(ornaments.preset, primaryHex, secondaryHex, isDark);

    // Mount standard --qmx-orn-* CSS vars on root
    chunks.push(`
${scope} {
  --qmx-orn-primary: ${pMain};
  --qmx-orn-primary-soft: ${pSoft};
  --qmx-orn-diamond: ${pDiamond};
  --qmx-orn-secondary: ${sMain};
  --qmx-orn-inset: ${pInset};
  --qmx-orn-frame: ${pFrame};
  --qmx-orn-shadow: ${cardShadow};
  --qmx-orn-pattern-opacity: ${patternOp};
  --qmx-orn-grain-opacity: ${grainOp};
  --qmx-orn-prism-line: ${prismLine};
  --qmx-orn-jewel-1: ${j0};
  --qmx-orn-jewel-2: ${j1};
  --qmx-orn-jewel-3: ${j2};
}`);

    // 4.1 Sidebar damask/pattern + right gold border
    if (ornaments.sidebarPattern !== false) {
      chunks.push(`
@media (min-width: 921px) {
  ${ornScope} .qmx-sidebar { position: relative; }
}
${ornScope} .qmx-sidebar {
  isolation: isolate;
  border-right-color: var(--qmx-orn-primary-soft);
}
${ornScope} .qmx-sidebar::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  user-select: none;
  opacity: var(--qmx-orn-pattern-opacity);
  background-image: ${svgs.patternUri};
  background-size: ${svgs.patternSize};
  background-repeat: repeat;
}
${ornScope} .qmx-pack-sticker-sidebar {
  border-top: 1px solid var(--qmx-orn-primary-soft);
}`);
    }

    // 4.2 Sidebar header divider + airy single-tab typography
    if (ornaments.sidebarDivider !== false) {
      const markerCss =
        svgs.dividerMarker === 'diamond'
          ? `width: 6px; height: 6px; bottom: -2.5px; transform: translateX(-50%) rotate(45deg); border: 1px solid var(--qmx-orn-diamond); background: var(--qmx-bg-surface);`
          : svgs.dividerMarker === 'seal'
            ? `width: 6px; height: 6px; bottom: -2.5px; transform: translateX(-50%); border: 1px solid var(--qmx-orn-secondary); background: var(--qmx-bg-surface);`
            : svgs.dividerMarker === 'notch'
              ? `width: 14px; height: 3px; bottom: -1px; transform: translateX(-50%); background: var(--qmx-orn-diamond);`
              : `width: 18px; height: 1px; bottom: 0; transform: translateX(-50%); background: var(--qmx-orn-diamond);`;
      chunks.push(`
${ornScope} .qmx-side-tabs {
  position: relative;
  border-bottom-color: transparent;
  padding-bottom: 11px;
}
${ornScope} .qmx-side-tabs::after {
  content: "";
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 0;
  height: 1px;
  pointer-events: none;
  background: linear-gradient(90deg, transparent 0%, var(--qmx-orn-secondary) 30%, var(--qmx-orn-primary) 50%, var(--qmx-orn-secondary) 70%, transparent 100%);
}
${ornScope} .qmx-side-tabs::before {
  content: "";
  position: absolute;
  left: 50%;
  ${markerCss}
  pointer-events: none;
  z-index: 1;
}
${ornScope} .qmx-side-tab.is-active:not(:only-child) {
  background: color-mix(in srgb, var(--qmx-bg-elevated) 68%, transparent);
  box-shadow: inset 0 0 0 1px var(--qmx-orn-primary-soft);
}
${ornScope} .qmx-side-tab.is-active:only-child {
  background: transparent;
  box-shadow: none;
  letter-spacing: 0.08em;
}`);
    }

    // 4.3 Central writing/reading card frame, grain & 4 mirrored corners
    const cardSel = `${ornScope}[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not([data-qmx-paper-clear="1"])`;
    if (ornaments.paperCorners !== false || ornaments.paperGrain !== false) {
      chunks.push(`
${cardSel} .qmx-editor-host .cm-content,
${cardSel} .qmx-reader-prose {
  position: relative;
  isolation: isolate;
  border-color: var(--qmx-orn-primary-soft);
  box-shadow: inset 0 0 0 1px var(--qmx-orn-inset), 0 16px 44px var(--qmx-orn-shadow);
}`);
    }

    if (ornaments.paperGrain !== false) {
      chunks.push(`
${cardSel} .qmx-editor-host .cm-content::before,
${cardSel} .qmx-reader-prose::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  user-select: none;
  z-index: -1;
  opacity: var(--qmx-orn-grain-opacity);
  background-image: ${GRAIN_SVG_URI};
}`);
    }

    if (ornaments.paperCorners !== false) {
      const innerFrameBorder =
        ornaments.preset === 'cyber-hud'
          ? 'border: 0;'
          : 'border: 1px solid var(--qmx-orn-frame);';
      chunks.push(`
${cardSel} .qmx-editor-host .cm-content::after,
${cardSel} .qmx-reader-prose::after {
  content: "";
  position: absolute;
  inset: ${svgs.cornerInset};
  border-radius: ${svgs.cornerRadius};
  ${innerFrameBorder}
  pointer-events: none;
  user-select: none;
  z-index: -1;
  background-origin: border-box;
  background-repeat: no-repeat;
  background-position: top left, top right, bottom left, bottom right, top center, bottom center;
  background-size: ${svgs.cornerSize}, ${svgs.cornerSize}, ${svgs.cornerSize}, ${svgs.cornerSize}, 46% 1px, 46% 1px;
  background-image:
    ${svgs.tl},
    ${svgs.tr},
    ${svgs.bl},
    ${svgs.br},
    linear-gradient(90deg, transparent, var(--qmx-orn-primary), transparent),
    linear-gradient(90deg, transparent, var(--qmx-orn-primary), transparent);
}`);
    }

    // 4.4 Topbar & Statusbar 1px prism hairlines
    if (ornaments.barHairline !== false) {
      chunks.push(`
${ornScope} .qmx-topbar { border-bottom-color: transparent; }
${ornScope} .qmx-topbar::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 1px;
  pointer-events: none;
  background: var(--qmx-orn-prism-line);
}
${ornScope} .qmx-statusbar { border-top-color: transparent; }
${ornScope} .qmx-statusbar::before {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  height: 1px;
  pointer-events: none;
  background: var(--qmx-orn-prism-line);
}`);
    }

    // 4.5 Mode capsule flanking wings & active pill micro-markers
    if (ornaments.modePill !== false) {
      chunks.push(`
${ornScope} .qmx-mode-seg {
  position: relative;
  border-color: var(--qmx-orn-primary-soft);
}
${ornScope} .qmx-mode-btn {
  border: 1px solid transparent;
  padding: 3px 15px;
}
${ornScope} .qmx-mode-btn.is-active {
  position: relative;
  border-color: var(--qmx-orn-secondary);
  box-shadow: inset 0 0 0 1px var(--qmx-orn-primary-soft), 0 1px 6px rgba(0, 0, 0, 0.14);
}
${ornScope} .qmx-mode-btn.is-active::before,
${ornScope} .qmx-mode-btn.is-active::after {
  content: "";
  position: absolute;
  top: 50%;
  width: 3px;
  height: 3px;
  background: var(--qmx-orn-primary);
  transform: translateY(-50%) ${svgs.sepShape === 'diamond' ? 'rotate(45deg)' : ''};
  ${svgs.sepShape === 'dot' ? 'border-radius: 50%;' : ''}
  pointer-events: none;
}
${ornScope} .qmx-mode-btn.is-active::before { left: 5px; }
${ornScope} .qmx-mode-btn.is-active::after { right: 5px; }
@media (max-width: 720px) {
  ${ornScope} .qmx-mode-btn { padding: 3px 12px; }
}`);
      if (svgs.wingL && svgs.wingR) {
        const ww = svgs.wingWidth ?? 48;
        const wh = svgs.wingHeight ?? 7;
        chunks.push(`
@media (min-width: 721px) {
  ${ornScope} .qmx-mode-seg::before,
  ${ornScope} .qmx-mode-seg::after {
    content: "";
    position: absolute;
    top: 50%;
    width: ${ww}px;
    height: ${wh}px;
    transform: translateY(-50%);
    background-repeat: no-repeat;
    background-size: ${ww}px ${wh}px;
    pointer-events: none;
    user-select: none;
  }
  ${ornScope} .qmx-mode-seg::before { right: calc(100% + 10px); background-image: ${svgs.wingL}; }
  ${ornScope} .qmx-mode-seg::after { left: calc(100% + 10px); background-image: ${svgs.wingR}; }
}`);
      }
    }

    // 4.6 Statusbar jewel separators
    if (ornaments.statusSeparators !== false) {
      const sepShapeCss =
        svgs.sepShape === 'diamond'
          ? 'width: 4.5px; height: 4.5px; transform: rotate(45deg);'
          : svgs.sepShape === 'square'
            ? 'width: 4px; height: 4px;'
            : svgs.sepShape === 'dot'
              ? 'width: 4.5px; height: 4.5px; border-radius: 50%;'
              : 'width: 1px; height: 9px;';
      chunks.push(`
${ornScope} .qmx-stat-sep {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 12px;
  font-size: 0;
  line-height: 0;
  vertical-align: middle;
}
${ornScope} .qmx-stat-sep::before {
  content: "";
  display: block;
  ${sepShapeCss}
  background: var(--qmx-orn-jewel-1);
  opacity: 0.78;
}
${ornScope} .qmx-stat-sep[data-sep="2"]::before { background: var(--qmx-orn-jewel-2); }
${ornScope} .qmx-stat-sep[data-sep="3"]::before { background: var(--qmx-orn-jewel-3); }
${ornScope} .qmx-stat-cursor {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
${ornScope} .qmx-stat-cursor::before {
  content: "";
  display: inline-block;
  ${sepShapeCss}
  background: var(--qmx-orn-jewel-3);
  opacity: 0.72;
  flex-shrink: 0;
}`);
    }

    // 4.7 Prose micro-echoes (<hr> & <blockquote>)
    if (ornaments.proseEchoes !== false) {
      const hrCenterCss =
        svgs.dividerMarker === 'diamond'
          ? 'width: 5px; height: 5px; transform: translate(-50%, -50%) rotate(45deg); border: 1px solid var(--qmx-orn-diamond); background: var(--qmx-paper-base, var(--qmx-bg-elevated));'
          : svgs.dividerMarker === 'seal'
            ? 'width: 5px; height: 5px; transform: translate(-50%, -50%); border: 1px solid var(--qmx-orn-secondary); background: var(--qmx-paper-base, var(--qmx-bg-elevated));'
            : 'width: 14px; height: 3px; transform: translate(-50%, -50%); background: var(--qmx-orn-diamond);';
      chunks.push(`
${ornScope} .cm-qmx-hr-widget,
${ornScope} .qmx-reader-prose hr {
  position: relative;
  overflow: visible;
  background: linear-gradient(90deg, transparent 0%, var(--qmx-orn-secondary) 28%, var(--qmx-orn-primary) 50%, var(--qmx-orn-secondary) 72%, transparent 100%);
}
${ornScope} .cm-qmx-hr-widget::after,
${ornScope} .qmx-reader-prose hr::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 50%;
  ${hrCenterCss}
  pointer-events: none;
}
${ornScope} .cm-qmx-quote,
${ornScope} .qmx-reader-prose blockquote {
  border-left: 2px solid transparent;
  border-image: linear-gradient(180deg, var(--qmx-orn-secondary), var(--qmx-orn-primary)) 1;
  border-image-width: 0 0 0 2px;
  background: color-mix(in srgb, var(--qmx-orn-secondary) 18%, transparent);
}`);
    }
  }

  /* ── 5. Accessibility: prefers-reduced-transparency Fallback ── */
  chunks.push(`
@media (prefers-reduced-transparency: reduce) {
  ${scope}[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not([data-qmx-paper-clear="1"]) .qmx-editor-host .cm-content,
  ${scope}[data-qmx-has-bg="1"][data-qmx-paper-card="1"]:not([data-qmx-paper-clear="1"]) .qmx-reader-prose {
    background: var(--qmx-paper-base, var(--qmx-bg-elevated));
    backdrop-filter: none;
    border-color: var(--qmx-orn-primary, var(--qmx-border-strong));
  }
  ${scope}[data-qmx-has-bg="1"] .qmx-topbar,
  ${scope}[data-qmx-has-bg="1"] .qmx-sidebar,
  ${scope}[data-qmx-has-bg="1"] .qmx-statusbar {
    background: var(--qmx-bg-surface);
    backdrop-filter: none;
  }
}`);

  return chunks.join('\n');
}
