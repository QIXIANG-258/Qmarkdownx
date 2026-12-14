import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, dropCursor, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { HighlightStyle, syntaxHighlighting, bracketMatching } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { parseFrontMatter } from './markdown';
import {
  createFocusModeExtension,
  createLivePreviewExtension,
  focusModeCompartment,
  livePreviewCompartment,
  setWorkspaceHandleEffect,
  workspaceHandleField
} from './livePreview';

export interface EditorCallbacks {
  onChange: (markdown: string) => void;
  onCursorChange: (line: number, col: number) => void;
  onPasteImage: (file: File) => void;
  onDropMarkdownFile: (file: File) => void;
  isTypewriterMode: () => boolean;
}

export interface QmxEditorHandle {
  view: EditorView;
  getValue: () => string;
  setValue: (md: string) => void;
  insertText: (text: string) => void;
  wrapSelection: (before: string, after?: string) => void;
  setHeadingLevel: (level: number) => void;
  scrollToLine: (lineNo: number) => void;
  setLivePreview: (enabled: boolean) => void;
  setFocusMode: (enabled: boolean) => void;
  setWorkspaceHandle: (handle?: FileSystemDirectoryHandle) => void;
  focus: () => void;
}

function wrapInline(view: EditorView, before: string, after = before): boolean {
  const { from, to } = view.state.selection.main;
  const selected = view.state.sliceDoc(from, to);
  // 若选中文本已被包裹则自动取消包裹（Typora 手感）
  const beforeFrom = Math.max(0, from - before.length);
  const afterTo = Math.min(view.state.doc.length, to + after.length);
  if (
    view.state.sliceDoc(beforeFrom, from) === before &&
    view.state.sliceDoc(to, afterTo) === after
  ) {
    view.dispatch({
      changes: [
        { from: beforeFrom, to: from, insert: '' },
        { from: to, to: afterTo, insert: '' }
      ],
      selection: { anchor: beforeFrom, head: beforeFrom + selected.length }
    });
    return true;
  }

  const insert = `${before}${selected}${after}`;
  view.dispatch({
    changes: { from, to, insert },
    selection: selected
      ? { anchor: from + before.length, head: from + before.length + selected.length }
      : { anchor: from + before.length }
  });
  return true;
}

function applyHeading(view: EditorView, level: number): boolean {
  const line = view.state.doc.lineAt(view.state.selection.main.head);
  const stripped = line.text.replace(/^#{1,6}\s+/, '');
  const prefix = level > 0 ? `${'#'.repeat(level)} ` : '';
  view.dispatch({
    changes: { from: line.from, to: line.to, insert: prefix + stripped },
    selection: { anchor: line.from + (prefix + stripped).length }
  });
  return true;
}

const qmxHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '700', textDecoration: 'none', color: 'var(--qmx-ink)' },
  { tag: tags.strong, fontWeight: '700', color: 'var(--qmx-ink)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through', color: 'var(--qmx-ink-muted)' },
  { tag: tags.link, color: 'var(--qmx-accent)' },
  { tag: tags.url, color: 'var(--qmx-ink-faint)' },
  { tag: [tags.meta, tags.processingInstruction, tags.punctuation], color: 'var(--qmx-syntax-muted)' },
  { tag: [tags.comment, tags.quote], color: 'var(--qmx-ink-faint)', fontStyle: 'italic' },
  { tag: [tags.keyword, tags.operatorKeyword, tags.controlKeyword, tags.moduleKeyword], color: 'var(--qmx-accent)', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string), tags.attributeValue], color: 'var(--qmx-syn-str)' },
  { tag: [tags.number, tags.bool, tags.atom, tags.null], color: 'var(--qmx-syn-num)' },
  { tag: [tags.propertyName, tags.attributeName, tags.variableName], color: 'var(--qmx-syn-prop)' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.variableName), tags.typeName, tags.className], color: 'var(--qmx-syn-fn)' }
]);

function initialBodyAnchor(doc: EditorState['doc']): number {
  const fm = parseFrontMatter(doc.toString());
  if (fm.endLine > 0 && fm.endLine < doc.lines) {
    let targetLine = fm.endLine + 1;
    while (targetLine < doc.lines && doc.line(targetLine).text.trim() === '') {
      targetLine++;
    }
    return doc.line(targetLine).from;
  }
  return 0;
}

export function createQmxEditor(
  parent: HTMLElement,
  initialDoc: string,
  opts: { livePreview: boolean; focusMode: boolean },
  cb: EditorCallbacks
): QmxEditorHandle {
  const markdownKeymap = keymap.of([
    { key: 'Mod-b', run: (v) => wrapInline(v, '**') },
    { key: 'Mod-i', run: (v) => wrapInline(v, '*') },
    { key: 'Mod-Shift-x', run: (v) => wrapInline(v, '~~') },
    { key: 'Mod-`', run: (v) => wrapInline(v, '`') },
    { key: 'Mod-Shift-k', run: (v) => wrapInline(v, '[', '](https://)') },
    { key: 'Mod-0', run: (v) => applyHeading(v, 0) },
    { key: 'Mod-1', run: (v) => applyHeading(v, 1) },
    { key: 'Mod-2', run: (v) => applyHeading(v, 2) },
    { key: 'Mod-3', run: (v) => applyHeading(v, 3) },
    { key: 'Mod-4', run: (v) => applyHeading(v, 4) },
    { key: 'Mod-5', run: (v) => applyHeading(v, 5) },
    { key: 'Mod-6', run: (v) => applyHeading(v, 6) }
  ]);

  const domHandlers = EditorView.domEventHandlers({
    click(ev) {
      const target = ev.target as HTMLElement | null;
      const linkEl = target?.closest('.cm-qmx-link') as HTMLElement | null;
      if (linkEl && (ev.ctrlKey || ev.metaKey)) {
        const href = linkEl.getAttribute('data-href');
        if (href) {
          window.open(href, '_blank', 'noopener,noreferrer');
          return true;
        }
      }
      return false;
    },
    paste(ev) {
      const items = ev.clipboardData?.items;
      if (!items) return false;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            ev.preventDefault();
            cb.onPasteImage(file);
            return true;
          }
        }
      }
      return false;
    },
    drop(ev) {
      const files = ev.dataTransfer?.files;
      if (!files || !files.length) return false;
      const file = files[0];
      if (file.type.startsWith('image/')) {
        ev.preventDefault();
        cb.onPasteImage(file);
        return true;
      }
      if (/\.(md|markdown|mdx|txt)$/i.test(file.name)) {
        ev.preventDefault();
        cb.onDropMarkdownFile(file);
        return true;
      }
      return false;
    }
  });

  const updateListener = EditorView.updateListener.of((update) => {
    if (update.docChanged) {
      cb.onChange(update.state.doc.toString());
    }
    if (update.selectionSet || update.docChanged) {
      const head = update.state.selection.main.head;
      const line = update.state.doc.lineAt(head);
      cb.onCursorChange(line.number, head - line.from + 1);

      if (cb.isTypewriterMode() && update.selectionSet) {
        requestAnimationFrame(() => {
          update.view.dispatch({
            effects: EditorView.scrollIntoView(head, { y: 'center' })
          });
        });
      }
    }
  });

  const extensions: Extension[] = [
    history(),
    drawSelection(),
    dropCursor(),
    bracketMatching(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    placeholder('开始写作… 支持 Markdown、LaTeX 公式、表格、粘贴截图，按 Ctrl+K 打开命令面板'),
    markdown({ base: markdownLanguage, codeLanguages: languages }),
    syntaxHighlighting(qmxHighlightStyle),
    workspaceHandleField,
    livePreviewCompartment.of(createLivePreviewExtension(opts.livePreview)),
    focusModeCompartment.of(createFocusModeExtension(opts.focusMode)),
    markdownKeymap,
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
    domHandlers,
    updateListener
  ];

  const initialState = EditorState.create({ doc: initialDoc, extensions });
  const startAnchor = initialBodyAnchor(initialState.doc);
  const view = new EditorView({
    state: startAnchor > 0 ? initialState.update({ selection: { anchor: startAnchor } }).state : initialState,
    parent
  });

  return {
    view,
    getValue: () => view.state.doc.toString(),
    setValue(md: string) {
      if (md === view.state.doc.toString()) return;
      const nextState = EditorState.create({ doc: md });
      const anchor = initialBodyAnchor(nextState.doc);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: md },
        selection: { anchor }
      });
    },
    insertText(text: string) {
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
        scrollIntoView: true
      });
      view.focus();
    },
    wrapSelection(before: string, after?: string) {
      wrapInline(view, before, after);
      view.focus();
    },
    setHeadingLevel(level: number) {
      applyHeading(view, level);
      view.focus();
    },
    scrollToLine(lineNo: number) {
      const clamped = Math.max(1, Math.min(view.state.doc.lines, lineNo));
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 48 })
      });
      view.focus();
    },
    setLivePreview(enabled: boolean) {
      view.dispatch({
        effects: livePreviewCompartment.reconfigure(createLivePreviewExtension(enabled))
      });
    },
    setFocusMode(enabled: boolean) {
      view.dispatch({
        effects: focusModeCompartment.reconfigure(createFocusModeExtension(enabled))
      });
    },
    setWorkspaceHandle(handle?: FileSystemDirectoryHandle) {
      view.dispatch({
        effects: setWorkspaceHandleEffect.of(handle)
      });
    },
    focus: () => view.focus()
  };
}
