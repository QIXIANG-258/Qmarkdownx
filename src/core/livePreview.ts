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
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { parseFrontMatter, renderKatexSafe } from './markdown';
import { resolveWorkspaceAssetUrl } from './fsAdapter';

/** 用于动态切换 Live Preview 开关与工作区图片解析上下文 */
export const livePreviewCompartment = new Compartment();
export const focusModeCompartment = new Compartment();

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

function selectionTouchesRange(view: EditorView, from: number, to: number): boolean {
  for (const r of view.state.selection.ranges) {
    if (r.from <= to && r.to >= from) return true;
  }
  return false;
}

function selectionOnLine(view: EditorView, lineFrom: number, lineTo: number): boolean {
  for (const r of view.state.selection.ranges) {
    if (r.from <= lineTo && r.to >= lineFrom) return true;
  }
  return false;
}

function stateSelectionTouches(
  ranges: readonly { from: number; to: number }[],
  from: number,
  to: number
): boolean {
  for (const r of ranges) {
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
      const next = this.checked ? '[ ]' : '[x]';
      view.dispatch({
        changes: { from: this.pos, to: this.pos + 3, insert: next }
      });
    });
    return input;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

class InlineMathWidget extends WidgetType {
  tex: string;
  constructor(tex: string) {
    super();
    this.tex = tex;
  }
  eq(other: InlineMathWidget): boolean {
    return other.tex === this.tex;
  }
  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-qmx-math-inline';
    span.innerHTML = renderKatexSafe(this.tex, false);
    return span;
  }
  ignoreEvent(): boolean {
    return false;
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
      resolveWorkspaceAssetUrl(this.src, this.rootHandle).then((resolved) => {
        if (resolved) img.src = resolved;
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

class BlockMathWidget extends WidgetType {
  tex: string;
  from: number;
  constructor(tex: string, from: number) {
    super();
    this.tex = tex;
    this.from = from;
  }
  eq(other: BlockMathWidget): boolean {
    return other.tex === this.tex && other.from === this.from;
  }
  toDOM(view: EditorView): HTMLElement {
    const div = document.createElement('div');
    div.className = 'cm-qmx-math-block';
    div.title = '点击编辑公式源码';
    div.innerHTML = renderKatexSafe(this.tex, true);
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

class TablePreviewWidget extends WidgetType {
  rawMarkdown: string;
  from: number;
  constructor(rawMarkdown: string, from: number) {
    super();
    this.rawMarkdown = rawMarkdown;
    this.from = from;
  }
  eq(other: TablePreviewWidget): boolean {
    return other.rawMarkdown === this.rawMarkdown && other.from === this.from;
  }
  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('div');
    wrap.className = 'cm-qmx-table-widget';
    wrap.title = '点击编辑表格源码';
    const parsed = marked.parse(this.rawMarkdown, { gfm: true }) as string;
    wrap.innerHTML = DOMPurify.sanitize(parsed);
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

class FrontMatterWidget extends WidgetType {
  data: Record<string, string>;
  from: number;
  constructor(data: Record<string, string>, from: number) {
    super();
    this.data = data;
    this.from = from;
  }
  eq(other: FrontMatterWidget): boolean {
    return JSON.stringify(other.data) === JSON.stringify(this.data) && other.from === this.from;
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
      chip.appendChild(em);
      chip.appendChild(val);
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

/**
 * StateField：负责跨行块级实时替换（YAML 头部卡片、$$ 块级公式、GFM 表格）
 * 严格遵循 CodeMirror 6 规则：block replace decoration 仅在 StateField 中构造。
 */
function buildBlockDecorations(state: EditorView['state']): DecorationSet {
  const decos: Range<Decoration>[] = [];
  const doc = state.doc;
  const sel = state.selection.ranges;
  const fullText = doc.toString();

  // 1. YAML Front-Matter 卡片
  const fm = parseFrontMatter(fullText);
  let startLineNum = 1;
  if (fm.endLine > 0 && Object.keys(fm.data).length > 0) {
    const from = doc.line(1).from;
    const to = doc.line(fm.endLine).to;
    if (!stateSelectionTouches(sel, from, to)) {
      decos.push(
        Decoration.replace({
          widget: new FrontMatterWidget(fm.data, from),
          block: true
        }).range(from, to)
      );
    }
    startLineNum = fm.endLine + 1;
  }

  // 2. 扫描块级公式 $$...$$ 与 GFM 表格（自动跳过围栏代码块）
  let inFence = false;
  let lineNo = startLineNum;
  const totalLines = doc.lines;

  while (lineNo <= totalLines) {
    const line = doc.line(lineNo);
    const trimmed = line.text.trim();

    if (/^(```|~~~)/.test(trimmed)) {
      inFence = !inFence;
      lineNo++;
      continue;
    }
    if (inFence) {
      lineNo++;
      continue;
    }

    // 块级数学公式 $$ ... $$
    if (trimmed === '$$') {
      let endNo = lineNo + 1;
      while (endNo <= totalLines && doc.line(endNo).text.trim() !== '$$') {
        endNo++;
      }
      if (endNo <= totalLines && endNo > lineNo + 1) {
        const from = line.from;
        const to = doc.line(endNo).to;
        if (!stateSelectionTouches(sel, from, to)) {
          const inner = doc.sliceString(line.to + 1, doc.line(endNo).from);
          decos.push(
            Decoration.replace({
              widget: new BlockMathWidget(inner, from),
              block: true
            }).range(from, to)
          );
        }
        lineNo = endNo + 1;
        continue;
      }
    }

    // GFM 表格检测：当前行含 | 且下一行是 | --- | 分隔行
    if (
      trimmed.includes('|') &&
      lineNo + 1 <= totalLines &&
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(doc.line(lineNo + 1).text)
    ) {
      let endNo = lineNo + 1;
      while (
        endNo + 1 <= totalLines &&
        doc.line(endNo + 1).text.trim().includes('|') &&
        doc.line(endNo + 1).text.trim() !== ''
      ) {
        endNo++;
      }
      const from = line.from;
      const to = doc.line(endNo).to;
      if (!stateSelectionTouches(sel, from, to)) {
        const rawTable = doc.sliceString(from, to);
        decos.push(
          Decoration.replace({
            widget: new TablePreviewWidget(rawTable, from),
            block: true
          }).range(from, to)
        );
      }
      lineNo = endNo + 1;
      continue;
    }

    lineNo++;
  }

  return Decoration.set(decos, true);
}

const blockLivePreviewField = StateField.define<DecorationSet>({
  create(state) {
    return buildBlockDecorations(state);
  },
  update(prev, tr) {
    if (tr.docChanged || tr.selection) {
      return buildBlockDecorations(tr.state);
    }
    return prev;
  },
  provide: (f) => EditorView.decorations.from(f)
});

/** ViewPlugin：负责行内与单行实时渲染（标题、引用、加粗、斜体、代码、链接、任务框、行内公式、图片） */
function buildInlineDecorations(view: EditorView): DecorationSet {
  const decos: Range<Decoration>[] = [];
  const doc = view.state.doc;
  const tree = syntaxTree(view.state);
  const rootHandle = view.state.field(workspaceHandleField, false);
  const fm = parseFrontMatter(doc.toString());

  // 记录可视区域内的围栏代码块行，避免误处理其中的语法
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

  // 逐行处理标题、引用、分割线、任务清单、行内公式
  const visitedLines = new Set<number>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = doc.lineAt(pos);
      pos = line.to + 1;
      if (visitedLines.has(line.number)) continue;
      visitedLines.add(line.number);

      if (line.number <= fm.endLine) {
        decos.push(Decoration.line({ class: 'cm-qmx-fm-raw-line' }).range(line.from));
        continue;
      }
      if (fencedLines.has(line.number)) continue;

      const text = line.text;
      const activeLine = selectionOnLine(view, line.from, line.to);

      // 标题 # ~ ######
      const hMatch = text.match(/^(#{1,6})(\s+)/);
      if (hMatch) {
        const lv = hMatch[1].length;
        decos.push(Decoration.line({ class: `cm-qmx-heading cm-qmx-h${lv}` }).range(line.from));
        const markEnd = line.from + hMatch[0].length;
        if (!activeLine) {
          decos.push(Decoration.replace({}).range(line.from, markEnd));
        } else {
          decos.push(Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, markEnd));
        }
      }

      // 引用 >
      const qMatch = text.match(/^(\s*>\s?)/);
      if (qMatch) {
        decos.push(Decoration.line({ class: 'cm-qmx-quote' }).range(line.from));
        const qEnd = line.from + qMatch[1].length;
        if (!activeLine) {
          decos.push(Decoration.replace({}).range(line.from, qEnd));
        } else {
          decos.push(Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, qEnd));
        }
      }

      // 分割线 --- / *** / ___
      if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(text)) {
        if (!activeLine) {
          decos.push(Decoration.replace({ widget: new HrWidget() }).range(line.from, line.to));
        } else {
          decos.push(Decoration.mark({ class: 'cm-qmx-syntax' }).range(line.from, line.to));
        }
        continue;
      }

      // 任务清单 - [ ] / - [x]
      const taskMatch = text.match(/^(\s*[-*+]\s+)(\[[ xX]\])/);
      if (taskMatch) {
        const boxStart = line.from + taskMatch[1].length;
        const boxEnd = boxStart + 3;
        const checked = taskMatch[2].toLowerCase() === '[x]';
        decos.push(
          Decoration.replace({ widget: new CheckboxWidget(checked, boxStart) }).range(boxStart, boxEnd)
        );
        if (checked) {
          decos.push(Decoration.line({ class: 'cm-qmx-task-done' }).range(line.from));
        }
      }

      // 行内数学公式 $...$（避开反引号内）
      const inlineMathRe = /(^|[^\\$`])\$([^\n$`]+?)\$/g;
      let m: RegExpExecArray | null;
      while ((m = inlineMathRe.exec(text)) !== null) {
        const inner = m[2];
        if (/^\s|\s$/.test(inner)) continue;
        const mFrom = line.from + m.index + m[1].length;
        const mTo = mFrom + inner.length + 2;
        if (!selectionTouchesRange(view, mFrom, mTo)) {
          decos.push(Decoration.replace({ widget: new InlineMathWidget(inner) }).range(mFrom, mTo));
        } else {
          decos.push(Decoration.mark({ class: 'cm-qmx-math-src' }).range(mFrom, mTo));
        }
      }
    }
  }

  // 借助 Lezer Markdown 语法树精准修饰行内元素
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter(node) {
        const line = doc.lineAt(node.from);
        if (line.number <= fm.endLine || fencedLines.has(line.number)) return;

        if (node.name === 'StrongEmphasis') {
          decos.push(Decoration.mark({ class: 'cm-qmx-strong' }).range(node.from, node.to));
          if (!selectionTouchesRange(view, node.from, node.to)) {
            if (node.to - node.from > 4) {
              decos.push(Decoration.replace({}).range(node.from, node.from + 2));
              decos.push(Decoration.replace({}).range(node.to - 2, node.to));
            }
          }
        } else if (node.name === 'Emphasis') {
          decos.push(Decoration.mark({ class: 'cm-qmx-em' }).range(node.from, node.to));
          if (!selectionTouchesRange(view, node.from, node.to)) {
            if (node.to - node.from > 2) {
              decos.push(Decoration.replace({}).range(node.from, node.from + 1));
              decos.push(Decoration.replace({}).range(node.to - 1, node.to));
            }
          }
        } else if (node.name === 'Strikethrough') {
          decos.push(Decoration.mark({ class: 'cm-qmx-strike' }).range(node.from, node.to));
          if (!selectionTouchesRange(view, node.from, node.to)) {
            if (node.to - node.from > 4) {
              decos.push(Decoration.replace({}).range(node.from, node.from + 2));
              decos.push(Decoration.replace({}).range(node.to - 2, node.to));
            }
          }
        } else if (node.name === 'InlineCode') {
          decos.push(Decoration.mark({ class: 'cm-qmx-inline-code' }).range(node.from, node.to));
          if (!selectionTouchesRange(view, node.from, node.to)) {
            const raw = doc.sliceString(node.from, node.to);
            const tickMatch = raw.match(/^(`+)([\s\S]*?)(`+)$/);
            if (tickMatch && tickMatch[1].length === tickMatch[3].length) {
              const len = tickMatch[1].length;
              decos.push(Decoration.replace({}).range(node.from, node.from + len));
              decos.push(Decoration.replace({}).range(node.to - len, node.to));
            }
          }
        } else if (node.name === 'Link') {
          const raw = doc.sliceString(node.from, node.to);
          const lm = raw.match(/^\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
          if (lm) {
            const textStart = node.from + 1;
            const textEnd = textStart + lm[1].length;
            decos.push(
              Decoration.mark({
                class: 'cm-qmx-link',
                attributes: { 'data-href': lm[2], title: `Ctrl+点击打开：${lm[2]}` }
              }).range(textStart, textEnd)
            );
            if (!selectionTouchesRange(view, node.from, node.to)) {
              decos.push(Decoration.replace({}).range(node.from, textStart));
              decos.push(Decoration.replace({}).range(textEnd, node.to));
            }
          }
        } else if (node.name === 'Image') {
          const raw = doc.sliceString(node.from, node.to);
          const im = raw.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)$/);
          if (im && !selectionTouchesRange(view, node.from, node.to)) {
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

const inlineLivePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildInlineDecorations(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        update.transactions.some((tr) => tr.effects.some((e) => e.is(setWorkspaceHandleEffect)))
      ) {
        this.decorations = buildInlineDecorations(update.view);
      }
    }
  },
  {
    decorations: (v) => v.decorations
  }
);

/** 专注模式插件：淡化非当前段落，突出正在书写的段落 */
const focusModePlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = this.build(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.selectionSet || update.viewportChanged) {
        this.decorations = this.build(update.view);
      }
    }
    build(view: EditorView): DecorationSet {
      const doc = view.state.doc;
      const headLine = doc.lineAt(view.state.selection.main.head).number;
      let paraStart = headLine;
      while (paraStart > 1 && doc.line(paraStart - 1).text.trim() !== '') paraStart--;
      let paraEnd = headLine;
      while (paraEnd < doc.lines && doc.line(paraEnd + 1).text.trim() !== '') paraEnd++;

      const decos: Range<Decoration>[] = [];
      for (const { from, to } of view.visibleRanges) {
        let pos = from;
        while (pos <= to) {
          const line = doc.lineAt(pos);
          pos = line.to + 1;
          if (line.number < paraStart || line.number > paraEnd) {
            decos.push(Decoration.line({ class: 'cm-qmx-dimmed' }).range(line.from));
          }
        }
      }
      return Decoration.set(decos, true);
    }
  },
  { decorations: (v) => v.decorations }
);

export function createLivePreviewExtension(enabled: boolean): Extension {
  if (!enabled) return [];
  return [blockLivePreviewField, inlineLivePreviewPlugin];
}

export function createFocusModeExtension(enabled: boolean): Extension {
  return enabled ? focusModePlugin : [];
}
