/**
 * Qmarkdownx Tauri 2 Desktop Bridge (Zero runtime dependency on Web!)
 *
 * Uses Tauri 2's built-in window.__TAURI_INTERNALS__.invoke when running inside
 * the native desktop shell, while staying 100% inert (0 KB overhead) on the Web.
 *
 * Wraps native OS paths into duck-typed FileSystemFileHandle / FileSystemDirectoryHandle
 * adapters so every existing module (fsCore, workspace, imagesExport, bareLivePreview,
 * reader) gains true native disk I/O with zero duplicate logic.
 */

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

export async function tauriInvoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const internals = window.__TAURI_INTERNALS__;
  if (!internals?.invoke) {
    throw new Error('Not running inside Qmarkdownx Desktop (Tauri)');
  }
  return internals.invoke<T>(cmd, args);
}

export interface DesktopFileResult {
  path: string;
  name: string;
  content: string;
}

export interface DesktopDirEntry {
  name: string;
  path: string;
  kind: 'file' | 'directory';
}

function joinPath(base: string, child: string): string {
  const sep = base.includes('\\') ? '\\' : '/';
  const cleanBase = base.replace(/[\\/]+$/, '');
  const cleanChild = child.replace(/^[\\/]+/, '');
  return `${cleanBase}${sep}${cleanChild}`;
}

function baseName(fullPath: string): string {
  const parts = fullPath.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts[parts.length - 1] || fullPath;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

async function blobOrBytesToBase64(data: Blob | ArrayBuffer | ArrayBufferView | string): Promise<string> {
  let bytes: Uint8Array;
  if (typeof data === 'string') {
    bytes = new TextEncoder().encode(data);
  } else if (data instanceof Blob) {
    bytes = new Uint8Array(await data.arrayBuffer());
  } else if (data instanceof ArrayBuffer) {
    bytes = new Uint8Array(data);
  } else {
    bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export interface DesktopNativeHandleMeta {
  __nativePath: string;
}

/**
 * Duck-typed FileSystemFileHandle backed by native Rust std::fs commands.
 */
export function createDesktopFileHandle(fullPath: string, nameOverride?: string): FileSystemFileHandle {
  const name = nameOverride || baseName(fullPath);
  const handle = {
    kind: 'file' as const,
    name,
    __nativePath: fullPath,
    async getFile(): Promise<File> {
      const { mime, base64 } = await tauriInvoke<{ mime: string; base64: string }>('qmx_read_binary_b64', {
        path: fullPath
      });
      const bytes = base64ToUint8Array(base64);
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return new File([copy.buffer], name, { type: mime });
    },
    async createWritable() {
      let pending: string | Blob | ArrayBuffer | ArrayBufferView = '';
      return {
        async write(data: string | Blob | ArrayBuffer | ArrayBufferView) {
          pending = data;
        },
        async close() {
          if (typeof pending === 'string') {
            await tauriInvoke('qmx_write_text_file', { path: fullPath, content: pending });
          } else {
            const base64 = await blobOrBytesToBase64(pending);
            await tauriInvoke('qmx_write_binary_b64', { path: fullPath, base64 });
          }
        }
      };
    }
  };
  return handle as unknown as FileSystemFileHandle;
}

/**
 * Duck-typed FileSystemDirectoryHandle backed by native Rust std::fs commands.
 */
export function createDesktopDirHandle(dirPath: string, nameOverride?: string): FileSystemDirectoryHandle {
  const name = nameOverride || baseName(dirPath);
  const handle = {
    kind: 'directory' as const,
    name,
    __nativePath: dirPath,
    async getDirectoryHandle(subName: string, opts?: { create?: boolean }): Promise<FileSystemDirectoryHandle> {
      const nextPath = joinPath(dirPath, subName);
      if (opts?.create) {
        await tauriInvoke('qmx_ensure_dir', { path: nextPath });
      } else {
        const exists = await tauriInvoke<boolean>('qmx_path_exists', { path: nextPath, kind: 'directory' });
        if (!exists) throw new Error(`Directory not found: ${nextPath}`);
      }
      return createDesktopDirHandle(nextPath, subName);
    },
    async getFileHandle(fileName: string, opts?: { create?: boolean }): Promise<FileSystemFileHandle> {
      const nextPath = joinPath(dirPath, fileName);
      if (!opts?.create) {
        const exists = await tauriInvoke<boolean>('qmx_path_exists', { path: nextPath, kind: 'file' });
        if (!exists) throw new Error(`File not found: ${nextPath}`);
      }
      return createDesktopFileHandle(nextPath, fileName);
    },
    async *[Symbol.asyncIterator](): AsyncGenerator<[string, FileSystemHandle]> {
      const entries = await tauriInvoke<DesktopDirEntry[]>('qmx_list_dir', { path: dirPath });
      for (const e of entries) {
        const child: FileSystemHandle =
          e.kind === 'directory'
            ? createDesktopDirHandle(e.path, e.name)
            : createDesktopFileHandle(e.path, e.name);
        yield [e.name, child];
      }
    }
  };
  return handle as unknown as FileSystemDirectoryHandle;
}

export function getNativePath(handle?: FileSystemHandle): string | undefined {
  return (handle as (FileSystemHandle & Partial<DesktopNativeHandleMeta>) | undefined)?.__nativePath;
}

export async function desktopOpenMarkdownDialog(): Promise<{
  name: string;
  path: string;
  content: string;
  handle: FileSystemFileHandle;
} | null> {
  const res = await tauriInvoke<DesktopFileResult | null>('qmx_pick_open_file');
  if (!res) return null;
  return {
    name: res.name,
    path: res.path,
    content: res.content,
    handle: createDesktopFileHandle(res.path, res.name)
  };
}

export async function desktopSaveMarkdownDialog(
  content: string,
  suggestedName: string
): Promise<{ name: string; path: string; handle: FileSystemFileHandle } | null> {
  const res = await tauriInvoke<{ path: string; name: string } | null>('qmx_pick_save_file', {
    suggestedName,
    content
  });
  if (!res) return null;
  return {
    name: res.name,
    path: res.path,
    handle: createDesktopFileHandle(res.path, res.name)
  };
}

export async function desktopPickDirectoryDialog(): Promise<{
  name: string;
  path: string;
  handle: FileSystemDirectoryHandle;
} | null> {
  const res = await tauriInvoke<{ path: string; name: string } | null>('qmx_pick_directory');
  if (!res) return null;
  return {
    name: res.name,
    path: res.path,
    handle: createDesktopDirHandle(res.path, res.name)
  };
}

export async function desktopOpenFileByPath(fullPath: string): Promise<{
  name: string;
  path: string;
  content: string;
  handle: FileSystemFileHandle;
} | null> {
  const exists = await tauriInvoke<boolean>('qmx_path_exists', { path: fullPath, kind: 'file' });
  if (!exists) return null;
  const content = await tauriInvoke<string>('qmx_read_text_file', { path: fullPath });
  const name = baseName(fullPath);
  return {
    name,
    path: fullPath,
    content,
    handle: createDesktopFileHandle(fullPath, name)
  };
}

export async function desktopGetStartupFile(): Promise<string | null> {
  if (!isTauriDesktop()) return null;
  try {
    return await tauriInvoke<string | null>('qmx_get_startup_file');
  } catch {
    return null;
  }
}

export function desktopSetWindowTitle(title: string): void {
  if (!isTauriDesktop()) return;
  void tauriInvoke('qmx_set_window_title', { title }).catch(() => {});
}

/* ── Desktop Built-In Local AI (GGUF + Managed llama-server) ── */

export interface DesktopModelInfo {
  id: string;
  name: string;
  filename: string;
  sizeMb: number;
  downloaded: boolean;
  path: string;
  custom: boolean;
}

export interface DesktopAiStatus {
  engineInstalled: boolean;
  running: boolean;
  hasGpu?: boolean;
  port: number | null;
  activeModelId: string | null;
  backend: string | null;
  modelsDir: string;
  models: DesktopModelInfo[];
}

export interface DesktopAiProgress {
  stage: 'engine' | 'model' | 'starting';
  percent: number;
  downloadedMb: number;
  totalMb: number;
  detail: string;
}

export async function desktopAiStatus(): Promise<DesktopAiStatus> {
  return tauriInvoke<DesktopAiStatus>('qmx_local_ai_status');
}

export async function desktopAiDownload(modelId: string, hfMirror?: string): Promise<DesktopAiStatus> {
  return tauriInvoke<DesktopAiStatus>('qmx_local_ai_download', {
    modelId,
    hfMirror: hfMirror || 'https://huggingface.co'
  });
}

export async function desktopAiStart(modelId: string): Promise<DesktopAiStatus> {
  return tauriInvoke<DesktopAiStatus>('qmx_local_ai_start', { modelId });
}

export async function desktopAiStop(): Promise<DesktopAiStatus> {
  return tauriInvoke<DesktopAiStatus>('qmx_local_ai_stop');
}

export async function desktopAiComplete(
  prefix: string,
  suffix: string,
  maxTokens: number,
  stop?: string[]
): Promise<{ text: string; latencyMs: number; cancelled?: boolean }> {
  return tauriInvoke<{ text: string; latencyMs: number; cancelled?: boolean }>('qmx_local_ai_complete', {
    prefix,
    suffix,
    maxTokens,
    stop: stop && stop.length ? stop : undefined
  });
}

export function desktopAiCancel(): void {
  if (!isTauriDesktop()) return;
  void tauriInvoke('qmx_local_ai_cancel').catch(() => {});
}

export async function desktopAiImportGguf(): Promise<DesktopAiStatus> {
  return tauriInvoke<DesktopAiStatus>('qmx_local_ai_import_gguf');
}

export async function desktopAiOpenModelsDir(): Promise<void> {
  await tauriInvoke('qmx_local_ai_open_models_dir');
}

/* ── Desktop Signed Auto-Updater (tauri-plugin-updater · Ed25519) ── */

export interface DesktopUpdateInfo {
  currentVersion: string;
  available: boolean;
  version: string | null;
  date: string | null;
  body: string | null;
}

export interface DesktopUpdateProgress {
  stage: 'downloading' | 'installing' | 'restarting';
  percent: number;
  downloadedMb: number;
  totalMb: number;
  detail: string;
}

export async function desktopCheckUpdate(): Promise<DesktopUpdateInfo> {
  return tauriInvoke<DesktopUpdateInfo>('qmx_updater_check');
}

export async function desktopInstallUpdate(): Promise<void> {
  await tauriInvoke('qmx_updater_install');
}
