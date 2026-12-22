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
    leftEl.className = 'qmx-stat-summary';
    const wordsEl = document.createElement('span');
    wordsEl.className = 'qmx-stat-item';
    const sep1 = document.createElement('span');
    sep1.className = 'qmx-stat-sep';
    sep1.setAttribute('data-sep', '1');
    sep1.setAttribute('aria-hidden', 'true');
    sep1.textContent = ' · ';
    const linesEl = document.createElement('span');
    linesEl.className = 'qmx-stat-item';
    const sep2 = document.createElement('span');
    sep2.className = 'qmx-stat-sep';
    sep2.setAttribute('data-sep', '2');
    sep2.setAttribute('aria-hidden', 'true');
    sep2.textContent = ' · ';
    const minsEl = document.createElement('span');
    minsEl.className = 'qmx-stat-item';
    leftEl.append(wordsEl, sep1, linesEl, sep2, minsEl);

    const rightEl = document.createElement('span');
    rightEl.className = 'qmx-stat-cursor';

    const paintStats = () => {
      const s = countDoc(ctx.getMarkdown());
      wordsEl.textContent = `${s.words} 字`;
      linesEl.textContent = `${s.lines} 行`;
      minsEl.textContent = `约 ${s.minutes} 分钟阅读`;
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
