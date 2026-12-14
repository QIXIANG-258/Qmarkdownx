import type { WorkspaceFileNode } from './types';

/**
 * Qmarkdownx 本地文件适配器（桌面化抽象层）
 *
 * - 当前 Web / PWA 版本：优先使用浏览器 File System Access API，直接读写本机 `.md` 与文件夹；
 *   对不支持 FSA 的浏览器自动回退为标准文件选择与导出下载。
 * - 未来 Tauri 2 桌面端：仅需替换本文件实现，对接 `@tauri-apps/plugin-fs` 与 `@tauri-apps/plugin-dialog`，
 *   编辑器、主题与插件层零改动。
 */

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

const win = window as WindowWithFSA;

export function supportsFileSystemAccess(): boolean {
  return typeof win.showOpenFilePicker === 'function' && typeof win.showDirectoryPicker === 'function';
}

export interface OpenedFileResult {
  name: string;
  content: string;
  handle?: FileSystemFileHandle;
}

export async function openMarkdownFile(): Promise<OpenedFileResult | null> {
  if (typeof win.showOpenFilePicker === 'function') {
    try {
      const [handle] = await win.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Markdown 文档',
            accept: { 'text/markdown': ['.md', '.markdown', '.mdx', '.txt'] }
          }
        ]
      });
      if (!handle) return null;
      const file = await handle.getFile();
      return {
        name: file.name,
        content: await file.text(),
        handle
      };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  // Fallback for Firefox / Safari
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

export async function saveMarkdownFile(
  content: string,
  suggestedName: string,
  existingHandle?: FileSystemFileHandle
): Promise<{ name: string; handle?: FileSystemFileHandle; method: 'disk' | 'download' } | null> {
  if (existingHandle) {
    const writable = await existingHandle.createWritable();
    await writable.write(content);
    await writable.close();
    return { name: existingHandle.name, handle: existingHandle, method: 'disk' };
  }

  if (typeof win.showSaveFilePicker === 'function') {
    try {
      const handle = await win.showSaveFilePicker({
        suggestedName: suggestedName.endsWith('.md') ? suggestedName : `${suggestedName}.md`,
        types: [
          {
            description: 'Markdown 文档',
            accept: { 'text/markdown': ['.md'] }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return { name: handle.name, handle, method: 'disk' };
    } catch (err) {
      if ((err as DOMException)?.name === 'AbortError') return null;
      throw err;
    }
  }

  downloadTextFile(
    content,
    suggestedName.endsWith('.md') ? suggestedName : `${suggestedName}.md`,
    'text/markdown;charset=utf-8'
  );
  return { name: suggestedName, method: 'download' };
}

export function downloadTextFile(content: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', '.next', 'target', '__pycache__']);
const MD_EXT_RE = /\.(md|markdown|mdx|txt)$/i;

async function scanDirectory(
  dirHandle: FileSystemDirectoryHandle,
  prefix: string,
  depth: number
): Promise<WorkspaceFileNode[]> {
  if (depth > 4) return [];
  const dirs: WorkspaceFileNode[] = [];
  const files: WorkspaceFileNode[] = [];

  for await (const [name, handle] of (dirHandle as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
    if (name.startsWith('.') && name !== '.github') continue;
    if (handle.kind === 'directory') {
      if (IGNORED_DIRS.has(name)) continue;
      const children = await scanDirectory(handle as FileSystemDirectoryHandle, `${prefix}${name}/`, depth + 1);
      if (children.length > 0) {
        dirs.push({
          name,
          path: `${prefix}${name}`,
          kind: 'directory',
          handle: handle as FileSystemDirectoryHandle,
          children
        });
      }
    } else if (MD_EXT_RE.test(name)) {
      files.push({
        name,
        path: `${prefix}${name}`,
        kind: 'file',
        handle: handle as FileSystemFileHandle
      });
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return [...dirs, ...files];
}

export async function openWorkspaceDirectory(): Promise<{
  rootName: string;
  rootHandle: FileSystemDirectoryHandle;
  tree: WorkspaceFileNode[];
} | null> {
  if (typeof win.showDirectoryPicker !== 'function') {
    return null;
  }
  try {
    const rootHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
    const tree = await scanDirectory(rootHandle, '', 0);
    return { rootName: rootHandle.name, rootHandle, tree };
  } catch (err) {
    if ((err as DOMException)?.name === 'AbortError') return null;
    throw err;
  }
}

export async function refreshWorkspaceTree(rootHandle: FileSystemDirectoryHandle): Promise<WorkspaceFileNode[]> {
  return scanDirectory(rootHandle, '', 0);
}

export async function readFileHandle(handle: FileSystemFileHandle): Promise<string> {
  const f = await handle.getFile();
  return f.text();
}

export async function createMarkdownInDirectory(
  rootHandle: FileSystemDirectoryHandle,
  rawName: string,
  initialContent: string
): Promise<FileSystemFileHandle> {
  const clean = rawName.trim().replace(/[\\/:*?"<>|]/g, '-');
  const fileName = clean.endsWith('.md') ? clean : `${clean}.md`;
  const handle = await rootHandle.getFileHandle(fileName, { create: true });
  const writable = await handle.createWritable();
  await writable.write(initialContent);
  await writable.close();
  return handle;
}

/**
 * 粘贴图片支持：
 * - 若已打开本地文件夹，自动保存到 `assets/img-YYYYMMDD-HHmmss.png` 并返回相对路径；
 * - 若处于未绑定文件夹的草稿模式，生成压缩后的 Data URL 以便立即预览。
 */
export async function savePastedImage(
  file: File,
  rootHandle?: FileSystemDirectoryHandle
): Promise<{ markdownUrl: string; previewUrl: string; savedToDisk: boolean }> {
  const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const fileName = `img-${stamp}-${Math.random().toString(36).slice(2, 5)}.${ext}`;

  if (rootHandle) {
    try {
      const assetsDir = await rootHandle.getDirectoryHandle('assets', { create: true });
      const imgHandle = await assetsDir.getFileHandle(fileName, { create: true });
      const writable = await imgHandle.createWritable();
      await writable.write(file);
      await writable.close();
      const previewUrl = URL.createObjectURL(file);
      return {
        markdownUrl: `./assets/${fileName}`,
        previewUrl,
        savedToDisk: true
      };
    } catch {
      // fall back to data URL below
    }
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  return { markdownUrl: dataUrl, previewUrl: dataUrl, savedToDisk: false };
}

/** 从已打开工作区解析相对路径图片（如 `./assets/foo.png`）为本地可预览的 ObjectURL */
const assetUrlCache = new Map<string, string>();

export async function resolveWorkspaceAssetUrl(
  relPath: string,
  rootHandle?: FileSystemDirectoryHandle
): Promise<string | null> {
  if (!rootHandle) return null;
  if (/^(https?:|data:|blob:)/i.test(relPath)) return relPath;
  const normalized = relPath.replace(/^\.\//, '').replace(/^\/+/, '');
  const cacheKey = `${rootHandle.name}:${normalized}`;
  const cached = assetUrlCache.get(cacheKey);
  if (cached) return cached;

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
    assetUrlCache.set(cacheKey, url);
    return url;
  } catch {
    return null;
  }
}
