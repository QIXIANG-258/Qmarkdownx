import { Prec, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap } from '@codemirror/view';
import type { QmxModule } from '../kernel/types';
import type { FimDevicePreference, WorkerInMsg, WorkerOutMsg } from './fimWorker';

interface GhostState {
  pos: number;
  text: string;
}

const setGhostEffect = StateEffect.define<GhostState | null>();

class GhostTextWidget extends WidgetType {
  constructor(private readonly text: string) {
    super();
  }
  eq(other: GhostTextWidget): boolean {
    return other.text === this.text;
  }
  toDOM(): HTMLElement {
    const wrap = document.createElement('span');
    wrap.className = 'cm-qmx-ghost';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.textContent = this.text;
    const hint = document.createElement('span');
    hint.className = 'cm-qmx-ghost-hint';
    hint.textContent = 'Tab';
    wrap.appendChild(hint);
    return wrap;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

const ghostField = StateField.define<GhostState | null>({
  create: () => null,
  update(value, tr) {
    for (const e of tr.effects) {
      if (e.is(setGhostEffect)) return e.value;
    }
    if (tr.docChanged || tr.selection) {
      return null;
    }
    return value;
  },
  provide: (field) =>
    EditorView.decorations.from(field, (state) => {
      if (!state || !state.text) return Decoration.none;
      return Decoration.set([
        Decoration.widget({
          widget: new GhostTextWidget(state.text),
          side: 1
        }).range(state.pos)
      ]);
    })
});

const FIM_STYLE = `
.cm-qmx-ghost {
  color: var(--qmx-ink-faint, #8a948e);
  opacity: 0.72;
  white-space: pre-wrap;
  pointer-events: none;
  font-style: normal;
  user-select: none;
}
.cm-qmx-ghost-hint {
  display: inline-block;
  margin-left: 6px;
  padding: 0 4px;
  border-radius: 3px;
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.28));
  font-family: var(--qmx-font-mono, monospace);
  font-size: 10px;
  line-height: 1.5;
  vertical-align: baseline;
  opacity: 0.75;
}
.qmx-fim-wrap {
  position: relative;
  display: inline-flex;
  align-items: center;
}
.qmx-fim-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.22));
  background: transparent;
  color: var(--qmx-ink-muted, inherit);
  font-size: 11.5px;
  cursor: pointer;
  transition: border-color 140ms ease, color 140ms ease, background-color 140ms ease;
}
.qmx-fim-pill:hover {
  border-color: var(--qmx-accent, #1d5642);
  color: var(--qmx-ink, inherit);
}
.qmx-fim-pill.is-ready {
  border-color: color-mix(in srgb, var(--qmx-accent, #1d5642) 45%, transparent);
  color: var(--qmx-accent, #1d5642);
}
.qmx-fim-pill.is-error {
  border-color: rgba(196, 69, 54, 0.5);
  color: #c44536;
}
.qmx-fim-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.55;
  flex-shrink: 0;
}
.qmx-fim-pill.is-ready .qmx-fim-dot { opacity: 1; }
.qmx-fim-pill.is-busy .qmx-fim-dot {
  opacity: 1;
  animation: qmxFimPulse 1s ease-in-out infinite;
}
@keyframes qmxFimPulse {
  0%, 100% { opacity: 0.35; transform: scale(0.85); }
  50% { opacity: 1; transform: scale(1.15); }
}
.qmx-fim-pop {
  position: fixed;
  right: 14px;
  bottom: 38px;
  width: 332px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.22));
  background: var(--qmx-surface, #ffffff);
  color: var(--qmx-ink, #1e2421);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.14);
  font-size: 12.5px;
  z-index: 60;
}
.qmx-fim-pop[hidden] { display: none; }
.qmx-fim-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.qmx-fim-pop-title {
  font-weight: 600;
  font-size: 13px;
}
.qmx-fim-pop-meta {
  font-family: var(--qmx-font-mono, monospace);
  font-size: 11px;
  color: var(--qmx-ink-muted, #66706b);
  word-break: break-all;
  margin-bottom: 10px;
  line-height: 1.5;
}
.qmx-fim-bar {
  height: 4px;
  border-radius: 99px;
  background: var(--qmx-border, rgba(128,128,128,0.18));
  overflow: hidden;
  margin-bottom: 10px;
}
.qmx-fim-bar-fill {
  height: 100%;
  width: 0%;
  background: var(--qmx-accent, #1d5642);
  transition: width 180ms ease;
}
.qmx-fim-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.qmx-fim-act {
  padding: 5px 9px;
  border-radius: 6px;
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.24));
  background: transparent;
  color: var(--qmx-ink, inherit);
  font-size: 12px;
  cursor: pointer;
}
.qmx-fim-act:hover {
  border-color: var(--qmx-accent, #1d5642);
  color: var(--qmx-accent, #1d5642);
}
.qmx-fim-act.is-primary {
  background: var(--qmx-accent, #1d5642);
  border-color: var(--qmx-accent, #1d5642);
  color: #fff;
}
.qmx-fim-act.is-primary:hover {
  opacity: 0.92;
  color: #fff;
}
.qmx-fim-kbd {
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px solid var(--qmx-border, rgba(128,128,128,0.16));
  font-size: 11px;
  color: var(--qmx-ink-muted, #66706b);
  line-height: 1.55;
}
.qmx-fim-err {
  margin: 6px 0;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(196, 69, 54, 0.08);
  color: #c44536;
  font-size: 11.5px;
  line-height: 1.45;
  word-break: break-word;
}
`;

function shouldAutoTriggerAt(view: EditorView): boolean {
  const sel = view.state.selection.main;
  if (!sel.empty || view.composing) return false;
  const doc = view.state.doc;
  if (doc.length < 4) return false;
  const line = doc.lineAt(sel.head);
  const before = line.text.slice(0, sel.head - line.from);
  const after = line.text.slice(sel.head - line.from);
  // 空行且上文为空时不触发
  if (!before.trim() && line.number === 1) return false;
  // 光标在单词正中间时不打扰（允许行尾或常见 Markdown 闭合符前，如 $、)、]、|、空格）
  if (after.length > 0 && !/^[\s$)|\]`*_>}.,;，。；：]/.test(after)) return false;
  return true;
}

function nextChunkLength(text: string): number {
  const m = text.match(/^(?:\s+|[\u4e00-\u9fff]{1,4}|[A-Za-z0-9_]+|[^\s\u4e00-\u9fffA-Za-z0-9_]+)/);
  return m ? m[0].length : text.length;
}

const fimCopilotModule: QmxModule = {
  manifest: {
    id: 'fim-copilot',
    name: 'FIM 语法补全（AI）',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description:
      '运行自训 Qmarkdownx-FIM-0.5B（4-bit ONNX）在浏览器 WebGPU / WASM 中离线实现光标级幽灵字补全，亦支持连接本机 Ollama。',
    category: 'writing',
    weightHint: '按需载入 0.5B 模型 (~730 MB)',
    settingsSchema: [
      {
        key: 'engine',
        label: '推理引擎',
        description: '浏览器本地模式下载一次后持久化缓存，支持离线补全。',
        type: 'select',
        default: 'webgpu',
        options: [
          { label: '浏览器 WebGPU 优先（自动回退 WASM）', value: 'webgpu' },
          { label: '浏览器纯 WASM（CPU 兼容）', value: 'wasm' },
          { label: '本机 Ollama FIM API', value: 'ollama' }
        ]
      },
      {
        key: 'modelId',
        label: 'Hugging Face 模型仓库 / Ollama 模型名',
        type: 'string',
        default: 'QIXIANG-259/Qmarkdownx-FIM-0.5B',
        placeholder: 'QIXIANG-259/Qmarkdownx-FIM-0.5B'
      },
      {
        key: 'hfMirror',
        label: '模型源地址（需支持浏览器 CORS）',
        description: '默认使用 Hugging Face 官方源（已验证完整 CORS）；也可填入自建 R2 / 反代镜像域名。',
        type: 'string',
        default: 'https://huggingface.co',
        placeholder: 'https://huggingface.co'
      },
      {
        key: 'autoTrigger',
        label: '停顿自动触发补全',
        type: 'boolean',
        default: true
      },
      {
        key: 'autoLoadWhenCached',
        label: '已缓存过模型时自动静默预热',
        description: '首次仍需手动点击下载；下载过一次后下次打开直接从本地缓存载入。',
        type: 'boolean',
        default: true
      },
      {
        key: 'debounceMs',
        label: '停顿触发延迟（毫秒）',
        type: 'number',
        default: 550,
        min: 200,
        max: 2000,
        step: 50
      },
      {
        key: 'maxNewTokens',
        label: '单次最大补全 Token 数',
        type: 'number',
        default: 36,
        min: 8,
        max: 96,
        step: 4
      },
      {
        key: 'ollamaEndpoint',
        label: 'Ollama API 地址（仅 Ollama 模式使用）',
        type: 'string',
        default: 'http://localhost:11434/api/generate',
        placeholder: 'http://localhost:11434/api/generate'
      }
    ]
  },

  setup(ctx) {
    ctx.injectStyle(FIM_STYLE);

    type StatusPhase = 'idle' | 'loading' | 'ready' | 'busy' | 'error';
    let phase: StatusPhase = 'idle';
    let activeDevice: 'webgpu' | 'wasm' | 'ollama' | '' = '';
    let loadProgress = 0;
    let statusDetail = '尚未加载模型（约 730 MB，仅首次下载并持久化缓存）';
    let lastLatencyMs: number | null = null;
    let lastError = '';
    let popoverOpen = false;

    let worker: Worker | null = null;
    let activeView: EditorView | null = null;
    let reqSeq = 0;
    let pendingReqPos: { reqId: number; pos: number } | null = null;
    let triggerAfterLoad = false;
    let debounceTimer: number | null = null;
    let ollamaAbort: AbortController | null = null;

    const getEngine = () => String(ctx.getSetting('engine') || 'webgpu') as 'webgpu' | 'wasm' | 'ollama';
    const getModelId = () => String(ctx.getSetting('modelId') || 'QIXIANG-259/Qmarkdownx-FIM-0.5B').trim();
    const getMirror = () => String(ctx.getSetting('hfMirror') || 'https://huggingface.co').trim();
    const getAutoTrigger = () => Boolean(ctx.getSetting('autoTrigger'));
    const getDebounceMs = () => Number(ctx.getSetting('debounceMs') || 550);
    const getMaxTokens = () => Number(ctx.getSetting('maxNewTokens') || 36);
    const getOllamaUrl = () => String(ctx.getSetting('ollamaEndpoint') || 'http://localhost:11434/api/generate').trim();
    const cacheKey = () => `${getModelId()}|${getEngine()}`;

    /* ── Status Pill & Floating Control Popover ── */
    const wrap = document.createElement('span');
    wrap.className = 'qmx-fim-wrap';

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'qmx-fim-pill';
    pill.title = 'FIM AI 语法补全（Alt+\\ 触发 · Tab 采纳 · Esc 取消）';

    const dot = document.createElement('span');
    dot.className = 'qmx-fim-dot';
    const label = document.createElement('span');
    pill.append(dot, label);

    const pop = document.createElement('div');
    pop.className = 'qmx-fim-pop';
    pop.hidden = true;
    document.body.appendChild(pop);

    const renderUi = () => {
      const eng = getEngine();
      if (eng === 'ollama' && phase === 'idle') {
        phase = 'ready';
        activeDevice = 'ollama';
        statusDetail = `本机 Ollama · ${getModelId()}`;
      }

      pill.classList.toggle('is-ready', phase === 'ready' || phase === 'busy');
      pill.classList.toggle('is-busy', phase === 'loading' || phase === 'busy');
      pill.classList.toggle('is-error', phase === 'error');

      if (phase === 'idle') {
        label.textContent = 'FIM · 加载模型';
      } else if (phase === 'loading') {
        label.textContent = `FIM · ${loadProgress}%`;
      } else if (phase === 'busy') {
        label.textContent = 'FIM · 补全中…';
      } else if (phase === 'error') {
        label.textContent = 'FIM · 加载失败';
      } else {
        const tag = activeDevice === 'webgpu' ? 'WebGPU' : activeDevice === 'ollama' ? 'Ollama' : 'WASM';
        label.textContent = `FIM · ${tag}`;
      }

      if (!popoverOpen) return;

      const mirrorHost = getMirror().replace(/^https?:\/\//, '').replace(/\/.*$/, '') || 'huggingface.co';
      const autoOn = getAutoTrigger();
      pop.innerHTML = '';

      const head = document.createElement('div');
      head.className = 'qmx-fim-pop-head';
      const title = document.createElement('span');
      title.className = 'qmx-fim-pop-title';
      title.textContent = 'Qmarkdownx FIM 语法补全';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'qmx-fim-act';
      closeBtn.textContent = '收起';
      closeBtn.addEventListener('click', () => {
        popoverOpen = false;
        pop.hidden = true;
      });
      head.append(title, closeBtn);

      const meta = document.createElement('div');
      meta.className = 'qmx-fim-pop-meta';
      meta.textContent =
        `模型：${getModelId()}\n` +
        `状态：${statusDetail}` +
        (lastLatencyMs !== null ? ` · 上次耗时 ${lastLatencyMs} ms` : '') +
        (eng !== 'ollama' ? ` · 源：${mirrorHost}` : '');
      meta.style.whiteSpace = 'pre-line';

      pop.append(head, meta);

      if (phase === 'loading') {
        const bar = document.createElement('div');
        bar.className = 'qmx-fim-bar';
        const fill = document.createElement('div');
        fill.className = 'qmx-fim-bar-fill';
        fill.style.width = `${loadProgress}%`;
        bar.appendChild(fill);
        pop.appendChild(bar);
      }

      if (phase === 'error' && lastError) {
        const errBox = document.createElement('div');
        errBox.className = 'qmx-fim-err';
        errBox.textContent = lastError;
        pop.appendChild(errBox);
      }

      const actions = document.createElement('div');
      actions.className = 'qmx-fim-actions';

      if (eng !== 'ollama' && (phase === 'idle' || phase === 'error')) {
        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'qmx-fim-act is-primary';
        loadBtn.textContent = phase === 'error' ? '重试加载模型' : '加载 4-bit 本地模型 (~730 MB)';
        loadBtn.addEventListener('click', () => startLoadModel(false));
        actions.appendChild(loadBtn);
      }

      if (phase === 'ready') {
        const runBtn = document.createElement('button');
        runBtn.type = 'button';
        runBtn.className = 'qmx-fim-act is-primary';
        runBtn.textContent = '立即补全 (Alt+\\)';
        runBtn.addEventListener('click', () => {
          popoverOpen = false;
          pop.hidden = true;
          ctx.focusEditor();
          if (activeView) void requestCompletion(activeView, true);
        });
        actions.appendChild(runBtn);
      }

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'qmx-fim-act';
      autoBtn.textContent = autoOn ? '停顿自动触发：开' : '停顿自动触发：关';
      autoBtn.addEventListener('click', () => {
        ctx.setSetting('autoTrigger', !autoOn);
        renderUi();
      });
      actions.appendChild(autoBtn);

      if (eng !== 'ollama' && (phase === 'ready' || phase === 'busy')) {
        const unloadBtn = document.createElement('button');
        unloadBtn.type = 'button';
        unloadBtn.className = 'qmx-fim-act';
        unloadBtn.textContent = '释放内存';
        unloadBtn.addEventListener('click', () => {
          unloadWorkerModel();
          ctx.toast('已释放 FIM 模型显存与内存');
        });
        actions.appendChild(unloadBtn);
      }

      const kbd = document.createElement('div');
      kbd.className = 'qmx-fim-kbd';
      kbd.textContent = 'Tab 采纳整段 · Alt+→ 逐词采纳 · Esc 取消 · Alt+\\ 手动触发';

      pop.append(actions, kbd);
    };

    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      if (phase === 'idle' && getEngine() !== 'ollama' && !popoverOpen) {
        popoverOpen = true;
        pop.hidden = false;
        renderUi();
        return;
      }
      popoverOpen = !popoverOpen;
      pop.hidden = !popoverOpen;
      if (popoverOpen) renderUi();
    });

    const onDocClick = (e: MouseEvent) => {
      if (!popoverOpen) return;
      const t = e.target as Node | null;
      if (t && (pop.contains(t) || wrap.contains(t))) return;
      popoverOpen = false;
      pop.hidden = true;
    };
    document.addEventListener('click', onDocClick);

    wrap.appendChild(pill);
    ctx.registerSlot('statusRight', wrap, 20);

    /* ── Worker Lifecycle ── */
    const ensureWorker = (): Worker => {
      if (worker) return worker;
      worker = new Worker(new URL('./fimWorker.ts', import.meta.url), { type: 'module' });
      worker.addEventListener('message', (ev: MessageEvent<WorkerOutMsg>) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === 'status') {
          phase = 'loading';
          loadProgress = msg.progress;
          statusDetail = msg.detail;
          renderUi();
        } else if (msg.type === 'ready') {
          phase = 'ready';
          activeDevice = msg.device;
          loadProgress = 100;
          lastError = '';
          statusDetail = `就绪（${msg.device.toUpperCase()}，载入 ${(msg.loadMs / 1000).toFixed(1)}s）`;
          ctx.storage.set('cachedModelKey', cacheKey());
          renderUi();
          ctx.toast(`FIM 补全模型已就绪（${msg.device.toUpperCase()}）`);
          if (triggerAfterLoad && activeView) {
            triggerAfterLoad = false;
            void requestCompletion(activeView, true);
          }
        } else if (msg.type === 'result') {
          if (phase === 'busy') phase = 'ready';
          lastLatencyMs = msg.latencyMs;
          renderUi();
          if (
            pendingReqPos &&
            pendingReqPos.reqId === msg.reqId &&
            activeView &&
            activeView.state.selection.main.empty &&
            activeView.state.selection.main.head === pendingReqPos.pos &&
            msg.text
          ) {
            activeView.dispatch({
              effects: setGhostEffect.of({ pos: pendingReqPos.pos, text: msg.text })
            });
          }
        } else if (msg.type === 'cancelled') {
          if (phase === 'busy') {
            phase = 'ready';
            renderUi();
          }
        } else if (msg.type === 'error') {
          if (msg.reqId !== undefined) {
            if (phase === 'busy') phase = 'ready';
            ctx.toast(`FIM 补全失败：${msg.message}`);
          } else {
            phase = 'error';
            lastError = `${msg.message}（请检查网络是否可访问 ${getMirror()}，或在模块设置中更换支持 CORS 的镜像/切换本机 Ollama）`;
            statusDetail = '模型加载失败';
            popoverOpen = true;
            pop.hidden = false;
          }
          renderUi();
        }
      });
      worker.addEventListener('error', (err) => {
        phase = 'error';
        lastError = err.message || 'Worker 运行异常';
        statusDetail = 'Worker 异常';
        renderUi();
      });
      return worker;
    };

    const startLoadModel = (andTrigger: boolean) => {
      if (getEngine() === 'ollama') {
        phase = 'ready';
        activeDevice = 'ollama';
        renderUi();
        if (andTrigger && activeView) void requestCompletion(activeView, true);
        return;
      }
      if (phase === 'loading') {
        if (andTrigger) triggerAfterLoad = true;
        return;
      }
      triggerAfterLoad = andTrigger;
      phase = 'loading';
      loadProgress = 2;
      lastError = '';
      statusDetail = '正在初始化推理引擎…';
      renderUi();
      const w = ensureWorker();
      const msg: WorkerInMsg = {
        type: 'load',
        modelId: getModelId(),
        hfMirror: getMirror(),
        devicePref: (getEngine() === 'wasm' ? 'wasm' : 'webgpu') as FimDevicePreference
      };
      w.postMessage(msg);
    };

    const unloadWorkerModel = () => {
      cancelInflight();
      if (worker) {
        worker.postMessage({ type: 'unload' } satisfies WorkerInMsg);
        worker.terminate();
        worker = null;
      }
      phase = 'idle';
      activeDevice = '';
      loadProgress = 0;
      lastLatencyMs = null;
      statusDetail = '已释放内存，点击可重新载入';
      renderUi();
    };

    const cancelInflight = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      pendingReqPos = null;
      if (ollamaAbort) {
        ollamaAbort.abort();
        ollamaAbort = null;
      }
      if (worker && phase === 'busy') {
        worker.postMessage({ type: 'cancel' } satisfies WorkerInMsg);
        phase = 'ready';
        renderUi();
      }
    };

    /* ── Completion Dispatch (Worker or Local Ollama) ── */
    const requestCompletion = async (view: EditorView, manual: boolean) => {
      activeView = view;
      const sel = view.state.selection.main;
      if (!sel.empty || view.composing) return;

      const eng = getEngine();
      if (eng !== 'ollama' && phase !== 'ready' && phase !== 'busy') {
        if (manual) {
          popoverOpen = true;
          pop.hidden = false;
          startLoadModel(true);
        }
        return;
      }

      const pos = sel.head;
      const fullDoc = view.state.doc.toString();
      const prefix = fullDoc.slice(Math.max(0, pos - 1200), pos);
      const suffix = fullDoc.slice(pos, Math.min(fullDoc.length, pos + 450));
      if (!manual && prefix.trim().length < 4) return;

      const reqId = ++reqSeq;
      pendingReqPos = { reqId, pos };
      phase = 'busy';
      renderUi();

      if (eng === 'ollama') {
        if (ollamaAbort) ollamaAbort.abort();
        ollamaAbort = new AbortController();
        const t0 = performance.now();
        try {
          const resp = await fetch(getOllamaUrl(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: ollamaAbort.signal,
            body: JSON.stringify({
              model: getModelId(),
              prompt: `<|fim_prefix|>${prefix}<|fim_suffix|>${suffix}<|fim_middle|>`,
              raw: true,
              stream: false,
              options: {
                temperature: 0,
                num_predict: getMaxTokens(),
                stop: ['<|endoftext|>', '<|file_sep|>', '<|fim_prefix|>']
              }
            })
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = (await resp.json()) as { response?: string };
          const text = String(data.response ?? '');
          phase = 'ready';
          lastLatencyMs = Math.round(performance.now() - t0);
          renderUi();
          if (
            pendingReqPos?.reqId === reqId &&
            view.state.selection.main.empty &&
            view.state.selection.main.head === pos &&
            text
          ) {
            view.dispatch({ effects: setGhostEffect.of({ pos, text }) });
          }
        } catch (err) {
          if ((err as Error)?.name !== 'AbortError') {
            phase = 'error';
            lastError = `连接本机 Ollama 失败：${err instanceof Error ? err.message : String(err)}`;
            renderUi();
          } else {
            phase = 'ready';
            renderUi();
          }
        }
        return;
      }

      const w = ensureWorker();
      w.postMessage({
        type: 'complete',
        reqId,
        prefix,
        suffix,
        maxNewTokens: getMaxTokens()
      } satisfies WorkerInMsg);
    };

    /* ── CodeMirror 6 Ghost Text Extension & High-Priority Keymap ── */
    const fimKeymap = Prec.high(
      keymap.of([
        {
          key: 'Tab',
          run(view) {
            const ghost = view.state.field(ghostField, false);
            if (!ghost || !ghost.text) return false;
            const head = view.state.selection.main.head;
            if (!view.state.selection.main.empty || head !== ghost.pos) return false;
            view.dispatch({
              changes: { from: ghost.pos, to: ghost.pos, insert: ghost.text },
              selection: { anchor: ghost.pos + ghost.text.length },
              effects: setGhostEffect.of(null),
              scrollIntoView: true
            });
            return true;
          }
        },
        {
          key: 'Alt-ArrowRight',
          run(view) {
            const ghost = view.state.field(ghostField, false);
            if (!ghost || !ghost.text) return false;
            const head = view.state.selection.main.head;
            if (!view.state.selection.main.empty || head !== ghost.pos) return false;
            const len = nextChunkLength(ghost.text);
            const part = ghost.text.slice(0, len);
            const rest = ghost.text.slice(len);
            view.dispatch({
              changes: { from: ghost.pos, to: ghost.pos, insert: part },
              selection: { anchor: ghost.pos + part.length },
              effects: setGhostEffect.of(rest ? { pos: ghost.pos + part.length, text: rest } : null)
            });
            return true;
          }
        },
        {
          key: 'Escape',
          run(view) {
            const ghost = view.state.field(ghostField, false);
            if (!ghost) return false;
            view.dispatch({ effects: setGhostEffect.of(null) });
            return true;
          }
        },
        {
          key: 'Alt-\\',
          run(view) {
            void requestCompletion(view, true);
            return true;
          }
        },
        {
          key: 'Ctrl-Shift-Space',
          run(view) {
            void requestCompletion(view, true);
            return true;
          }
        }
      ])
    );

    const fimAutoListener = EditorView.updateListener.of((u) => {
      activeView = u.view;
      if (u.docChanged || u.selectionSet) {
        if (debounceTimer !== null) {
          window.clearTimeout(debounceTimer);
          debounceTimer = null;
        }
      }
      if (!u.docChanged) return;
      // 仅对用户输入触发（跳过撤销、粘贴整篇或外部 setValue）
      const isUserInput = u.transactions.some((tr) => tr.isUserEvent('input'));
      if (!isUserInput) {
        cancelInflight();
        return;
      }
      if (!getAutoTrigger()) return;
      if (getEngine() !== 'ollama' && phase !== 'ready' && phase !== 'busy') return;
      if (!shouldAutoTriggerAt(u.view)) {
        cancelInflight();
        return;
      }

      const wait = Math.max(200, Math.min(2000, getDebounceMs()));
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (activeView && shouldAutoTriggerAt(activeView)) {
          void requestCompletion(activeView, false);
        }
      }, wait);
    });

    ctx.registerEditorExtension([ghostField, fimKeymap, fimAutoListener]);

    ctx.registerCommand({
      id: 'mod-fim:trigger',
      title: '触发 FIM 语法补全',
      subtitle: '在当前光标处生成幽灵字建议',
      shortcut: 'Alt+\\',
      run: () => {
        ctx.focusEditor();
        if (activeView) {
          void requestCompletion(activeView, true);
        } else {
          startLoadModel(false);
        }
      }
    });

    ctx.registerCommand({
      id: 'mod-fim:load',
      title: '加载 / 预热本地 FIM 模型',
      subtitle: '载入 Qmarkdownx-FIM-0.5B（4-bit WebGPU / WASM）',
      run: () => startLoadModel(false)
    });

    ctx.registerCommand({
      id: 'mod-fim:unload',
      title: '卸载 FIM 模型释放内存',
      run: () => {
        unloadWorkerModel();
        ctx.toast('已释放 FIM 模型显存与内存');
      }
    });

    ctx.on('settings:change', (e) => {
      if (e.moduleId !== 'fim-copilot') return;
      if (e.key === 'engine' || e.key === 'modelId' || e.key === 'hfMirror') {
        if (getEngine() === 'ollama') {
          unloadWorkerModel();
          phase = 'ready';
          activeDevice = 'ollama';
          statusDetail = `本机 Ollama · ${getModelId()}`;
        } else if (phase === 'ready' || phase === 'error') {
          unloadWorkerModel();
          statusDetail = '配置已变更，点击重新加载模型';
        }
      }
      renderUi();
    });

    renderUi();

    // 若用户之前已下载并缓存过同一模型，则自动在后台静默从本地 Cache API 预热
    if (
      getEngine() !== 'ollama' &&
      Boolean(ctx.getSetting('autoLoadWhenCached')) &&
      ctx.storage.get<string>('cachedModelKey', '') === cacheKey()
    ) {
      startLoadModel(false);
    }

    return () => {
      document.removeEventListener('click', onDocClick);
      pop.remove();
      unloadWorkerModel();
    };
  }
};

export default fimCopilotModule;
