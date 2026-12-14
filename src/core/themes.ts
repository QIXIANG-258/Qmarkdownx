import type { ThemePack, TypographyConfig } from './types';

export const BUILTIN_THEMES: ThemePack[] = [
  {
    id: 'paper',
    name: '素纸 Paper',
    description: '温润暖白纸感与松林绿点缀，长文写作久看不累',
    isDark: false,
    builtin: true,
    tokens: {
      bg: '#faf8f4',
      bgSurface: '#f3efe6',
      bgElevated: '#ffffff',
      bgCode: '#f1ede4',
      ink: '#1f2421',
      inkMuted: '#545e58',
      inkFaint: '#8c9690',
      accent: '#1d5642',
      accentSoft: 'rgba(29, 86, 66, 0.10)',
      border: 'rgba(31, 36, 33, 0.11)',
      borderStrong: 'rgba(31, 36, 33, 0.22)',
      selection: 'rgba(29, 86, 66, 0.18)',
      quoteBar: '#1d5642',
      quoteBg: 'rgba(29, 86, 66, 0.045)',
      syntaxMuted: '#9ea8a2'
    }
  },
  {
    id: 'ink-night',
    name: '墨夜 Ink Night',
    description: '低眩光深炭纸面与柔暖象牙字色，夜间沉浸写作',
    isDark: true,
    builtin: true,
    tokens: {
      bg: '#151817',
      bgSurface: '#1c201e',
      bgElevated: '#232826',
      bgCode: '#1e2421',
      ink: '#e7e3da',
      inkMuted: '#a2aba5',
      inkFaint: '#6c7570',
      accent: '#6dc4a2',
      accentSoft: 'rgba(109, 196, 162, 0.14)',
      border: 'rgba(231, 227, 218, 0.10)',
      borderStrong: 'rgba(231, 227, 218, 0.22)',
      selection: 'rgba(109, 196, 162, 0.24)',
      quoteBar: '#6dc4a2',
      quoteBg: 'rgba(109, 196, 162, 0.07)',
      syntaxMuted: '#5b6660'
    }
  },
  {
    id: 'newsprint',
    name: '报刊 Newsprint',
    description: '古典书籍衬线排版与赤陶色标记，适合散文与攻略精读',
    isDark: false,
    builtin: true,
    fontBody: '"Noto Serif SC", "Songti SC", "STSong", "Source Han Serif SC", Georgia, serif',
    fontHeading: '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif',
    tokens: {
      bg: '#f4efe6',
      bgSurface: '#ebe4d6',
      bgElevated: '#fbf8f2',
      bgCode: '#e8e0d1',
      ink: '#221e1a',
      inkMuted: '#5d554d',
      inkFaint: '#92887d',
      accent: '#b44c2c',
      accentSoft: 'rgba(180, 76, 44, 0.11)',
      border: 'rgba(34, 30, 26, 0.12)',
      borderStrong: 'rgba(34, 30, 26, 0.26)',
      selection: 'rgba(180, 76, 44, 0.18)',
      quoteBar: '#b44c2c',
      quoteBg: 'rgba(180, 76, 44, 0.05)',
      syntaxMuted: '#a09588'
    }
  },
  {
    id: 'slate',
    name: '冷灰 Slate',
    description: '极简工作室冷白灰调，技术文档与代码笔记利落清晰',
    isDark: false,
    builtin: true,
    tokens: {
      bg: '#f7f8fa',
      bgSurface: '#eef1f5',
      bgElevated: '#ffffff',
      bgCode: '#edf0f5',
      ink: '#181c22',
      inkMuted: '#525c6b',
      inkFaint: '#8b95a5',
      accent: '#2759a8',
      accentSoft: 'rgba(39, 89, 168, 0.10)',
      border: 'rgba(24, 28, 34, 0.10)',
      borderStrong: 'rgba(24, 28, 34, 0.22)',
      selection: 'rgba(39, 89, 168, 0.18)',
      quoteBar: '#2759a8',
      quoteBg: 'rgba(39, 89, 168, 0.045)',
      syntaxMuted: '#98a2b2'
    }
  }
];

const FONT_PRESETS: Record<'sans' | 'serif' | 'mono', string> = {
  sans: '"PingFang SC", "Microsoft YaHei UI", "HarmonyOS Sans SC", "Inter", system-ui, -apple-system, sans-serif',
  serif: '"Noto Serif SC", "Source Han Serif SC", "Songti SC", "STSong", Georgia, serif',
  mono: '"JetBrains Mono", "Cascadia Code", "Fira Code", Consolas, "PingFang SC", monospace'
};

export function resolveBodyFont(typo: TypographyConfig, theme: ThemePack): string {
  if (typo.fontPreset === 'custom' && typo.customFont.trim()) {
    return `${typo.customFont.trim()}, ${FONT_PRESETS.sans}`;
  }
  if (typo.fontPreset === 'sans' && theme.fontBody) {
    return theme.fontBody;
  }
  return FONT_PRESETS[typo.fontPreset === 'custom' ? 'sans' : typo.fontPreset];
}

export function applyThemeToDocument(
  theme: ThemePack,
  typo: TypographyConfig,
  customCss: string
): void {
  const root = document.documentElement;
  root.setAttribute('data-qmx-theme', theme.id);
  root.setAttribute('data-qmx-dark', theme.isDark ? '1' : '0');

  const t = theme.tokens;
  const vars: Record<string, string> = {
    '--qmx-bg': t.bg,
    '--qmx-bg-surface': t.bgSurface,
    '--qmx-bg-elevated': t.bgElevated,
    '--qmx-bg-code': t.bgCode,
    '--qmx-ink': t.ink,
    '--qmx-ink-muted': t.inkMuted,
    '--qmx-ink-faint': t.inkFaint,
    '--qmx-accent': t.accent,
    '--qmx-accent-soft': t.accentSoft,
    '--qmx-border': t.border,
    '--qmx-border-strong': t.borderStrong,
    '--qmx-selection': t.selection,
    '--qmx-quote-bar': t.quoteBar,
    '--qmx-quote-bg': t.quoteBg,
    '--qmx-syntax-muted': t.syntaxMuted,
    '--qmx-font-body': resolveBodyFont(typo, theme),
    '--qmx-font-heading': theme.fontHeading || resolveBodyFont(typo, theme),
    '--qmx-font-mono': theme.fontMono || FONT_PRESETS.mono,
    '--qmx-font-size': `${typo.fontSize}px`,
    '--qmx-line-height': String(typo.lineHeight),
    '--qmx-max-width': `${typo.maxWidth}px`,
    '--qmx-para-gap': `${typo.paragraphSpacing}em`
  };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t.bg);

  let styleEl = document.getElementById('qmx-custom-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'qmx-custom-style';
    document.head.appendChild(styleEl);
  }
  styleEl.textContent = [theme.extraCss || '', customCss || ''].filter(Boolean).join('\n\n');
}

export function validateThemePack(raw: unknown): ThemePack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') return null;
  if (!obj.tokens || typeof obj.tokens !== 'object') return null;
  const tok = obj.tokens as Record<string, unknown>;
  const required = [
    'bg', 'bgSurface', 'bgElevated', 'bgCode', 'ink', 'inkMuted',
    'inkFaint', 'accent', 'accentSoft', 'border', 'borderStrong',
    'selection', 'quoteBar', 'quoteBg', 'syntaxMuted'
  ];
  for (const key of required) {
    if (typeof tok[key] !== 'string') return null;
  }
  return {
    id: obj.id.trim().slice(0, 48),
    name: obj.name.trim().slice(0, 48),
    description: typeof obj.description === 'string' ? obj.description : '导入的自定义主题包',
    isDark: Boolean(obj.isDark),
    fontBody: typeof obj.fontBody === 'string' ? obj.fontBody : undefined,
    fontHeading: typeof obj.fontHeading === 'string' ? obj.fontHeading : undefined,
    fontMono: typeof obj.fontMono === 'string' ? obj.fontMono : undefined,
    extraCss: typeof obj.extraCss === 'string' ? obj.extraCss : undefined,
    tokens: tok as unknown as ThemePack['tokens'],
    builtin: false
  };
}
