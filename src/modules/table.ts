import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { type Range, StateField } from '@codemirror/state';
import { parseFrontMatter } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

class TableWidget extends WidgetType {
  raw: string;
  from: number;
  constructor(raw: string, from: number) {
    super();
    this.raw = raw;
    this.from = from;
  }
  eq(o: TableWidget): boolean {
    return o.raw === this.raw && o.from === this.from;
  }
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-qmx-table-widget';
    wrap.title = '点击编辑表格源码';
    wrap.innerHTML = DOMPurify.sanitize(marked.parse(this.raw, { gfm: true }) as string);
    wrap.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.from }, scrollIntoView: true });
      view.focus();
    });
    return wrap;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

function buildTables(state: EditorView['state']): DecorationSet {
  const decos: Range<Decoration>[] = [];
  const doc = state.doc;
  const sel = state.selection.ranges;
  const fm = parseFrontMatter(doc.toString());
  let inFence = false;
  let ln = fm.endLine + 1;

  while (ln <= doc.lines) {
    const line = doc.line(ln);
    const trimmed = line.text.trim();
    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      ln++;
      continue;
    }
    if (
      !inFence &&
      trimmed.includes('|') &&
      ln + 1 <= doc.lines &&
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(doc.line(ln + 1).text)
    ) {
      let end = ln + 1;
      while (end + 1 <= doc.lines && doc.line(end + 1).text.trim().includes('|') && doc.line(end + 1).text.trim() !== '') {
        end++;
      }
      const from = line.from;
      const to = doc.line(end).to;
      if (!sel.some((r) => r.from <= to && r.to >= from)) {
        decos.push(Decoration.replace({ widget: new TableWidget(doc.sliceString(from, to), from), block: true }).range(from, to));
      }
      ln = end + 1;
      continue;
    }
    ln++;
  }
  return Decoration.set(decos, true);
}

const tableModule: QmxModule = {
  manifest: {
    id: 'table',
    name: 'GFM 表格实时预览',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '光标离开表格时在编辑器内直接渲染整洁表格，点击即可回到管道符源码编辑。',
    category: 'syntax',
    weightHint: '懒加载 marked'
  },
  setup(ctx) {
    const field = StateField.define<DecorationSet>({
      create: (s) => (ctx.getActiveView() === 'live' ? buildTables(s) : Decoration.none),
      update: (p, tr) => (tr.docChanged || tr.selection ? (ctx.getActiveView() === 'live' ? buildTables(tr.state) : Decoration.none) : p),
      provide: (f) => EditorView.decorations.from(f)
    });
    ctx.registerEditorExtension(field);
    ctx.registerSnippet({
      id: 'mod-table:3col',
      name: '三列对比表格',
      description: '快速插入标准 Markdown 表格',
      builtin: true,
      content: '| 项目 | 特点 | 建议 |\n| --- | --- | --- |\n| 选项 A | 轻量、响应快 | 日常首选 |\n| 选项 B | 扩展性强 | 按需开启 |\n'
    });
  }
};

export default tableModule;
