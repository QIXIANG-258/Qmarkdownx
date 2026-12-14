import type { FrontMatterResult, OutlineItem } from './types';

/** 零依赖极简工具集（供微内核与所有模块共享，体积极小） */

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function slugifyHeading(text: string, used: Set<string>): string {
  const base =
    text
      .replace(/[`*_~[\]()]/g, '')
      .replace(/[^\w\u4e00-\u9fff-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'section';
  let candidate = base;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${base}-${n++}`;
  }
  used.add(candidate);
  return candidate;
}

export function parseFrontMatter(markdown: string): FrontMatterResult {
  const normalized = markdown.replace(/^\uFEFF/, '');
  const lines = normalized.split(/\r?\n/);
  if (lines[0]?.trim() !== '---') {
    return { raw: null, data: {}, body: normalized, endLine: 0 };
  }
  let endIdx = -1;
  for (let i = 1; i < Math.min(lines.length, 80); i++) {
    if (lines[i].trim() === '---') {
      endIdx = i;
      break;
    }
  }
  if (endIdx < 1) {
    return { raw: null, data: {}, body: normalized, endLine: 0 };
  }

  const data: Record<string, string> = {};
  for (let i = 1; i < endIdx; i++) {
    const m = lines[i].match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (m) {
      data[m[1].trim()] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }

  return {
    raw: lines.slice(1, endIdx).join('\n'),
    data,
    body: lines.slice(endIdx + 1).join('\n'),
    endLine: endIdx + 1
  };
}

export function extractOutline(markdown: string): OutlineItem[] {
  const fm = parseFrontMatter(markdown);
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  const items: OutlineItem[] = [];
  const used = new Set<string>();
  let inFence = false;

  for (let i = fm.endLine; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*#*$/);
    if (m) {
      const level = m[1].length;
      const text = m[2].replace(/[`*_~]/g, '').trim();
      if (text) {
        items.push({
          level,
          text,
          id: slugifyHeading(text, used),
          line: i + 1
        });
      }
    }
  }
  return items;
}
