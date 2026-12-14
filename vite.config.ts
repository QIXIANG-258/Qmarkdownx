import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  worker: {
    format: 'es'
  },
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
