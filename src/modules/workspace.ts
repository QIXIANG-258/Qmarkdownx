import {
  createDesktopDirHandle,
  desktopPickDirectoryDialog,
  isTauriDesktop,
  tauriInvoke
} from '../kernel/desktopBridge';
import { fsaWindow, supportsFileSystemAccess } from '../kernel/fsCore';
import { escapeHtml } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

const LS_DESKTOP_WS = 'qmarkdownx:desktop:last-workspace:v1';

interface TreeNode {
  name: string;
  path: string;
  kind: 'file' | 'directory';
  handle: FileSystemFileHandle | FileSystemDirectoryHandle;
  children?: TreeNode[];
}

const IGNORED = new Set(['.git', 'node_modules', 'dist', '.next', 'target', '__pycache__']);
const MD_RE = /\.(md|markdown|mdx|txt)$/i;

async function scanDir(dir: FileSystemDirectoryHandle, prefix = '', depth = 0): Promise<TreeNode[]> {
  if (depth > 4) return [];
  const dirs: TreeNode[] = [];
  const files: TreeNode[] = [];
  for await (const [name, handle] of (dir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
    if (name.startsWith('.') && name !== '.github') continue;
    if (handle.kind === 'directory') {
      if (IGNORED.has(name)) continue;
      const children = await scanDir(handle as FileSystemDirectoryHandle, `${prefix}${name}/`, depth + 1);
      if (children.length) {
        dirs.push({ name, path: `${prefix}${name}`, kind: 'directory', handle: handle as FileSystemDirectoryHandle, children });
      }
    } else if (MD_RE.test(name)) {
      files.push({ name, path: `${prefix}${name}`, kind: 'file', handle: handle as FileSystemFileHandle });
    }
  }
  dirs.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  files.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  return [...dirs, ...files];
}

const workspaceModule: QmxModule = {
  manifest: {
    id: 'workspace',
    name: '本地文件夹工作区',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '挂载本机任意文件夹（如 content/ 笔记目录），在左侧浏览文件树、新建并切换 .md。',
    category: 'io',
    weightHint: '零依赖 ~3 KB',
    permissions: ['local-directory']
  },
  setup(ctx) {
    let rootName = '';
    let tree: TreeNode[] = [];
    let paneEl: HTMLElement | null = null;

    const mountDesktopPath = async (dirPath: string, nameOverride?: string, silent = false) => {
      const handle = createDesktopDirHandle(dirPath, nameOverride);
      rootName = handle.name;
      tree = await scanDir(handle);
      ctx.setWorkspaceRoot(rootName, handle);
      try {
        localStorage.setItem(LS_DESKTOP_WS, dirPath);
      } catch {
        // ignore
      }
      renderPane();
      if (!silent) {
        ctx.openSidebar('workspace');
        ctx.toast(`已挂载文件夹：${rootName}`);
      }
    };

    const openFolder = async () => {
      if (isTauriDesktop()) {
        try {
          const picked = await desktopPickDirectoryDialog();
          if (!picked) return;
          await mountDesktopPath(picked.path, picked.name, false);
        } catch (err) {
          ctx.toast(`打开文件夹失败：${(err as Error).message}`);
        }
        return;
      }

      if (typeof fsaWindow.showDirectoryPicker !== 'function') {
        ctx.toast('请使用 Chrome / Edge 浏览器或桌面端以挂载本地文件夹');
        return;
      }
      try {
        const handle = await fsaWindow.showDirectoryPicker({ mode: 'readwrite' });
        rootName = handle.name;
        tree = await scanDir(handle);
        ctx.setWorkspaceRoot(rootName, handle);
        ctx.openSidebar('workspace');
        renderPane();
        ctx.toast(`已挂载文件夹：${rootName}`);
      } catch (err) {
        if ((err as DOMException)?.name !== 'AbortError') {
          ctx.toast(`打开文件夹失败：${(err as Error).message}`);
        }
      }
    };

    const refreshTree = async () => {
      const root = ctx.getWorkspaceRoot();
      if (!root) return;
      tree = await scanDir(root);
      renderPane();
    };

    const createNewMd = async () => {
      const root = ctx.getWorkspaceRoot();
      if (!root) {
        await ctx.runNewFile();
        return;
      }
      const raw = window.prompt('在当前工作区新建 Markdown 文件名：', '新文章.md');
      if (!raw?.trim()) return;
      const clean = raw.trim().replace(/[\\/:*?"<>|]/g, '-');
      const name = clean.endsWith('.md') ? clean : `${clean}.md`;
      // Guard against accidentally overwriting an existing file in the mounted directory
      try {
        const existing = await root.getFileHandle(name, { create: false });
        const openExisting = window.confirm(`文件「${name}」已存在，直接打开它吗？（点击取消则放弃新建）`);
        if (openExisting) {
          const text = await (await existing.getFile()).text();
          ctx.setMarkdown(text, { fileName: existing.name, fileHandle: existing, markDirty: false });
          renderPane();
          ctx.toast(`已打开 ${existing.name}`);
        }
        return;
      } catch {
        // File does not exist yet — safe to create
      }
      const fh = await root.getFileHandle(name, { create: true });
      const initial = `# ${name.replace(/\.md$/i, '')}\n\n`;
      const w = await fh.createWritable();
      await w.write(initial);
      await w.close();
      tree = await scanDir(root);
      ctx.setMarkdown(initial, { fileName: fh.name, fileHandle: fh, markDirty: false });
      renderPane();
      ctx.toast(`已新建 ${fh.name}`);
    };

    const buildList = (nodes: TreeNode[]): HTMLUListElement => {
      const ul = document.createElement('ul');
      ul.className = 'qmx-file-tree';
      for (const n of nodes) {
        const li = document.createElement('li');
        if (n.kind === 'directory') {
          li.className = 'qmx-tree-dir';
          const lbl = document.createElement('div');
          lbl.className = 'qmx-tree-dir-label';
          lbl.textContent = n.name;
          li.appendChild(lbl);
          if (n.children) li.appendChild(buildList(n.children));
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'qmx-tree-file' + (n.name === ctx.getFileName() ? ' is-current' : '');
          btn.textContent = n.name;
          btn.title = n.path;
          btn.addEventListener('click', async () => {
            const fh = n.handle as FileSystemFileHandle;
            const text = await (await fh.getFile()).text();
            ctx.setMarkdown(text, { fileName: fh.name, fileHandle: fh, markDirty: false });
            renderPane();
          });
          li.appendChild(btn);
        }
        ul.appendChild(li);
      }
      return ul;
    };

    const renderPane = () => {
      if (!paneEl) return;
      paneEl.innerHTML = '';
      const bar = document.createElement('div');
      bar.className = 'qmx-files-actions';
      bar.innerHTML = `
        <button type="button" class="qmx-btn qmx-btn-outline" data-open-dir>打开文件夹</button>
        <button type="button" class="qmx-btn qmx-btn-outline" data-new-md>新建 .md</button>
        ${ctx.getWorkspaceRoot() ? '<button type="button" class="qmx-btn qmx-btn-outline" data-refresh-dir title="刷新文件树">刷新</button>' : ''}
      `;
      bar.querySelector('[data-open-dir]')?.addEventListener('click', openFolder);
      bar.querySelector('[data-new-md]')?.addEventListener('click', createNewMd);
      bar.querySelector('[data-refresh-dir]')?.addEventListener('click', () => void refreshTree());
      paneEl.appendChild(bar);

      if (!ctx.getWorkspaceRoot()) {
        const hint = document.createElement('div');
        hint.className = 'qmx-empty-hint';
        hint.innerHTML = supportsFileSystemAccess()
          ? '尚未挂载本地文件夹。<br>点击「打开文件夹」即可浏览并原地读写目录内的 <code>.md</code>。'
          : '当前浏览器不支持目录直读，请改用顶部「打开 / 保存」。';
        paneEl.appendChild(hint);
        return;
      }

      const head = document.createElement('div');
      head.className = 'qmx-tree-dir-label';
      head.textContent = `工作区 · ${escapeHtml(rootName)}`;
      paneEl.appendChild(head);
      if (!tree.length) {
        const empty = document.createElement('div');
        empty.className = 'qmx-empty-hint';
        empty.textContent = '目录内暂无 Markdown 文件。';
        paneEl.appendChild(empty);
      } else {
        paneEl.appendChild(buildList(tree));
      }
    };

    ctx.registerSidebarPanel({
      id: 'workspace',
      title: '文件',
      order: 20,
      render(container) {
        paneEl = container;
        renderPane();
        return () => {
          paneEl = null;
        };
      }
    });

    ctx.on('doc:load', renderPane);
    ctx.registerCommand({ id: 'mod-workspace:open-dir', title: '挂载本地文件夹工作区', run: openFolder });
    ctx.registerCommand({ id: 'mod-workspace:new-file', title: '在当前工作区文件夹新建 .md', run: createNewMd });
    ctx.registerCommand({ id: 'mod-workspace:refresh', title: '刷新文件夹目录树', run: refreshTree });

    // 桌面端启动自动恢复上次打开的本地工作区（无需反复弹窗授权）
    if (isTauriDesktop()) {
      try {
        const lastDir = localStorage.getItem(LS_DESKTOP_WS);
        if (lastDir) {
          void tauriInvoke<boolean>('qmx_path_exists', { path: lastDir, kind: 'directory' }).then((ok) => {
            if (ok) void mountDesktopPath(lastDir, undefined, true);
          });
        }
      } catch {
        // ignore
      }
    }
  }
};

export default workspaceModule;
