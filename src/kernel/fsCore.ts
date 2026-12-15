/**
 * Qmarkdownx 本体文件读写适配器（桌面化单文件抽象层）
 * 仅保留极简「打开/保存单个 .md + 工作区相对路径图片解析 + 下载」。
 * 文件夹扫描、图片压缩上传与 HTML/PDF 导出均已解耦为独立可选模块。
 */

import {
  desktopOpenMarkdownDialog,
  desktopSaveMarkdownDialog,
  isTauriDesktop
} from './desktopBridge';

interface WindowWithFSA extends Window {
  showOpenFilePicker?: (opts?: {
    multiple?: boolean;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (opts?: {
    suggestedName?: string;
    types?: Array<{ description?: string; accept: Record<string, string[]> }>;
  }) => Promise<FileSystemFileHandle>;
  showDirectoryPicker?: (opts?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

export const fsaWindow = window as WindowWithFSA;

export function supportsFileSystemAccess(): boolean {
  return isTauriDesktop() || typeof fsaWindow.showOpenFilePicker === 'function';
}

export async function openLocalMarkdown(): Promise<{
  name: string;
  content: string;
  handle?: FileSystemFileHandle;
} | null> {
  if (isTauriDesktop()) {
    const res = await desktopOpenMarkdownDialog();
    return res ? { name: res.name, content: res.content, handle: res.handle } : null;
  }

  if (typeof fsaWindow.showOpenFilePicker === 'function') {
    try {
      const [handle] = await fsaWindow.showOpenFilePicker({
        multiple: false,
        types: [{ description: 'Markdown 文档', accept: { 'text/markdown': ['.md', '.markdown', '.mdx', '.txt'] } }]
      });
      if (!handle) return null;
      const file = await handle.getFile();
      return { name: file.name, content: await file.text(), handle };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.md,.markdown,.txt,text/markdown';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      resolve({ name: file.name, content: await file.text() });
    };
    input.click();
  });
}

export async function saveLocalMarkdown(
  content: string,
  suggestedName: string,
  existingHandle?: FileSystemFileHandle
): Promise<{ name: string; handle?: FileSystemFileHandle; method: 'disk' | 'download' } | null> {
  if (existingHandle) {
    const w = await existingHandle.createWritable();
    await w.write(content);
    await w.close();
    return { name: existingHandle.name, handle: existingHandle, method: 'disk' };
  }

  if (isTauriDesktop()) {
    const saved = await desktopSaveMarkdownDialog(content, suggestedName);
    return saved ? { name: saved.name, handle: saved.handle, method: 'disk' } : null;
  }

  if (typeof fsaWindow.showSaveFilePicker === 'function') {
    try {
      const handle = await fsaWindow.showSaveFilePicker({
        suggestedName: suggestedName.endsWith('.md') ? suggestedName : `${suggestedName}.md`,
        types: [{ description: 'Markdown 文档', accept: { 'text/markdown': ['.md'] } }]
      });
      const w = await handle.createWritable();
      await w.write(content);
      await w.close();
      return { name: handle.name, handle, method: 'disk' };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  downloadBlob(content, suggestedName.endsWith('.md') ? suggestedName : `${suggestedName}.md`, 'text/markdown;charset=utf-8');
  return { name: suggestedName, method: 'download' };
}

export function downloadBlob(content: string | Blob, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const assetUrlCache = new Map<string, string>();

export async function resolveWorkspaceAsset(
  relPath: string,
  rootHandle?: FileSystemDirectoryHandle
): Promise<string | null> {
  if (!rootHandle) return null;
  if (/^(https?:|data:|blob:)/i.test(relPath)) return relPath;
  const normalized = relPath.replace(/^\.\//, '').replace(/^\/+/, '');
  const key = `${rootHandle.name}:${normalized}`;
  const hit = assetUrlCache.get(key);
  if (hit) return hit;

  try {
    const parts = normalized.split('/').filter(Boolean);
    if (!parts.length) return null;
    let dir = rootHandle;
    for (let i = 0; i < parts.length - 1; i++) {
      dir = await dir.getDirectoryHandle(parts[i]);
    }
    const fh = await dir.getFileHandle(parts[parts.length - 1]);
    const file = await fh.getFile();
    const url = URL.createObjectURL(file);
    assetUrlCache.set(key, url);
    return url;
  } catch {
    return null;
  }
}
