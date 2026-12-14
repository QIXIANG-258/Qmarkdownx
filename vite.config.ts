import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          codemirror: [
            '@codemirror/view',
            '@codemirror/state',
            '@codemirror/commands',
            '@codemirror/language',
            '@codemirror/lang-markdown',
            '@codemirror/search',
            '@lezer/common',
            '@lezer/highlight',
            '@lezer/markdown'
          ],
          markdown: ['marked', 'dompurify'],
          katex: ['katex'],
          hljs: ['highlight.js']
        }
      }
    }
  }
});
