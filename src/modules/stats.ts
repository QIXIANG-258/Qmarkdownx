import { parseFrontMatter } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

function countDoc(md: string): { words: number; lines: number; minutes: number } {
  const body = parseFrontMatter(md).body;
  const cjk = (body.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g) || []).length;
  const latin = (
    body
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ')
      .match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []
  ).length;
  const words = cjk + latin;
  const lines = md ? md.split(/\r?\n/).length : 0;
  return { words, lines, minutes: Math.max(1, Math.ceil(words / 360)) };
}

const statsModule: QmxModule = {
  manifest: {
    id: 'stats',
    name: '字数与阅读时长',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '在底部状态栏实时统计中英文混合字数、总行数、预估阅读时长与光标行列。',
    category: 'writing',
    weightHint: '零依赖 ~1 KB'
  },
  setup(ctx) {
    const leftEl = document.createElement('span');
    const rightEl = document.createElement('span');

    const paintStats = () => {
      const s = countDoc(ctx.getMarkdown());
      leftEl.textContent = `${s.words} 字 · ${s.lines} 行 · 约 ${s.minutes} 分钟阅读`;
    };
    const paintCursor = (c: { line: number; col: number }) => {
      rightEl.textContent = `Ln ${c.line}, Col ${c.col}`;
    };

    paintStats();
    paintCursor(ctx.getCursor());

    ctx.registerSlot('statusLeft', leftEl, 10);
    ctx.registerSlot('statusRight', rightEl, 90);
    ctx.on('doc:change', paintStats);
    ctx.on('doc:load', paintStats);
    ctx.on('cursor:change', paintCursor);
  }
};

export default statsModule;
