import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from '@codemirror/view';
import { type Range, StateField } from '@codemirror/state';
import { escapeHtml, parseFrontMatter } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

function renderTex(tex: string, displayMode: boolean): string {
  try {
    return katex.renderToString(tex.trim(), { displayMode, throwOnError: false, strict: false });
  } catch {
    return `<code>${escapeHtml(tex)}</code>`;
  }
}

class InlineMathWidget extends WidgetType {
  tex: string;
  constructor(tex: string) {
    super();
    this.tex = tex;
  }
  eq(o: InlineMathWidget): boolean {
    return o.tex === this.tex;
  }
  toDOM(): HTMLElement {
    const s = document.createElement('span');
    s.className = 'cm-qmx-math-inline';
    s.innerHTML = renderTex(this.tex, false);
    return s;
  }
}

class BlockMathWidget extends WidgetType {
  tex: string;
  from: number;
  constructor(tex: string, from: number) {
    super();
    this.tex = tex;
    this.from = from;
  }
  eq(o: BlockMathWidget): boolean {
    return o.tex === this.tex && o.from === this.from;
  }
  toDOM(view: EditorView): HTMLElement {
    const div = document.createElement('div');
    div.className = 'cm-qmx-math-block';
    div.title = '点击编辑公式源码';
    div.innerHTML = renderTex(this.tex, true);
    div.addEventListener('mousedown', (e) => {
      e.preventDefault();
      view.dispatch({ selection: { anchor: this.from + 2 }, scrollIntoView: true });
      view.focus();
    });
    return div;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

function buildBlockMath(state: EditorView['state']): DecorationSet {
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
    if (!inFence && trimmed === '$$') {
      let end = ln + 1;
      while (end <= doc.lines && doc.line(end).text.trim() !== '$$') end++;
      if (end <= doc.lines && end > ln + 1) {
        const from = line.from;
        const to = doc.line(end).to;
        const touched = sel.some((r) => r.from <= to && r.to >= from);
        if (!touched) {
          const inner = doc.sliceString(line.to + 1, doc.line(end).from);
          decos.push(Decoration.replace({ widget: new BlockMathWidget(inner, from), block: true }).range(from, to));
        }
        ln = end + 1;
        continue;
      }
    }
    ln++;
  }
  return Decoration.set(decos, true);
}

function createMathExtensions(isLive: () => boolean) {
  const blockField = StateField.define<DecorationSet>({
    create: (s) => (isLive() ? buildBlockMath(s) : Decoration.none),
    update: (prev, tr) => (tr.docChanged || tr.selection ? (isLive() ? buildBlockMath(tr.state) : Decoration.none) : prev),
    provide: (f) => EditorView.decorations.from(f)
  });

  const inlinePlugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.selectionSet || u.viewportChanged) this.decorations = this.build(u.view);
      }
      build(view: EditorView): DecorationSet {
        if (!isLive()) return Decoration.none;
        const decos: Range<Decoration>[] = [];
        const doc = view.state.doc;
        const sel = view.state.selection.ranges;
        const fm = parseFrontMatter(doc.toString());
        const re = /(^|[^\\$`])\$([^\n$`]+?)\$/g;
        const seen = new Set<number>();
        for (const { from, to } of view.visibleRanges) {
          let pos = from;
          while (pos <= to) {
            const line = doc.lineAt(pos);
            pos = line.to + 1;
            if (seen.has(line.number) || line.number <= fm.endLine) continue;
            seen.add(line.number);
            let m: RegExpExecArray | null;
            re.lastIndex = 0;
            while ((m = re.exec(line.text)) !== null) {
              const inner = m[2];
              if (/^\s|\s$/.test(inner)) continue;
              const mFrom = line.from + m.index + m[1].length;
              const mTo = mFrom + inner.length + 2;
              const touched = sel.some((r) => r.from <= mTo && r.to >= mFrom);
              decos.push(
                touched
                  ? Decoration.mark({ class: 'cm-qmx-math-src' }).range(mFrom, mTo)
                  : Decoration.replace({ widget: new InlineMathWidget(inner) }).range(mFrom, mTo)
              );
            }
          }
        }
        return Decoration.set(decos, true);
      }
    },
    { decorations: (v) => v.decorations }
  );

  return [blockField, inlinePlugin];
}

const mathModule: QmxModule = {
  manifest: {
    id: 'math',
    name: 'LaTeX 数学公式',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '按需加载 KaTeX，在写作与阅读视图同时实时渲染 $行内$ 与 $$块级$$ 数学公式。',
    category: 'syntax',
    weightHint: '懒加载 KaTeX (~77 KB gz)'
  },
  setup(ctx) {
    ctx.registerEditorExtension(createMathExtensions(() => ctx.getActiveView() === 'live'));

    // Also plug into Reader Mode automatically when both are enabled!
    ctx.registerReaderHooks({
      preprocessMarkdown({ markdown, blocks }) {
        const codeVault: string[] = [];
        let text = markdown.replace(/(^|\n)(```|~~~)[\s\S]*?\n\2[ \t]*(?=\n|$)/g, (m) => {
          const i = codeVault.push(m) - 1;
          return `\uE000C${i}\uE001`;
        });
        text = text.replace(/`[^`\n]+`/g, (m) => {
          const i = codeVault.push(m) - 1;
          return `\uE000C${i}\uE001`;
        });
        text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, expr: string) => {
          const idx = blocks.push(`<div class="qmx-math-block">${renderTex(expr, true)}</div>`) - 1;
          return `\n\n\uE002BLOCK${idx}\uE003\n\n`;
        });
        text = text.replace(/(^|[^\\$])\$([^\n$]+?)\$/g, (full, p: string, expr: string) => {
          if (/^\s|\s$/.test(expr)) return full;
          const idx = blocks.push(`<span class="qmx-math-inline">${renderTex(expr, false)}</span>`) - 1;
          return `${p}\uE002BLOCK${idx}\uE003`;
        });
        text = text.replace(/\uE000C(\d+)\uE001/g, (_, i: string) => codeVault[Number(i)]);
        return { markdown: text, blocks };
      }
    });

    ctx.registerSnippet({
      id: 'mod-math:block',
      name: '数学公式块',
      description: '插入独立 KaTeX 块级公式',
      builtin: true,
      content: '$$\nE = \\sum_{i=1}^{n} w_i \\cdot x_i\n$$\n'
    });
  }
};

export default mathModule;
