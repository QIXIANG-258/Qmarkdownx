import type { AppSettings, SnippetItem } from './types';

const LS_SETTINGS_KEY = 'qmarkdownx:settings:v1';
const LS_DRAFT_KEY = 'qmarkdownx:draft:v1';

export const BUILTIN_SNIPPETS: SnippetItem[] = [
  {
    id: 'gis-post',
    name: 'GIS 指南攻略头部',
    description: '适用于 06-GIS-Proj/content/ 的 YAML Front-Matter 模板',
    builtin: true,
    content: `---
title: 新文章标题
date: ${new Date().toISOString().slice(0, 10)}
tag: 校园攻略
category: 校园生活
author: 憩想
summary: 一句话概括这篇攻略能帮大家省下多少弯路。
---

## 写在前面

`
  },
  {
    id: 'article-frontmatter',
    name: '标准文章 Front-Matter',
    description: '通用静态博客 Markdown 头部字段',
    builtin: true,
    content: `---
title: 未命名文章
date: ${new Date().toISOString().slice(0, 10)}
tags: 随笔
summary: 
---

# 未命名文章

`
  },
  {
    id: 'table-3col',
    name: '三列对比表格',
    description: '快速插入标准 Markdown 表格',
    builtin: true,
    content: `| 项目 | 特点 | 建议 |
| --- | --- | --- |
| 选项 A | 轻量、响应快 | 日常首选 |
| 选项 B | 扩展性强 | 深度定制 |
`
  },
  {
    id: 'math-block',
    name: '独立数学公式块',
    description: 'LaTeX / KaTeX 块级公式',
    builtin: true,
    content: `$$
E = \\sum_{i=1}^{n} w_i \\cdot x_i
$$
`
  },
  {
    id: 'callout-note',
    name: '提示引用块',
    description: '带强调标题的提示段落',
    builtin: true,
    content: `> **要点提示**
> 在这里补充需要注意的细节、避坑建议或参考链接。
`
  }
];

export const DEFAULT_SETTINGS: AppSettings = {
  themeId: 'paper',
  typography: {
    fontPreset: 'sans',
    customFont: '',
    fontSize: 16,
    lineHeight: 1.78,
    maxWidth: 760,
    paragraphSpacing: 0.95
  },
  typewriterMode: false,
  focusMode: false,
  autoHideChrome: false,
  showWordCount: true,
  customCss: '',
  customThemes: [],
  customSnippets: []
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (!raw) return structuredClone(DEFAULT_SETTINGS);
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...structuredClone(DEFAULT_SETTINGS),
      ...parsed,
      typography: {
        ...DEFAULT_SETTINGS.typography,
        ...(parsed.typography || {})
      },
      customThemes: Array.isArray(parsed.customThemes) ? parsed.customThemes : [],
      customSnippets: Array.isArray(parsed.customSnippets) ? parsed.customSnippets : []
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadDraft(): string | null {
  try {
    return localStorage.getItem(LS_DRAFT_KEY);
  } catch {
    return null;
  }
}

export function saveDraft(content: string): void {
  try {
    localStorage.setItem(LS_DRAFT_KEY, content);
  } catch {
    // ignore storage quota errors
  }
}

export function getAllSnippets(settings: AppSettings): SnippetItem[] {
  return [...BUILTIN_SNIPPETS, ...settings.customSnippets];
}
