import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const ROUTE_SHELLS: Array<{ dir: string; title: string; canonical: string }> = [
  {
    dir: 'guide',
    title: '使用指南 — Qmarkdownx',
    canonical: 'https://qmarkdownx.qxtime.dev/guide'
  },
  {
    dir: 'docs',
    title: '使用指南 — Qmarkdownx',
    canonical: 'https://qmarkdownx.qxtime.dev/guide'
  },
  {
    dir: 'editor',
    title: '在线编辑器 — Qmarkdownx',
    canonical: 'https://qmarkdownx.qxtime.dev/editor'
  },
  {
    dir: 'app',
    title: '在线编辑器 — Qmarkdownx',
    canonical: 'https://qmarkdownx.qxtime.dev/editor'
  }
];

function emitStaticRouteShells(): Plugin {
  return {
    name: 'qmarkdownx-static-route-shells',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) return;
      const baseHtml = fs.readFileSync(indexFile, 'utf8');
      for (const r of ROUTE_SHELLS) {
        const outDir = path.join(distDir, r.dir);
        fs.mkdirSync(outDir, { recursive: true });
        const html = baseHtml
          .replace(/<title>[^<]*<\/title>/, `<title>${r.title}</title>`)
          .replace(
            /<link rel="canonical" href="[^"]*"\s*\/?>/,
            `<link rel="canonical" href="${r.canonical}" />`
          );
        fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
      }
    }
  };
}

export default defineConfig({
  base: '/',
  plugins: [emitStaticRouteShells()],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        // Keep core CodeMirror clean; all heavy libraries (katex, hljs, marked, language-data)
        // are dynamically imported ONLY by their optional modules!
        manualChunks(id) {
          const isCoreCm =
            id.includes('node_modules/@codemirror/view') ||
            id.includes('node_modules/@codemirror/state') ||
            id.includes('node_modules/@codemirror/commands') ||
            id.includes('node_modules/@codemirror/language/') ||
            id.includes('node_modules/@codemirror/lang-markdown') ||
            id.includes('node_modules/@codemirror/search') ||
            id.includes('node_modules/@lezer/common') ||
            id.includes('node_modules/@lezer/highlight') ||
            id.includes('node_modules/@lezer/lr') ||
            id.includes('node_modules/@lezer/markdown');
          if (isCoreCm) return 'core-cm';
          if (id.includes('node_modules/katex')) return 'mod-vendor-katex';
          if (id.includes('node_modules/highlight.js')) return 'mod-vendor-hljs';
          if (id.includes('node_modules/marked') || id.includes('node_modules/dompurify')) {
            return 'mod-vendor-marked';
          }
          return undefined;
        }
      }
    }
  }
});
