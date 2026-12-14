import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view';
import { type Range, StateField } from '@codemirror/state';
import { parseFrontMatter } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

class FrontMatterWidget extends WidgetType {
  data: Record<string, string>;
  from: number;
  constructor(data: Record<string, string>, from: number) {
    super();
    this.data = data;
    this.from = from;
  }
  eq(o: FrontMatterWidget): boolean {
    return JSON.stringify(o.data) === JSON.stringify(this.data) && o.from === this.from;
  }
  toDOM(view: EditorView): HTMLElement {
    const card = document.createElement('div');
    card.className = 'cm-qmx-fm-widget';
    card.title = '点击展开编辑 YAML 头部元数据';

    const head = document.createElement('div');
    head.className = 'cm-qmx-fm-head';
    head.innerHTML = '<span>文档属性 · YAML</span><span class="cm-qmx-fm-hint">点击编辑</span>';
    card.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'cm-qmx-fm-grid';
    for (const [k, v] of Object.entries(this.data)) {
      const chip = document.createElement('span');
      chip.className = 'cm-qmx-fm-item';
      const em = document.createElement('em');
      em.textContent = k;
      const val = document.createElement('span');
      val.textContent = v || '—';
      chip.append(em, val);
      grid.appendChild(chip);
    }
    card.appendChild(grid);
    card.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.from + 4 }, scrollIntoView: true });
      view.focus();
    });
    return card;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

function buildFm(state: EditorView['state']): DecorationSet {
  const fm = parseFrontMatter(state.doc.toString());
  if (fm.endLine <= 0 || !Object.keys(fm.data).length) return Decoration.none;
  const from = state.doc.line(1).from;
  const to = state.doc.line(fm.endLine).to;
  if (state.selection.ranges.some((r) => r.from <= to && r.to >= from)) return Decoration.none;
  const decos: Range<Decoration>[] = [
    Decoration.replace({ widget: new FrontMatterWidget(fm.data, from), block: true }).range(from, to)
  ];
  return Decoration.set(decos, true);
}

const frontmatterModule: QmxModule = {
  manifest: {
    id: 'frontmatter',
    name: 'YAML 头部属性卡',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '自动将文章开头的 --- YAML --- 折叠为优雅的属性卡片，适合静态博客与攻略写作。',
    category: 'syntax',
    weightHint: '零依赖 ~2 KB'
  },
  setup(ctx) {
    const field = StateField.define<DecorationSet>({
      create: (s) => (ctx.getActiveView() === 'live' ? buildFm(s) : Decoration.none),
      update: (p, tr) => (tr.docChanged || tr.selection ? (ctx.getActiveView() === 'live' ? buildFm(tr.state) : Decoration.none) : p),
      provide: (f) => EditorView.decorations.from(f)
    });
    ctx.registerEditorExtension(field);
    ctx.registerSnippet({
      id: 'mod-fm:gis-post',
      name: 'GIS 指南攻略头部',
      description: '含 title / date / category / author / summary 的静态站模板',
      builtin: true,
      content: `---\ntitle: 新文章标题\ndate: ${new Date().toISOString().slice(0, 10)}\ntag: 校园攻略\ncategory: 校园生活\nauthor: 憩想\nsummary: 一句话概括这篇攻略。\n---\n\n## 写在前面\n\n`
    });
  }
};

export default frontmatterModule;
