import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from '@codemirror/view';
import type { Range } from '@codemirror/state';
import type { QmxModule } from '../kernel/types';

function createFocusDimPlugin(isOn: () => boolean) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.selectionSet || u.viewportChanged) {
          this.decorations = this.build(u.view);
        }
      }
      build(view: EditorView): DecorationSet {
        if (!isOn()) return Decoration.none;
        const doc = view.state.doc;
        const headLine = doc.lineAt(view.state.selection.main.head).number;
        let start = headLine;
        while (start > 1 && doc.line(start - 1).text.trim() !== '') start--;
        let end = headLine;
        while (end < doc.lines && doc.line(end + 1).text.trim() !== '') end++;

        const decos: Range<Decoration>[] = [];
        for (const { from, to } of view.visibleRanges) {
          let pos = from;
          while (pos <= to) {
            const line = doc.lineAt(pos);
            pos = line.to + 1;
            if (line.number < start || line.number > end) {
              decos.push(Decoration.line({ class: 'cm-qmx-dimmed' }).range(line.from));
            }
          }
        }
        return Decoration.set(decos, true);
      }
    },
    { decorations: (v) => v.decorations }
  );
}

function createTypewriterPlugin(isOn: () => boolean) {
  return EditorView.updateListener.of((u) => {
    if (isOn() && u.selectionSet) {
      const head = u.state.selection.main.head;
      requestAnimationFrame(() => {
        u.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: 'center' }) });
      });
    }
  });
}

const focusModule: QmxModule = {
  manifest: {
    id: 'focus',
    name: '打字机与专注模式',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '提供打字机居中、专注段落高亮与自动弱化顶栏，沉浸无干扰写作。',
    category: 'writing',
    weightHint: '零依赖 ~2 KB',
    settingsSchema: [
      { key: 'autoQuietTopbar', label: '自动弱化顶部导航栏', type: 'boolean', default: false }
    ]
  },
  setup(ctx) {
    let typewriter = ctx.storage.get('typewriter', false);
    let focus = ctx.storage.get('focus', false);

    const syncQuiet = () => {
      const quiet = Boolean(ctx.getSetting('autoQuietTopbar'));
      document.getElementById('app')?.setAttribute('data-quiet', quiet ? '1' : '0');
    };
    syncQuiet();
    ctx.on('settings:change', (e) => {
      if (e.moduleId === 'focus') syncQuiet();
    });

    ctx.registerEditorExtension([
      createFocusDimPlugin(() => focus),
      createTypewriterPlugin(() => typewriter)
    ]);

    const wrap = document.createElement('span');
    wrap.style.display = 'inline-flex';
    wrap.style.gap = '6px';

    const twBtn = document.createElement('button');
    twBtn.type = 'button';
    twBtn.className = 'qmx-status-toggle';
    twBtn.textContent = '打字机';

    const fcBtn = document.createElement('button');
    fcBtn.type = 'button';
    fcBtn.className = 'qmx-status-toggle';
    fcBtn.textContent = '专注';

    const syncBtns = () => {
      twBtn.classList.toggle('is-on', typewriter);
      fcBtn.classList.toggle('is-on', focus);
    };
    syncBtns();

    const toggleTw = () => {
      typewriter = !typewriter;
      ctx.storage.set('typewriter', typewriter);
      syncBtns();
      ctx.toast(typewriter ? '打字机居中已开启' : '打字机居中已关闭');
    };
    const toggleFc = () => {
      focus = !focus;
      ctx.storage.set('focus', focus);
      syncBtns();
      ctx.focusEditor();
      ctx.toast(focus ? '专注模式已开启' : '专注模式已关闭');
    };

    twBtn.addEventListener('click', toggleTw);
    fcBtn.addEventListener('click', toggleFc);
    wrap.append(twBtn, fcBtn);
    ctx.registerSlot('statusRight', wrap, 30);

    ctx.registerCommand({ id: 'mod-focus:typewriter', title: '开关打字机居中模式', run: toggleTw });
    ctx.registerCommand({ id: 'mod-focus:dim', title: '开关专注段落模式', run: toggleFc });

    return () => {
      document.getElementById('app')?.removeAttribute('data-quiet');
    };
  }
};

export default focusModule;
