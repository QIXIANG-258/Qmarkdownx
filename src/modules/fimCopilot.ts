import { Prec, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap } from '@codemirror/view';
import type { QmxModule } from '../kernel/types';

type FimEngine = 'rules' | 'ollama' | 'openai-api';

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
  opacity: 0.6;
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
  width: 344px;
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
.qmx-fim-seg {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
  padding: 3px;
  margin-bottom: 9px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--qmx-border, rgba(128,128,128,0.16)) 55%, transparent);
}
.qmx-fim-seg button {
  padding: 4px 6px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--qmx-ink-muted, #66706b);
  font-size: 11.5px;
  cursor: pointer;
}
.qmx-fim-seg button.is-active {
  background: var(--qmx-surface, #ffffff);
  color: var(--qmx-ink, #1e2421);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.qmx-fim-pop-meta {
  font-family: var(--qmx-font-mono, monospace);
  font-size: 11px;
  color: var(--qmx-ink-muted, #66706b);
  white-space: pre-line;
  word-break: break-word;
  margin-bottom: 9px;
  line-height: 1.55;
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
  line-height: 1.5;
  word-break: break-word;
}
.qmx-fim-tip {
  margin: 6px 0;
  padding: 6px 8px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--qmx-accent, #1d5642) 8%, transparent);
  color: var(--qmx-ink-muted, #4f5954);
  font-size: 11px;
  line-height: 1.5;
}
`;

const STOP_MARKERS = ['<|endoftext|>', '<|file_sep|>', '<|repo_name|>', '<|fim_prefix|>', '<|fim_middle|>', '<|im_end|>'];

function cleanCompletion(raw: string, suffix: string): string {
  let out = raw;
  for (const m of STOP_MARKERS) {
    const idx = out.indexOf(m);
    if (idx !== -1) out = out.slice(0, idx);
  }
  const suffixHead = suffix.slice(0, 32);
  if (suffixHead.length > 0 && out.length > 0) {
    const maxOverlap = Math.min(out.length, suffixHead.length);
    for (let k = maxOverlap; k >= 1; k--) {
      const tail = out.slice(out.length - k);
      if (suffixHead.startsWith(tail) && tail.trim().length > 0) {
        out = out.slice(0, out.length - k);
        break;
      }
    }
  }
  return out;
}

/**
 * 零延迟纯规则 Markdown 结构补全引擎（0 网络 · 0 内存 · 全端离线秒出）
 */
function suggestByRules(prefix: string, suffix: string): string {
  const lines = prefix.split('\n');
  const curLine = lines[lines.length - 1] ?? '';
  const prevLine = lines.length >= 2 ? lines[lines.length - 2] : '';
  const prev2Line = lines.length >= 3 ? lines[lines.length - 3] : '';
  const nextLine = (suffix.split('\n')[0] ?? '').trim();

  // 1. YAML Front-Matter 自动闭合（位于文档开头，已有至少 1 个 key: value 且未闭合）
  if (lines[0]?.trim() === '---' && lines.length >= 3 && curLine.trim() === '') {
    const closingBefore = lines.slice(1).some((l) => l.trim() === '---');
    const closingAfter = /^\s*---/m.test(suffix.slice(0, 80));
    if (!closingBefore && !closingAfter && /^[a-zA-Z0-9_-]+:\s*.+/.test(prevLine.trim())) {
      return '---';
    }
  }

  // 2. 未闭合的代码围栏：换行空行时建议闭合 ```
  const fenceMatches = prefix.match(/^[ \t]*```/gm) || [];
  if (fenceMatches.length % 2 === 1) {
    // 刚输入完 ``` 且下一行是代码内容 -> 猜测语言
    if (/^[ \t]*```$/.test(curLine) && suffix.startsWith('\n')) {
      const snippet = suffix.slice(1, 200);
      if (/^\s*(?:def |import |from \w+ import|class \w+\()/m.test(snippet)) return 'python';
      if (/^\s*\{[\s\S]*"[\w-]+"\s*:/m.test(snippet)) return 'json';
      if (/^\s*(?:export |import |interface |type |const \w+\s*:)/m.test(snippet)) return 'ts';
      if (/^\s*(?:npm |pnpm |git |curl |python |docker |cd )/m.test(snippet)) return 'bash';
      if (/^\s*(?:SELECT |INSERT |UPDATE |CREATE TABLE )/im.test(snippet)) return 'sql';
      if (/^\s*<[a-z]+[\s>]/i.test(snippet)) return 'html';
    }
    if (curLine.trim() === '' && prevLine.trim() !== '' && !/^[ \t]*```/.test(prevLine) && !nextLine.startsWith('```')) {
      return '```';
    }
    return '';
  }

  // 3. 未闭合的块级数学公式 $$
  const mathBlockMatches = prefix.match(/^[ \t]*\$\$\s*$/gm) || [];
  if (mathBlockMatches.length % 2 === 1) {
    if (curLine.trim() === '' && prevLine.trim() !== '' && prevLine.trim() !== '$$' && nextLine !== '$$') {
      return '$$';
    }
    return '';
  }

  // 4. GFM 表格表头下一行自动补齐精准列数分隔行 | --- | --- |
  const isTableRow = (l: string) => {
    const t = l.trim();
    return t.startsWith('|') && t.endsWith('|') && t.split('|').length >= 4;
  };
  const isTableSep = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(l);

  if (curLine.trim() === '' && isTableRow(prevLine) && !isTableSep(prevLine)) {
    const cols = prevLine
      .trim()
      .slice(1, -1)
      .split('|').length;
    if (!isTableRow(prev2Line) && !isTableSep(nextLine)) {
      return `| ${Array(cols).fill('---').join(' | ')} |`;
    }
    if (isTableSep(prev2Line) || isTableRow(prev2Line)) {
      return `| ${Array(cols).fill(' ').join(' | ')} |`;
    }
  }

  // 5. 任务列表 / 有序列表 / 引用块顺延
  if (curLine.trim() === '') {
    const taskM = prevLine.match(/^(\s*[-*+]\s+)\[[ xX]\]\s+\S/);
    if (taskM) return `${taskM[1]}[ ] `;
    const ordM = prevLine.match(/^(\s*)(\d+)\.\s+\S/);
    if (ordM) return `${ordM[1]}${Number(ordM[2]) + 1}. `;
    const quoteM = prevLine.match(/^(\s*>\s+)\S/);
    if (quoteM) return quoteM[1];
  }

  // 6. 行内链接 / 图片 / 未闭合 $ 闭合提示
  if (/!\[[^\]\n]+\]\($/.test(curLine) && !suffix.startsWith(')')) {
    return './assets/image.webp)';
  }
  if (/(?<!!)\[[^\]\n]+\]\($/.test(curLine) && !suffix.startsWith(')')) {
    return 'https://)';
  }
  if (/^\s*-\s+\[$/.test(curLine) && !suffix.startsWith(']')) {
    return ' ] ';
  }

  return '';
}

function shouldAutoTriggerAt(view: EditorView): boolean {
  const sel = view.state.selection.main;
  if (!sel.empty || view.composing) return false;
  const doc = view.state.doc;
  if (doc.length < 2) return false;
  const line = doc.lineAt(sel.head);
  const before = line.text.slice(0, sel.head - line.from);
  const after = line.text.slice(sel.head - line.from);
  if (!before.trim() && line.number === 1) return false;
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
    name: 'FIM 语法补全',
    version: '2.0.0',
    author: 'Qmarkdownx Core',
    description:
      '零下载、零浏览器显存负担的幽灵字补全客户端：内置 0 延迟 Markdown 语法规则，可无缝连接本机 Ollama（跑自训 Qmarkdownx-FIM-0.5B GGUF）或任意自定义远程 API。',
    category: 'writing',
    weightHint: '零依赖 ~5 KB',
    settingsSchema: [
      {
        key: 'engine',
        label: '补全引擎',
        description: 'Web 端专注极轻客户端；本地大模型推理推荐由本机 Ollama 托管 GGUF，换浏览器无需重复下载。',
        type: 'select',
        default: 'rules',
        options: [
          { label: '内置 Markdown 语法规则（0 延迟 / 零依赖）', value: 'rules' },
          { label: '本机 Ollama FIM（推荐跑 Qmarkdownx-FIM-0.5B GGUF）', value: 'ollama' },
          { label: '自定义远程 API（OpenAI / 兼容 FIM 接口）', value: 'openai-api' }
        ]
      },
      {
        key: 'autoTrigger',
        label: '停顿自动触发补全',
        type: 'boolean',
        default: true
      },
      {
        key: 'debounceMs',
        label: '远程 / Ollama 停顿延迟（毫秒）',
        type: 'number',
        default: 450,
        min: 150,
        max: 2000,
        step: 50
      },
      {
        key: 'maxNewTokens',
        label: '最大补全 Token 数（Ollama / API）',
        type: 'number',
        default: 40,
        min: 8,
        max: 128,
        step: 4
      },
      {
        key: 'ollamaEndpoint',
        label: 'Ollama API 地址',
        description: '浏览器直连本机 Ollama 需启动时设置环境变量 OLLAMA_ORIGINS=*',
        type: 'string',
        default: 'http://localhost:11434/api/generate',
        placeholder: 'http://localhost:11434/api/generate'
      },
      {
        key: 'ollamaModel',
        label: 'Ollama 模型名',
        type: 'string',
        default: 'qmarkdownx-fim',
        placeholder: 'qmarkdownx-fim'
      },
      {
        key: 'apiBaseUrl',
        label: '自定义 API Endpoint（Chat / Completions）',
        description: '例如 https://api.deepseek.com/beta/completions 或任意兼容 /v1/chat/completions 地址',
        type: 'string',
        default: '',
        placeholder: 'https://api.example.com/v1/chat/completions'
      },
      {
        key: 'apiModel',
        label: '自定义 API 模型名',
        type: 'string',
        default: '',
        placeholder: 'deepseek-chat / deepseek-v4.1-flash-1017'
      },
      {
        key: 'apiKey',
        label: '自定义 API Key（仅存本机浏览器 localStorage）',
        type: 'string',
        default: '',
        placeholder: 'sk-...'
      }
    ]
  },

  setup(ctx) {
    ctx.injectStyle(FIM_STYLE);

    type StatusPhase = 'ready' | 'busy' | 'error';
    let phase: StatusPhase = 'ready';
    let lastLatencyMs: number | null = null;
    let lastError = '';
    let lastProbeNote = '';
    let popoverOpen = false;

    let activeView: EditorView | null = null;
    let reqSeq = 0;
    let pendingReqPos: { reqId: number; pos: number } | null = null;
    let debounceTimer: number | null = null;
    let inflightAbort: AbortController | null = null;

    const getEngine = (): FimEngine => {
      const raw = String(ctx.getSetting('engine') || 'rules');
      if (raw === 'ollama' || raw === 'openai-api' || raw === 'rules') return raw;
      return 'rules';
    };
    const getAutoTrigger = () => Boolean(ctx.getSetting('autoTrigger'));
    const getDebounceMs = () => Number(ctx.getSetting('debounceMs') || 450);
    const getMaxTokens = () => Number(ctx.getSetting('maxNewTokens') || 40);
    const getOllamaUrl = () => String(ctx.getSetting('ollamaEndpoint') || 'http://localhost:11434/api/generate').trim();
    const getOllamaModel = () => String(ctx.getSetting('ollamaModel') || 'qmarkdownx-fim').trim();
    const getApiUrl = () => String(ctx.getSetting('apiBaseUrl') || '').trim();
    const getApiModel = () => String(ctx.getSetting('apiModel') || '').trim();
    const getApiKey = () => String(ctx.getSetting('apiKey') || '').trim();

    /* ── Status Pill & Compact Popover ── */
    const wrap = document.createElement('span');
    wrap.className = 'qmx-fim-wrap';

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'qmx-fim-pill';
    pill.title = 'FIM 语法补全（Alt+\\ 触发 · Tab 采纳 · Esc 取消）';

    const dot = document.createElement('span');
    dot.className = 'qmx-fim-dot';
    const label = document.createElement('span');
    pill.append(dot, label);

    const pop = document.createElement('div');
    pop.className = 'qmx-fim-pop';
    pop.hidden = true;
    pop.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(pop);

    const switchEngine = (next: FimEngine) => {
      cancelInflight();
      lastError = '';
      lastProbeNote = '';
      lastLatencyMs = null;
      phase = 'ready';
      ctx.setSetting('engine', next);
      renderUi();
    };

    const probeOllama = async () => {
      lastError = '';
      lastProbeNote = '正在检测本机 Ollama 服务…';
      renderUi();
      try {
        const base = getOllamaUrl().replace(/\/api\/generate\/?$/, '');
        const resp = await fetch(`${base}/api/tags`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = (await resp.json()) as { models?: Array<{ name: string }> };
        const names = (data.models || []).map((m) => m.name);
        const want = getOllamaModel();
        const found = names.some((n) => n === want || n.startsWith(`${want}:`));
        if (found) {
          phase = 'ready';
          lastProbeNote = `已连通本机 Ollama，检测到模型「${want}」`;
          ctx.toast(`本机 Ollama 已连通（${want}）`);
        } else {
          lastProbeNote = `已连通 Ollama，但未找到「${want}」（现有 ${names.length} 个模型：${names.slice(0, 3).join(', ') || '无'}）`;
        }
      } catch (err) {
        phase = 'error';
        lastProbeNote = '';
        lastError =
          `无法连接 ${getOllamaUrl()}（${err instanceof Error ? err.message : String(err)}）。` +
          `请确认本机已启动 Ollama 并放行跨域：OLLAMA_ORIGINS=*`;
      }
      renderUi();
    };

    const renderUi = () => {
      const eng = getEngine();
      pill.classList.toggle('is-ready', phase === 'ready' || phase === 'busy');
      pill.classList.toggle('is-busy', phase === 'busy');
      pill.classList.toggle('is-error', phase === 'error');

      if (phase === 'busy') {
        label.textContent = 'FIM · 补全中…';
      } else if (phase === 'error') {
        label.textContent = 'FIM · 连接异常';
      } else if (eng === 'rules') {
        label.textContent = 'FIM · 规则';
      } else if (eng === 'ollama') {
        label.textContent = 'FIM · Ollama';
      } else {
        label.textContent = 'FIM · API';
      }

      if (!popoverOpen) return;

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

      // 3-mode segmented switcher
      const seg = document.createElement('div');
      seg.className = 'qmx-fim-seg';
      const modes: Array<{ id: FimEngine; text: string }> = [
        { id: 'rules', text: '内置规则' },
        { id: 'ollama', text: '本机 Ollama' },
        { id: 'openai-api', text: '自定义 API' }
      ];
      for (const m of modes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = m.text;
        b.classList.toggle('is-active', eng === m.id);
        b.addEventListener('click', () => switchEngine(m.id));
        seg.appendChild(b);
      }

      const meta = document.createElement('div');
      meta.className = 'qmx-fim-pop-meta';
      if (eng === 'rules') {
        meta.textContent =
          '引擎：内置纯规则（0 下载 · 0 延迟 · 离线可用）\n' +
          '覆盖：GFM 表格分隔/续行、围栏/语言、$$ 公式、YAML、列表与链接闭合';
      } else if (eng === 'ollama') {
        meta.textContent =
          `引擎：本机 Ollama（模型常驻本机硬盘，零浏览器缓存）\n` +
          `模型：${getOllamaModel()} · 地址：${getOllamaUrl()}` +
          (lastLatencyMs !== null ? `\n上次耗时：${lastLatencyMs} ms` : '');
      } else {
        meta.textContent =
          `引擎：自定义远程 API（Key 仅存本机）\n` +
          `模型：${getApiModel() || '未配置（请在模块设置填写）'}` +
          (lastLatencyMs !== null ? ` · 上次耗时：${lastLatencyMs} ms` : '');
      }

      pop.append(head, seg, meta);

      if (lastProbeNote) {
        const tip = document.createElement('div');
        tip.className = 'qmx-fim-tip';
        tip.textContent = lastProbeNote;
        pop.appendChild(tip);
      }

      if (phase === 'error' && lastError) {
        const errBox = document.createElement('div');
        errBox.className = 'qmx-fim-err';
        errBox.textContent = lastError;
        pop.appendChild(errBox);
      }

      const actions = document.createElement('div');
      actions.className = 'qmx-fim-actions';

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

      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      autoBtn.className = 'qmx-fim-act';
      autoBtn.textContent = autoOn ? '停顿触发：开' : '停顿触发：关';
      autoBtn.addEventListener('click', () => {
        ctx.setSetting('autoTrigger', !autoOn);
        renderUi();
      });
      actions.appendChild(autoBtn);

      if (eng === 'ollama') {
        const probeBtn = document.createElement('button');
        probeBtn.type = 'button';
        probeBtn.className = 'qmx-fim-act';
        probeBtn.textContent = '连通测试';
        probeBtn.addEventListener('click', () => void probeOllama());
        actions.appendChild(probeBtn);
      }

      const kbd = document.createElement('div');
      kbd.className = 'qmx-fim-kbd';
      kbd.textContent = 'Tab 采纳整段 · Alt+→ 逐词采纳 · Esc 取消 · Alt+\\ 手动触发';

      pop.append(actions, kbd);
    };

    pill.addEventListener('click', (e) => {
      e.stopPropagation();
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

    const cancelInflight = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      pendingReqPos = null;
      if (inflightAbort) {
        inflightAbort.abort();
        inflightAbort = null;
      }
      if (phase === 'busy') {
        phase = 'ready';
        renderUi();
      }
    };

    const applyGhostIfCurrent = (view: EditorView, reqId: number, pos: number, text: string) => {
      if (
        pendingReqPos?.reqId === reqId &&
        view.state.selection.main.empty &&
        view.state.selection.main.head === pos &&
        text
      ) {
        view.dispatch({ effects: setGhostEffect.of({ pos, text }) });
      }
    };

    /* ── Completion Dispatch (Rules / Ollama / Custom API) ── */
    const requestCompletion = async (view: EditorView, manual: boolean) => {
      activeView = view;
      const sel = view.state.selection.main;
      if (!sel.empty || view.composing) return;

      const pos = sel.head;
      const fullDoc = view.state.doc.toString();
      const prefix = fullDoc.slice(Math.max(0, pos - 1400), pos);
      const suffix = fullDoc.slice(pos, Math.min(fullDoc.length, pos + 500));
      const eng = getEngine();

      // 1) 内置零延迟语法规则引擎
      if (eng === 'rules') {
        const reqId = ++reqSeq;
        pendingReqPos = { reqId, pos };
        const suggestion = suggestByRules(prefix, suffix);
        lastLatencyMs = 0;
        if (suggestion) {
          applyGhostIfCurrent(view, reqId, pos, suggestion);
        } else if (manual) {
          ctx.toast('当前位置暂无内置规则建议（可切换本机 Ollama 或自定义 API 进行全文续写）');
        }
        return;
      }

      if (!manual && prefix.trim().length < 4) return;

      if (inflightAbort) inflightAbort.abort();
      inflightAbort = new AbortController();
      const reqId = ++reqSeq;
      pendingReqPos = { reqId, pos };
      phase = 'busy';
      lastError = '';
      renderUi();

      const t0 = performance.now();

      try {
        let rawText = '';

        if (eng === 'ollama') {
          const resp = await fetch(getOllamaUrl(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: inflightAbort.signal,
            body: JSON.stringify({
              model: getOllamaModel(),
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
          rawText = String(data.response ?? '');
        } else {
          // Custom OpenAI / FIM compatible API
          const url = getApiUrl();
          const model = getApiModel();
          if (!url || !model) {
            throw new Error('请先在右上角「模块 → FIM 语法补全」中填写 API Endpoint 与模型名');
          }
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          const key = getApiKey();
          if (key) headers.Authorization = `Bearer ${key}`;

          const isChat = /\/chat\/completions\/?$/i.test(url);
          const payload = isChat
            ? {
                model,
                temperature: 0,
                max_tokens: getMaxTokens(),
                messages: [
                  {
                    role: 'system',
                    content:
                      '你是精准的 Markdown 光标补全器（FIM）。只输出应插入在 <CURSOR> 位置的极简文本，禁止解释、禁止复读前后文、禁止包裹多余代码块。'
                  },
                  {
                    role: 'user',
                    content: `${prefix}<CURSOR>${suffix}`
                  }
                ]
              }
            : {
                model,
                prompt: prefix,
                suffix,
                temperature: 0,
                max_tokens: getMaxTokens(),
                stop: ['<|endoftext|>', '<|file_sep|>', '<|fim_prefix|>']
              };

          const resp = await fetch(url, {
            method: 'POST',
            headers,
            signal: inflightAbort.signal,
            body: JSON.stringify(payload)
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = (await resp.json()) as {
            choices?: Array<{ text?: string; message?: { content?: string } }>;
          };
          const ch = data.choices?.[0];
          rawText = String(ch?.text ?? ch?.message?.content ?? '');
        }

        const cleaned = cleanCompletion(rawText, suffix);
        phase = 'ready';
        lastLatencyMs = Math.round(performance.now() - t0);
        renderUi();
        applyGhostIfCurrent(view, reqId, pos, cleaned);
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          phase = 'ready';
          renderUi();
          return;
        }
        phase = 'error';
        lastError =
          eng === 'ollama'
            ? `连接本机 Ollama 失败（${err instanceof Error ? err.message : String(err)}）。请确认 Ollama 运行中并设置 OLLAMA_ORIGINS=*`
            : `远程 API 调用失败：${err instanceof Error ? err.message : String(err)}`;
        renderUi();
        if (manual) {
          popoverOpen = true;
          pop.hidden = false;
          renderUi();
        }
      }
    };

    /* ── CodeMirror 6 Ghost Text Extension & Keymap ── */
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
      const isUserInput = u.transactions.some((tr) => tr.isUserEvent('input'));
      if (!isUserInput) {
        cancelInflight();
        return;
      }
      if (!getAutoTrigger()) return;
      if (!shouldAutoTriggerAt(u.view)) {
        cancelInflight();
        return;
      }

      const eng = getEngine();
      // 内置规则几乎 0ms，只需轻微 60ms 抖动避免击键闪屏
      const wait = eng === 'rules' ? 60 : Math.max(150, Math.min(2000, getDebounceMs()));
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
        if (activeView) void requestCompletion(activeView, true);
      }
    });

    ctx.registerCommand({
      id: 'mod-fim:probe-ollama',
      title: '测试本机 Ollama 连通性',
      run: () => {
        popoverOpen = true;
        pop.hidden = false;
        void probeOllama();
      }
    });

    ctx.on('settings:change', (e) => {
      if (e.moduleId !== 'fim-copilot') return;
      lastError = '';
      lastProbeNote = '';
      phase = 'ready';
      renderUi();
    });

    renderUi();

    return () => {
      document.removeEventListener('click', onDocClick);
      pop.remove();
      cancelInflight();
    };
  }
};

export default fimCopilotModule;
