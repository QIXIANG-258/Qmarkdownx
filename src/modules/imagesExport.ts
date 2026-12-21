import { downloadBlob, resolveWorkspaceAsset } from '../kernel/fsCore';
import { escapeHtml } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

async function compressToWebP(file: File, quality: number): Promise<Blob> {
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') return file;
  try {
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    const g = canvas.getContext('2d');
    if (!g) return file;
    g.drawImage(bmp, 0, 0);
    bmp.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/webp', Math.min(0.95, Math.max(0.4, quality)))
    );
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function readJsonPath(obj: unknown, path: string): string | null {
  let cur: unknown = obj;
  for (const key of path.split('.').filter(Boolean)) {
    if (cur && typeof cur === 'object' && key in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[key];
    } else {
      return null;
    }
  }
  return typeof cur === 'string' ? cur : null;
}

const imagesExportModule: QmxModule = {
  manifest: {
    id: 'images-export',
    name: '图片托管与导出',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '粘贴图片自动 WebP 压缩（存本地 assets / 自定义图床 Webhook / 内嵌），附裂图检查与独立 HTML / PDF 导出。',
    category: 'io',
    weightHint: '按需压缩与导出',
    settingsSchema: [
      {
        key: 'imageStrategy',
        label: '粘贴图片存储策略',
        description: '选「本地 assets」会优先存入已挂载文件夹的 ./assets/ 目录；选「自定义图床」将 POST 到你填的接口。',
        type: 'select',
        default: 'local',
        options: [
          { label: '本地 ./assets/（最稳，推荐）', value: 'local' },
          { label: '自定义图床 Webhook（R2 / PicGo）', value: 'webhook' },
          { label: 'WebP 内嵌 Data URL（单文件不裂图）', value: 'inline' }
        ]
      },
      { key: 'webpQuality', label: 'WebP 压缩质量 (0.5 - 0.95)', type: 'number', default: 0.85, min: 0.5, max: 0.95, step: 0.05 },
      { key: 'uploadEndpoint', label: '自定义图床上传地址（选 Webhook 时填写）', type: 'string', default: '', placeholder: 'https://your-worker.example.com/upload' },
      { key: 'uploadAuthHeader', label: '图床 Authorization 请求头（选填）', type: 'string', default: '', placeholder: 'Bearer your-token' },
      { key: 'uploadJsonUrlField', label: '图床响应 JSON 的图片 URL 字段路径', type: 'string', default: 'url', placeholder: 'url 或 data.url' }
    ]
  },
  setup(ctx) {
    // 1. Register high-priority Paste Image Handler
    ctx.registerPasteImageHandler(async ({ file, workspaceRoot }) => {
      const strategy = String(ctx.getSetting('imageStrategy') || 'local');
      const quality = Number(ctx.getSetting('webpQuality') || 0.85);
      const compressed = await compressToWebP(file, quality);
      const ext = compressed.type === 'image/webp' ? 'webp' : (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
      const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
      const fileName = `img-${stamp}-${Math.random().toString(36).slice(2, 5)}.${ext}`;

      if (strategy === 'webhook') {
        const endpoint = String(ctx.getSetting('uploadEndpoint') || '').trim();
        if (!endpoint) throw new Error('请先在模块设置中填写自定义图床上传地址');
        const fd = new FormData();
        fd.append('file', compressed, fileName);
        const headers: Record<string, string> = {};
        const auth = String(ctx.getSetting('uploadAuthHeader') || '').trim();
        if (auth) headers['Authorization'] = auth;
        const resp = await fetch(endpoint, { method: 'POST', headers, body: fd });
        if (!resp.ok) throw new Error(`图床返回 HTTP ${resp.status}`);
        const json = await resp.json();
        const urlField = String(ctx.getSetting('uploadJsonUrlField') || 'url');
        const url = readJsonPath(json, urlField);
        if (!url) throw new Error(`图床响应中未找到字段「${urlField}」`);
        return { markdownUrl: url, toast: `图片已上传图床（${Math.round(compressed.size / 1024)} KB）` };
      }

      if (strategy === 'local' && workspaceRoot) {
        const assetsDir = await workspaceRoot.getDirectoryHandle('assets', { create: true });
        const fh = await assetsDir.getFileHandle(fileName, { create: true });
        const w = await fh.createWritable();
        await w.write(compressed);
        await w.close();
        return {
          markdownUrl: `./assets/${fileName}`,
          toast: `已压缩并保存至 ./assets/${fileName}（${Math.round(compressed.size / 1024)} KB）`
        };
      }

      const dataUrl = await blobToDataUrl(compressed);
      return {
        markdownUrl: dataUrl,
        toast:
          strategy === 'local'
            ? '未挂载文件夹，已转为 WebP 内嵌（挂载文件夹后将自动存至 ./assets/）'
            : `已压缩为 WebP 内嵌（${Math.round(compressed.size / 1024)} KB）`
      };
    }, 80);

    // 2. Broken-image checker command
    const checkImages = async () => {
      const md = ctx.getMarkdown();
      const re = /!\[[^\]]*\]\(([^)\s]+)/g;
      const urls: string[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec(md)) !== null) urls.push(m[1]);
      if (!urls.length) {
        ctx.toast('当前文档不包含任何图片引用');
        return;
      }
      let broken = 0;
      const ws = ctx.getWorkspaceRoot();
      for (const u of urls) {
        if (/^data:/.test(u)) continue;
        if (!/^https?:\/\//i.test(u)) {
          const ok = await resolveWorkspaceAsset(u, ws);
          if (!ok) broken++;
        } else {
          const ok = await new Promise<boolean>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = u;
          });
          if (!ok) broken++;
        }
      }
      ctx.toast(
        broken === 0
          ? `图片体检通过：共 ${urls.length} 张图片全部可正常显示`
          : `图片体检发现 ${broken} / ${urls.length} 张图片无法加载，请检查路径或防盗链`
      );
    };

    // 3. Standalone HTML Export (lazy imports reader renderer!)
    const exportHtml = async () => {
      const { renderFullReaderHtml } = await import('./reader');
      const title = ctx.getFileName().replace(/\.md$/i, '');
      let exportCtx = {
        title,
        markdown: ctx.getMarkdown(),
        html: renderFullReaderHtml(ctx.getMarkdown(), ctx.getReaderHooks())
      };
      for (const hook of ctx.getExportHooks()) exportCtx = hook(exportCtx);

      const cs = getComputedStyle(document.documentElement);
      const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
      const docHtml = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(exportCtx.title)}</title>
<style>
  body { margin:0; padding:48px 24px 72px; background:${v('--qmx-bg', '#faf8f4')}; color:${v('--qmx-ink', '#1f2421')}; font-family:${v('--qmx-font-body', 'system-ui,sans-serif')}; font-size:${v('--qmx-font-size', '16px')}; line-height:${v('--qmx-line-height', '1.8')}; }
  article { max-width:${v('--qmx-max-width', '760px')}; margin:0 auto; }
  h1,h2,h3,h4,h5,h6 { font-family:${v('--qmx-font-heading', 'inherit')}; line-height:1.35; margin-top:1.5em; }
  h1 { border-bottom:1px solid ${v('--qmx-border', '#ddd')}; padding-bottom:.3em; }
  a { color:${v('--qmx-accent', '#1d5642')}; }
  code { font-family:${v('--qmx-font-mono', 'monospace')}; background:${v('--qmx-bg-code', '#f1ede4')}; padding:.15em .4em; border-radius:4px; }
  pre { background:${v('--qmx-bg-code', '#f1ede4')}; padding:14px 16px; border-radius:8px; overflow-x:auto; }
  pre code { background:transparent; padding:0; }
  blockquote { margin:1.2em 0; padding:.7em 1.1em; border-left:3px solid ${v('--qmx-quote-bar', '#1d5642')}; background:${v('--qmx-quote-bg', 'rgba(29,86,66,.05)')}; }
  table { width:100%; border-collapse:collapse; margin:1.2em 0; }
  th,td { border:1px solid ${v('--qmx-border', '#ddd')}; padding:8px 12px; text-align:left; }
  img { max-width:100%; border-radius:8px; }
  .qmx-code-copy { display:none; }
</style>
</head>
<body><article>${exportCtx.html}</article></body>
</html>`;
      downloadBlob(docHtml, `${exportCtx.title}.html`, 'text/html;charset=utf-8');
      ctx.toast(`已导出 ${exportCtx.title}.html`);
    };

    const printPdf = async () => {
      if (ctx.getActiveView() !== 'reader') {
        const { renderFullReaderHtml } = await import('./reader');
        const tmp = document.createElement('div');
        tmp.className = 'qmx-print-only';
        tmp.innerHTML = `<article class="qmx-reader-prose">${renderFullReaderHtml(ctx.getMarkdown(), ctx.getReaderHooks())}</article>`;
        document.body.appendChild(tmp);
        window.print();
        tmp.remove();
        return;
      }
      window.print();
    };

    ctx.registerCommand({ id: 'mod-io:check-img', title: '图片防裂图体检（扫描文档内全部图片）', run: checkImages });
    ctx.registerCommand({ id: 'mod-io:export-html', title: '导出独立 HTML 网页', run: exportHtml });
    ctx.registerCommand({ id: 'mod-io:print-pdf', title: '打印 / 导出 PDF', run: printPdf });
  }
};

export default imagesExportModule;
