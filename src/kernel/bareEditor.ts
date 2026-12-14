import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, drawSelection, dropCursor, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { HighlightStyle, syntaxHighlighting, bracketMatching, type LanguageDescription } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import {
  createBareLivePreview,
  livePreviewCompartment,
  setWorkspaceHandleEffect,
  workspaceHandleField
} from './bareLivePreview';
import { parseFrontMatter } from './mdLite';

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

function wrapInline(view: EditorView, before: string, after = before): boolean {
  const { from, to } = view.state.selection.main;
  const selected = view.state.sliceDoc(from, to);
  const bFrom = Math.max(0, from - before.length);
  const aTo = Math.min(view.state.doc.length, to + after.length);
  if (view.state.sliceDoc(bFrom, from) === before && view.state.sliceDoc(to, aTo) === after) {
    view.dispatch({
      changes: [
        { from: bFrom, to: from, insert: '' },
        { from: to, to: aTo, insert: '' }
      ],
      selection: { anchor: bFrom, head: bFrom + selected.length }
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

function initialBodyAnchor(doc: EditorState['doc']): number {
  const fm = parseFrontMatter(doc.toString());
  if (fm.endLine > 0 && fm.endLine < doc.lines) {
    let ln = fm.endLine + 1;
    while (ln < doc.lines && doc.line(ln).text.trim() === '') ln++;
    return doc.line(ln).from;
  }
  return 0;
}

export interface BareEditorCallbacks {
  onChange: (md: string) => void;
  onCursorChange: (line: number, col: number, headPos: number) => void;
  onPasteImage: (file: File) => void;
  onDropMarkdownFile: (file: File) => void;
}

export interface BareEditorHandle {
  view: EditorView;
  getValue: () => string;
  setValue: (md: string) => void;
  insertText: (text: string) => void;
  scrollToLine: (lineNo: number) => void;
  centerCursor: () => void;
  setLivePreview: (enabled: boolean) => void;
  setModuleExtensions: (exts: Extension[]) => void;
  setMarkdownCodeLanguages: (langs?: readonly LanguageDescription[]) => void;
  setWorkspaceHandle: (handle?: FileSystemDirectoryHandle) => void;
  focus: () => void;
}

export function createBareEditor(
  parent: HTMLElement,
  initialDoc: string,
  cb: BareEditorCallbacks
): BareEditorHandle {
  const markdownLangCompartment = new Compartment();
  const moduleExtsCompartment = new Compartment();

  const mdKeys = keymap.of([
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
      const link = target?.closest('.cm-qmx-link') as HTMLElement | null;
      if (link && (ev.ctrlKey || ev.metaKey)) {
        const href = link.getAttribute('data-href');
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
          const f = items[i].getAsFile();
          if (f) {
            ev.preventDefault();
            cb.onPasteImage(f);
            return true;
          }
        }
      }
      return false;
    },
    drop(ev) {
      const files = ev.dataTransfer?.files;
      if (!files?.length) return false;
      const f = files[0];
      if (f.type.startsWith('image/')) {
        ev.preventDefault();
        cb.onPasteImage(f);
        return true;
      }
      if (/\.(md|markdown|mdx|txt)$/i.test(f.name)) {
        ev.preventDefault();
        cb.onDropMarkdownFile(f);
        return true;
      }
      return false;
    }
  });

  const updateListener = EditorView.updateListener.of((u) => {
    if (u.docChanged) cb.onChange(u.state.doc.toString());
    if (u.selectionSet || u.docChanged) {
      const head = u.state.selection.main.head;
      const line = u.state.doc.lineAt(head);
      cb.onCursorChange(line.number, head - line.from + 1, head);
    }
  });

  const extensions: Extension[] = [
    history(),
    drawSelection(),
    dropCursor(),
    bracketMatching(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    placeholder('一张安静的纸。直接开始写作，或点右上角「模块」按需装配功能…'),
    markdownLangCompartment.of(markdown({ base: markdownLanguage })),
    syntaxHighlighting(qmxHighlightStyle),
    workspaceHandleField,
    livePreviewCompartment.of(createBareLivePreview(true)),
    moduleExtsCompartment.of([]),
    mdKeys,
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap, ...searchKeymap]),
    domHandlers,
    updateListener
  ];

  const initState = EditorState.create({ doc: initialDoc, extensions });
  const anchor = initialBodyAnchor(initState.doc);
  const view = new EditorView({
    state: anchor > 0 ? initState.update({ selection: { anchor } }).state : initState,
    parent
  });

  return {
    view,
    getValue: () => view.state.doc.toString(),
    setValue(md: string) {
      if (md === view.state.doc.toString()) return;
      const tmp = EditorState.create({ doc: md });
      const nextAnchor = initialBodyAnchor(tmp.doc);
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: md },
        selection: { anchor: nextAnchor }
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
    scrollToLine(lineNo: number) {
      const clamped = Math.max(1, Math.min(view.state.doc.lines, lineNo));
      const line = view.state.doc.line(clamped);
      view.dispatch({
        selection: { anchor: line.from },
        effects: EditorView.scrollIntoView(line.from, { y: 'start', yMargin: 48 })
      });
      view.focus();
    },
    centerCursor() {
      const head = view.state.selection.main.head;
      requestAnimationFrame(() => {
        view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) });
      });
    },
    setLivePreview(enabled: boolean) {
      view.dispatch({
        effects: livePreviewCompartment.reconfigure(createBareLivePreview(enabled))
      });
    },
    setModuleExtensions(exts: Extension[]) {
      view.dispatch({
        effects: moduleExtsCompartment.reconfigure(exts)
      });
    },
    setMarkdownCodeLanguages(langs?: readonly LanguageDescription[]) {
      view.dispatch({
        effects: markdownLangCompartment.reconfigure(
          langs ? markdown({ base: markdownLanguage, codeLanguages: langs }) : markdown({ base: markdownLanguage })
        )
      });
    },
    setWorkspaceHandle(handle?: FileSystemDirectoryHandle) {
      view.dispatch({ effects: setWorkspaceHandleEffect.of(handle) });
    },
    focus: () => view.focus()
  };
}
