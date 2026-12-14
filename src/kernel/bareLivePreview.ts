import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from '@codemirror/view';
import { Compartment, type Extension, type Range, StateEffect, StateField } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { parseFrontMatter } from './mdLite';
import { resolveWorkspaceAsset } from './fsCore';

/** 本体极简实时渲染层（零 KaTeX / 零 Marked / 零 Highlight.js 依赖） */
export const livePreviewCompartment = new Compartment();

export const setWorkspaceHandleEffect = StateEffect.define<FileSystemDirectoryHandle | undefined>();

export const workspaceHandleField = StateField.define<FileSystemDirectoryHandle | undefined>({
  create: () => undefined,
  update(val, tr) {
    for (const e of tr.effects) {
      if (e.is(setWorkspaceHandleEffect)) return e.value;
    }
    return val;
  }
});

function selectionTouches(view: EditorView, from: number, to: number): boolean {
  for (const r of view.state.selection.ranges) {
    if (r.from <= to && r.to >= from) return true;
  }
  return false;
}

class HrWidget extends WidgetType {
  toDOM(): HTMLElement {
    const el = document.createElement('span');
    el.className = 'cm-qmx-hr-widget';
    el.setAttribute('aria-hidden', 'true');
    return el;
  }
  ignoreEvent(): boolean {
    return false;
  }
}

class CheckboxWidget extends WidgetType {
  checked: boolean;
  pos: number;
  constructor(checked: boolean, pos: number) {
    super();
    this.checked = checked;
    this.pos = pos;
  }
  eq(other: CheckboxWidget): boolean {
    return other.checked === this.checked && other.pos === this.pos;
  }
  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.className = 'cm-qmx-checkbox';
    input.checked = this.checked;
    input.setAttribute('aria-label', this.checked ? '已完成任务' : '未完成任务');
    input.addEventListener('mousedown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      view.dispatch({
        changes: { from: this.pos, to: this.pos + 3, insert: this.checked ? '[ ]' : '[x]' }
      });
    });
    return input;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

class ImagePreviewWidget extends WidgetType {
  alt: string;
  src: string;
  rootHandle?: FileSystemDirectoryHandle;
  constructor(alt: string, src: string, rootHandle?: FileSystemDirectoryHandle) {
    super();
    this.alt = alt;
    this.src = src;
    this.rootHandle = rootHandle;
  }
  eq(other: ImagePreviewWidget): boolean {
    return other.src === this.src && other.alt === this.alt && other.rootHandle === this.rootHandle;
  }
  toDOM(): HTMLElement {
    const fig = document.createElement('span');
    fig.className = 'cm-qmx-img-wrap';
    const img = document.createElement('img');
    img.alt = this.alt || 'image';
    img.loading = 'lazy';
    fig.appendChild(img);

    if (this.alt) {
      const cap = document.createElement('span');
      cap.className = 'cm-qmx-img-cap';
      cap.textContent = this.alt;
      fig.appendChild(cap);
    }

    if (/^(https?:|data:|blob:)/i.test(this.src)) {
      img.src = this.src;
    } else if (this.rootHandle) {
      resolveWorkspaceAsset(this.src, this.rootHandle).then((url) => {
        if (url) img.src = url;
        else fig.classList.add('is-broken');
      });
    } else {
      img.src = this.src;
    }
    img.onerror = () => fig.classList.add('is-broken');
    return fig;
  }
  ignoreEvent(): boolean {
    return false;
  }
}

function buildBareDecorations(view: EditorView): DecorationSet {
  const decos: Range<Decoration>[] = [];
  const doc = view.state.doc;
  const tree = syntaxTree(view.state);
  const rootHandle = view.state.field(workspaceHandleField, false);
  const fm = parseFrontMatter(doc.toString());

  const fencedLines = new Set<number>();
  tree.iterate({
    enter(node) {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
        const sLine = doc.lineAt(node.from).number;
        const eLine = doc.lineAt(node.to).number;
        for (let ln = sLine; ln <= eLine; ln++) {
          fencedLines.add(ln);
          const line = doc.line(ln);
          const cls =
            ln === sLine
              ? 'cm-qmx-codeblock-line cm-qmx-codeblock-start'
              : ln === eLine
                ? 'cm-qmx-codeblock-line cm-qmx-codeblock-end'
                : 'cm-qmx-codeblock-line';
          decos.push(Decoration.line({ class: cls }).range(line.from));
        }
      }
    }
  });

  const visited = new Set<number>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      pos = line.to + 1;
      if (visited.has(line.number)) continue;
      visited.add(line.number);

      if (line.number <= fm.endLine) {
        decos.push(Decoration.line({ class: 'cm-qmx-fm-raw-line' }).range(line.from));
        continue;
      }
      if (fencedLines.has(line.number)) continue;

      const text = line.text;
      const activeLine = selectionTouches(view, line.from, line.to);

      // 标题
      const hMatch = text.match(/^(#{1,6})(\s+)/);
      if (hMatch) {
        decos.push(Decoration.line({ class: `cm-qmx-heading cm-qmx-h${hMatch[1].length}` }).range(line.from));
        const markEnd = line.from + hMatch[0].length;
        decos.push(
          activeLine
            ? Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, markEnd)
            : Decoration.replace({}).range(line.from, markEnd)
        );
      }

      // 引用
      const qMatch = text.match(/^(\s*>\s?)/);
      if (qMatch) {
        decos.push(Decoration.line({ class: 'cm-qmx-quote' }).range(line.from));
        const qEnd = line.from + qMatch[1].length;
        decos.push(
          activeLine
            ? Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, qEnd)
            : Decoration.replace({}).range(line.from, qEnd)
        );
      }

      // 分割线
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(text)) {
        decos.push(
          activeLine
            ? Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, line.to)
            : Decoration.replace({ widget: new HrWidget() }).range(line.from, line.to)
        );
        continue;
      }

      // 任务框
      const taskMatch = text.match(/^(\s*[-*+]\s+)(\[[ xX]\])/);
      if (taskMatch) {
        const boxStart = line.from + taskMatch[1].length;
        const checked = taskMatch[2].toLowerCase() === '[x]';
        decos.push(Decoration.replace({ widget: new CheckboxWidget(checked, boxStart) }).range(boxStart, boxStart + 3));
        if (checked) decos.push(Decoration.line({ class: 'cm-qmx-task-done' }).range(line.from));
      }
    }
  }

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        const line = doc.lineAt(node.from);
        if (line.number <= fm.endLine || fencedLines.has(line.number)) return;

        if (node.name === 'StrongEmphasis') {
          decos.push(Decoration.mark({ class: 'cm-qmx-strong' }).range(node.from, node.to));
          if (!selectionTouches(view, node.from, node.to) && node.to - node.from > 4) {
            decos.push(Decoration.replace({}).range(node.from, node.from + 2));
            decos.push(Decoration.replace({}).range(node.to - 2, node.to));
          }
        } else if (node.name === 'Emphasis') {
          decos.push(Decoration.mark({ class: 'cm-qmx-em' }).range(node.from, node.to));
          if (!selectionTouches(view, node.from, node.to) && node.to - node.from > 2) {
            decos.push(Decoration.replace({}).range(node.from, node.from + 1));
            decos.push(Decoration.replace({}).range(node.to - 1, node.to));
          }
        } else if (node.name === 'Strikethrough') {
          decos.push(Decoration.mark({ class: 'cm-qmx-strike' }).range(node.from, node.to));
          if (!selectionTouches(view, node.from, node.to) && node.to - node.from > 4) {
            decos.push(Decoration.replace({}).range(node.from, node.from + 2));
            decos.push(Decoration.replace({}).range(node.to - 2, node.to));
          }
        } else if (node.name === 'InlineCode') {
          decos.push(Decoration.mark({ class: 'cm-qmx-inline-code' }).range(node.from, node.to));
          if (!selectionTouches(view, node.from, node.to)) {
            const raw = doc.sliceString(node.from, node.to);
            const tm = raw.match(/^(`+)([\s\S]*?)(`+)$/);
            if (tm && tm[1].length === tm[3].length) {
              decos.push(Decoration.replace({}).range(node.from, node.from + tm[1].length));
              decos.push(Decoration.replace({}).range(node.to - tm[1].length, node.to));
            }
          }
        } else if (node.name === 'Link') {
          const raw = doc.sliceString(node.from, node.to);
          const lm = raw.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
          if (lm) {
            const tStart = node.from + 1;
            const tEnd = tStart + lm[1].length;
            decos.push(
              Decoration.mark({
                class: 'cm-qmx-link',
                attributes: { 'data-href': lm[2], title: `Ctrl+点击打开：${lm[2]}` }
              }).range(tStart, tEnd)
            );
            if (!selectionTouches(view, node.from, node.to)) {
              decos.push(Decoration.replace({}).range(node.from, tStart));
              decos.push(Decoration.replace({}).range(tEnd, node.to));
            }
          }
        } else if (node.name === 'Image') {
          const raw = doc.sliceString(node.from, node.to);
          const im = raw.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
          if (im && !selectionTouches(view, node.from, node.to)) {
            decos.push(
              Decoration.replace({
                widget: new ImagePreviewWidget(im[1], im[2], rootHandle)
              }).range(node.from, node.to)
            );
          }
        }
      }
    });
  }

  return Decoration.set(decos, true);
}

const bareLivePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildBareDecorations(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        update.transactions.some((tr) => tr.effects.some((e) => e.is(setWorkspaceHandleEffect)))
      ) {
        this.decorations = buildBareDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations }
);

export function createBareLivePreview(enabled: boolean): Extension {
  return enabled ? bareLivePreviewPlugin : [];
}
