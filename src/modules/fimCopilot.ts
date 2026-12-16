import { Prec, StateEffect, StateField } from '@codemirror/state';
import { Decoration, EditorView, WidgetType, keymap } from '@codemirror/view';
import {
  desktopAiCancel,
  desktopAiComplete,
  desktopAiDownload,
  desktopAiImportGguf,
  desktopAiOpenModelsDir,
  desktopAiStart,
  desktopAiStatus,
  desktopAiStop,
  isTauriDesktop,
  type DesktopAiProgress,
  type DesktopAiStatus
} from '../kernel/desktopBridge';
import type { QmxModule } from '../kernel/types';

type FimEngine = 'desktop-local' | 'rules' | 'ollama' | 'openai-api';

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
    // Prefix-match anti-flicker: if the user types characters matching the head of the active ghost,
    // trim the matched prefix smoothly in-place without flashing or re-requesting!
    if (tr.docChanged && value && tr.selection && tr.selection.main.empty) {
      let pureMatch: string | null = null;
      let changeCount = 0;
      tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
        changeCount++;
        if (changeCount === 1 && fromA === toA && fromA === value.pos) {
          pureMatch = inserted.toString();
        }
      });
      if (
        changeCount === 1 &&
        pureMatch !== null &&
        (pureMatch as string).length > 0 &&
        value.text.startsWith(pureMatch) &&
        tr.selection.main.head === value.pos + (pureMatch as string).length
      ) {
        const rest = value.text.slice((pureMatch as string).length);
        return rest.length > 0 ? { pos: value.pos + (pureMatch as string).length, text: rest } : null;
      }
      return null;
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
  width: 364px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--qmx-border-strong, rgba(128,128,128,0.24));
  background: var(--qmx-bg-elevated, #ffffff);
  color: var(--qmx-ink, #1e2421);
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.22);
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
  gap: 4px;
  padding: 3px;
  margin-bottom: 9px;
  border-radius: 7px;
  background: var(--qmx-bg-surface, rgba(128,128,128,0.14));
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.18));
}
.qmx-fim-seg.cols-3 { grid-template-columns: repeat(3, 1fr); }
.qmx-fim-seg.cols-4 { grid-template-columns: repeat(4, 1fr); }
.qmx-fim-seg button {
  padding: 4px 4px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--qmx-ink-muted, #66706b);
  font-size: 11.5px;
  cursor: pointer;
  white-space: nowrap;
}
.qmx-fim-seg button.is-active {
  background: var(--qmx-bg-elevated, #ffffff);
  color: var(--qmx-ink, #1e2421);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}
.qmx-fim-model-select {
  width: 100%;
  margin-bottom: 8px;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid var(--qmx-border, rgba(128,128,128,0.24));
  background: var(--qmx-bg, #faf8f4);
  color: var(--qmx-ink, #1e2421);
  font-size: 12px;
}
.qmx-fim-bar {
  height: 4px;
  border-radius: 99px;
  background: var(--qmx-border, rgba(128,128,128,0.18));
  overflow: hidden;
  margin: 6px 0 9px;
}
.qmx-fim-bar-fill {
  height: 100%;
  width: 0%;
  background: var(--qmx-accent, #1d5642);
  transition: width 160ms ease;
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
.qmx-fim-act:disabled {
  opacity: 0.55;
  cursor: default;
}
.qmx-fim-act.is-primary {
  background: var(--qmx-accent, #1d5642);
  border-color: var(--qmx-accent, #1d5642);
  color: #faf8f4;
}
[data-qmx-dark="1"] .qmx-fim-act.is-primary {
  color: #101814;
}
.qmx-fim-act.is-primary:hover {
  opacity: 0.92;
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

  if (lines[0]?.trim() === '---' && lines.length >= 3 && curLine.trim() === '') {
    const closingBefore = lines.slice(1).some((l) => l.trim() === '---');
    const closingAfter = /^\s*---/m.test(suffix.slice(0, 80));
    if (!closingBefore && !closingAfter && /^[a-zA-Z0-9_-]+:\s*.+/.test(prevLine.trim())) {
      return '---';
    }
  }

  const fenceMatches = prefix.match(/^[ \t]*```/gm) || [];
  if (fenceMatches.length % 2 === 1) {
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

  const mathBlockMatches = prefix.match(/^[ \t]*\$\$\s*$/gm) || [];
  if (mathBlockMatches.length % 2 === 1) {
    if (curLine.trim() === '' && prevLine.trim() !== '' && prevLine.trim() !== '$$' && nextLine !== '$$') {
      return '$$';
    }
    return '';
  }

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

  if (curLine.trim() === '') {
    const taskM = prevLine.match(/^(\s*[-*+]\s+)\[[ xX]\]\s+\S/);
    if (taskM) return `${taskM[1]}[ ] `;
    const ordM = prevLine.match(/^(\s*)(\d+)\.\s+\S/);
    if (ordM) return `${ordM[1]}${Number(ordM[2]) + 1}. `;
    const quoteM = prevLine.match(/^(\s*>\s+)\S/);
    if (quoteM) return quoteM[1];
  }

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

type CursorKind = 'code' | 'table' | 'math' | 'yaml' | 'list' | 'prose';

function classifyCursorContext(fullBefore: string, suffix: string): CursorKind {
  const lines = fullBefore.split('\n');
  const curLine = lines[lines.length - 1] ?? '';
  const prevLine = lines.length >= 2 ? lines[lines.length - 2] : '';

  // Inside YAML frontmatter at top of doc
  if (lines[0]?.trim() === '---' && lines.length >= 2) {
    const closed = lines.slice(1).some((l) => l.trim() === '---');
    if (!closed) return 'yaml';
  }
  // Inside fenced code block
  const fences = fullBefore.match(/^[ \t]*```/gm) || [];
  if (fences.length % 2 === 1) return 'code';

  // Inside block math $$ ... $$
  const mathBlocks = fullBefore.match(/^[ \t]*\$\$\s*$/gm) || [];
  if (mathBlocks.length % 2 === 1) return 'math';
  // Inline math $...$
  const curMathCount = (curLine.match(/(?<!\\)\$/g) || []).length;
  if (curMathCount % 2 === 1) return 'math';

  // Inside GFM table
  const looksTable = (l: string) => l.trim().startsWith('|') && l.includes('|');
  if (looksTable(curLine) || (curLine.trim() === '' && looksTable(prevLine))) return 'table';

  // Inside list / blockquote
  if (/^\s*(?:[-*+]|\d+\.|>)\s/.test(curLine) || (curLine.trim() === '' && /^\s*(?:[-*+]|\d+\.|>)\s/.test(prevLine))) {
    return 'list';
  }
  void suffix;
  return 'prose';
}

function getContextStops(kind: CursorKind): string[] {
  if (kind === 'prose') return ['\n\n', '\n#'];
  if (kind === 'list') return ['\n\n'];
  return [];
}

/**
 * Block-aligned sliding window aligned to 768-token training distribution:
 * - Prefix <= ~960 chars (~512 tokens), start snapped to 512-char block boundaries
 *   so llama-server's `cache_prompt: true` maintains ~98% KV Cache hit rate on long docs!
 * - On long docs (start > 0), prepends a stable H1/H2 outline anchor (frozen per block).
 * - Suffix <= 240 chars (~140 tokens).
 */
function buildFimContext(fullDoc: string, pos: number): { prefix: string; suffix: string; kind: CursorKind } {
  const PREFIX_TARGET = 960;
  const BLOCK_STEP = 512;
  const SUFFIX_MAX = 240;

  const fullBefore = fullDoc.slice(0, pos);
  const suffix = fullDoc.slice(pos, Math.min(fullDoc.length, pos + SUFFIX_MAX));
  const kind = classifyCursorContext(fullBefore, suffix);

  if (pos <= PREFIX_TARGET) {
    return { prefix: fullBefore, suffix, kind };
  }

  // Snap start down to fixed 512-char boundary so prefix head stays immutable for 512 chars of typing
  const rawStart = Math.max(0, pos - PREFIX_TARGET);
  const blockStart = Math.floor(rawStart / BLOCK_STEP) * BLOCK_STEP;
  const slice = fullDoc.slice(blockStart, pos);

  // Extract a tiny stable outline anchor from text strictly before blockStart (never mutates within a block)
  const earlier = fullDoc.slice(0, blockStart);
  const headings = earlier
    .split('\n')
    .filter((l) => /^#{1,2}\s+\S/.test(l))
    .slice(-3)
    .join('\n')
    .slice(0, 160);

  const prefix = headings ? `${headings}\n\n${slice}` : slice;
  return { prefix, suffix, kind };
}

function nextChunkLength(text: string): number {
  const m = text.match(/^(?:\s+|[\u4e00-\u9fff]{1,4}|[A-Za-z0-9_]+|[^\s\u4e00-\u9fffA-Za-z0-9_]+)/);
  return m ? m[0].length : text.length;
}

const fimCopilotModule: QmxModule = {
  manifest: {
    id: 'fim-copilot',
    name: 'FIM 语法补全',
    version: '2.2.0',
    author: 'Qmarkdownx Core',
    description:
      '规则优先抢答 + AI 语义兜底的幽灵字补全：支持块对齐 KV Cache、防闪烁前缀匹配、分场景停笔与桌面端内置 0.5B/1.5B GPU 模型管家。',
    category: 'writing',
    weightHint: '零依赖 ~7 KB',
    settingsSchema: [
      {
        key: 'engine',
        label: '补全引擎',
        description: '桌面端推荐使用「本地内置模型」免装 Ollama 直接运行；Web 端推荐「内置规则」或「本机 Ollama」。AI 模式下确定性语法仍由规则 0ms 优先抢答。',
        type: 'select',
        default: isTauriDesktop() ? 'desktop-local' : 'rules',
        options: [
          ...(isTauriDesktop()
            ? [{ label: '桌面内置本地模型（自训 Qmarkdownx-FIM 0.5B / 1.5B）', value: 'desktop-local' }]
            : []),
          { label: '内置 Markdown 语法规则（0 延迟 / 零依赖）', value: 'rules' },
          { label: '本机 Ollama FIM', value: 'ollama' },
          { label: '自定义远程 API（OpenAI / 兼容 FIM 接口）', value: 'openai-api' }
        ]
      },
      ...(isTauriDesktop()
        ? [
            {
              key: 'desktopModelId',
              label: '桌面内置模型档位',
              type: 'select' as const,
              default: 'q4_k_m',
              options: [
                { label: '0.5B Q4_K_M · 398 MB（极速轻量）', value: 'q4_k_m' },
                { label: '0.5B Q8_0 · 531 MB（轻量无损）', value: 'q8_0' },
                { label: '1.5B Q4_K_M · 986 MB（推荐高精度）', value: '1.5b_q4_k_m' },
                { label: '1.5B Q8_0 · 1.65 GB（1.5B 满血精度）', value: '1.5b_q8_0' }
              ]
            },
            {
              key: 'desktopHfMirror',
              label: '桌面模型下载源',
              description: '原生后端无跨域限制，国内无代理可直接选 HF-Mirror。',
              type: 'select' as const,
              default: 'https://huggingface.co',
              options: [
                { label: 'Hugging Face 官方（自动跟随系统代理）', value: 'https://huggingface.co' },
                { label: 'HF-Mirror 国内直连镜像', value: 'https://hf-mirror.com' }
              ]
            },
            {
              key: 'autoStartDesktopAi',
              label: '桌面端启动时自动唤醒已下载的本地模型',
              type: 'boolean' as const,
              default: true
            }
          ]
        : []),
      {
        key: 'autoTrigger',
        label: '停顿自动触发补全',
        type: 'boolean',
        default: true
      },
      {
        key: 'debounceMs',
        label: 'AI 补全停顿延迟（毫秒）',
        type: 'number',
        default: 380,
        min: 150,
        max: 2000,
        step: 50
      },
      {
        key: 'maxNewTokens',
        label: '最大补全 Token 数（AI 模式）',
        type: 'number',
        default: 40,
        min: 8,
        max: 128,
        step: 4
      },
      {
        key: 'ollamaEndpoint',
        label: 'Ollama API 地址',
        description: '浏览器直连本机 Ollama 需启动时设置 OLLAMA_ORIGINS=*',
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
        label: '自定义 API Key（仅存本机）',
        type: 'string',
        default: '',
        placeholder: 'sk-...'
      }
    ]
  },

  setup(ctx) {
    ctx.injectStyle(FIM_STYLE);

    const desktop = isTauriDesktop();

    type StatusPhase = 'ready' | 'idle' | 'loading' | 'busy' | 'error';
    let phase: StatusPhase = desktop ? 'idle' : 'ready';
    let lastLatencyMs: number | null = null;
    let lastError = '';
    let lastProbeNote = '';
    let lastFixCommand = '';
    let popoverOpen = false;

    // Desktop local AI state
    let desktopStatus: DesktopAiStatus | null = null;
    let progressInfo: DesktopAiProgress | null = null;

    let activeView: EditorView | null = null;
    let reqSeq = 0;
    let pendingReqPos: { reqId: number; pos: number } | null = null;
    let debounceTimer: number | null = null;
    let inflightAbort: AbortController | null = null;

    const getEngine = (): FimEngine => {
      const raw = String(ctx.getSetting('engine') || (desktop ? 'desktop-local' : 'rules'));
      if (raw === 'desktop-local' && desktop) return 'desktop-local';
      if (raw === 'ollama' || raw === 'openai-api' || raw === 'rules') return raw;
      return desktop ? 'desktop-local' : 'rules';
    };
    const getDesktopModelId = () => String(ctx.getSetting('desktopModelId') || 'q4_k_m');
    const getDesktopMirror = () => String(ctx.getSetting('desktopHfMirror') || 'https://huggingface.co');
    const getAutoTrigger = () => Boolean(ctx.getSetting('autoTrigger'));
    const getDebounceMs = () => Number(ctx.getSetting('debounceMs') || 380);
    const getMaxTokens = () => Number(ctx.getSetting('maxNewTokens') || 40);
    const getOllamaUrl = () => String(ctx.getSetting('ollamaEndpoint') || 'http://localhost:11434/api/generate').trim();
    const getOllamaModel = () => String(ctx.getSetting('ollamaModel') || 'qmarkdownx-fim').trim();
    const getApiUrl = () => String(ctx.getSetting('apiBaseUrl') || '').trim();
    const getApiModel = () => String(ctx.getSetting('apiModel') || '').trim();
    const getApiKey = () => String(ctx.getSetting('apiKey') || '').trim();

    /* ── Status Pill & Popover ── */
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

    const syncDesktopStatus = async (): Promise<DesktopAiStatus | null> => {
      if (!desktop) return null;
      try {
        desktopStatus = await desktopAiStatus();
        if (getEngine() === 'desktop-local' && phase !== 'loading' && phase !== 'busy') {
          phase = desktopStatus.running ? 'ready' : 'idle';
        }
        renderUi();
        return desktopStatus;
      } catch (err) {
        lastError = `读取本地 AI 状态失败：${err instanceof Error ? err.message : String(err)}`;
        renderUi();
        return null;
      }
    };

    const downloadAndStartDesktopModel = async (modelId: string) => {
      if (!desktop || phase === 'loading') return;
      lastError = '';
      lastProbeNote = '';
      phase = 'loading';
      progressInfo = { stage: 'engine', percent: 2, downloadedMb: 0, totalMb: 0, detail: '准备本地推理引擎与模型…' };
      renderUi();
      try {
        desktopStatus = await desktopAiDownload(modelId, getDesktopMirror());
        progressInfo = { stage: 'starting', percent: 99, downloadedMb: 0, totalMb: 0, detail: '正在启动本地 llama-server…' };
        renderUi();
        desktopStatus = await desktopAiStart(modelId);
        progressInfo = null;
        phase = desktopStatus.running ? 'ready' : 'idle';
        const backendTag = desktopStatus.backend || '本地';
        ctx.toast(`本地 FIM 模型已就绪（${backendTag}）`);
      } catch (err) {
        progressInfo = null;
        phase = 'error';
        lastError = `${err instanceof Error ? err.message : String(err)}`;
        popoverOpen = true;
        pop.hidden = false;
      }
      renderUi();
    };

    const startCachedDesktopModel = async (modelId: string, silent = false) => {
      if (!desktop || phase === 'loading') return;
      lastError = '';
      phase = 'loading';
      progressInfo = { stage: 'starting', percent: 60, downloadedMb: 0, totalMb: 0, detail: '正在启动本地 llama-server…' };
      renderUi();
      try {
        desktopStatus = await desktopAiStart(modelId);
        progressInfo = null;
        phase = desktopStatus.running ? 'ready' : 'idle';
        if (!silent) ctx.toast(`本地 FIM 模型已就绪（${desktopStatus.backend || '本地'}）`);
      } catch (err) {
        progressInfo = null;
        phase = 'error';
        lastError = `${err instanceof Error ? err.message : String(err)}`;
      }
      renderUi();
    };

    const stopDesktopModel = async () => {
      if (!desktop) return;
      cancelInflight();
      try {
        desktopStatus = await desktopAiStop();
        phase = 'idle';
        lastLatencyMs = null;
        ctx.toast('已停止本地推理引擎并释放显存');
      } catch (err) {
        lastError = String(err);
      }
      renderUi();
    };

    const switchEngine = (next: FimEngine) => {
      cancelInflight();
      lastError = '';
      lastProbeNote = '';
      lastLatencyMs = null;
      if (next === 'desktop-local') {
        phase = desktopStatus?.running ? 'ready' : 'idle';
      } else {
        phase = 'ready';
      }
      ctx.setSetting('engine', next);
      renderUi();
    };

    const probeOllama = async () => {
      lastError = '';
      lastFixCommand = '';
      lastProbeNote = '正在诊断本机 Ollama 服务与跨域配置…';
      renderUi();
      const base = getOllamaUrl().replace(/\/api\/generate\/?$/, '');
      const want = getOllamaModel();
      try {
        const resp = await fetch(`${base}/api/tags`);
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = (await resp.json()) as { models?: Array<{ name: string }> };
        const names = (data.models || []).map((m) => m.name);
        const found = names.some((n) => n === want || n.startsWith(`${want}:`));
        if (found) {
          phase = 'ready';
          lastProbeNote = `已连通本机 Ollama，检测到模型「${want}」`;
          ctx.toast(`本机 Ollama 已连通（${want}）`);
        } else {
          phase = 'error';
          lastProbeNote = '';
          lastError = `Ollama 服务已运行，但尚未导入模型「${want}」（现有：${names.slice(0, 3).join(', ') || '无'}）。`;
          lastFixCommand = `ollama create ${want} -f Modelfile`;
        }
      } catch {
        // Distinguish "service running but CORS blocked" vs "service not started" via no-cors probe
        let corsBlocked = false;
        try {
          await fetch(`${base}/api/tags`, { mode: 'no-cors' });
          corsBlocked = true;
        } catch {
          corsBlocked = false;
        }
        phase = 'error';
        lastProbeNote = '';
        if (corsBlocked) {
          lastError = `诊断结果：本机 Ollama 已在运行，但被浏览器 CORS 拦截。请关闭当前 Ollama 后用下方命令重启并放行跨域：`;
        } else {
          lastError = `诊断结果：未检测到本机 Ollama 服务（${base} 无响应）。请先安装并运行下方启动命令：`;
        }
        lastFixCommand = `$env:OLLAMA_ORIGINS="*"; ollama serve`;
      }
      renderUi();
    };

    const renderUi = () => {
      const eng = getEngine();
      pill.classList.toggle('is-ready', phase === 'ready' || phase === 'busy');
      pill.classList.toggle('is-busy', phase === 'loading' || phase === 'busy');
      pill.classList.toggle('is-error', phase === 'error');

      if (phase === 'loading') {
        const pct = progressInfo?.percent ?? 0;
        label.textContent = pct > 0 && pct < 99 ? `FIM · ${pct}%` : 'FIM · 启动中…';
      } else if (phase === 'busy') {
        label.textContent = 'FIM · 补全中…';
      } else if (phase === 'error') {
        label.textContent = 'FIM · 异常';
      } else if (eng === 'desktop-local') {
        if (desktopStatus?.running) {
          const shortBack = desktopStatus.backend?.includes('GPU') ? 'GPU' : 'CPU';
          const aid = desktopStatus.activeModelId || '';
          const sizeTag = aid.includes('1.5b') ? '1.5B ' : aid.startsWith('q') ? '0.5B ' : '本地 ';
          label.textContent = `FIM · ${sizeTag}${shortBack}`;
        } else {
          label.textContent = 'FIM · 本地未启';
        }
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

      const seg = document.createElement('div');
      seg.className = `qmx-fim-seg ${desktop ? 'cols-4' : 'cols-3'}`;
      const modes: Array<{ id: FimEngine; text: string }> = [
        ...(desktop ? [{ id: 'desktop-local' as const, text: '本地模型' }] : []),
        { id: 'rules', text: '内置规则' },
        { id: 'ollama', text: 'Ollama' },
        { id: 'openai-api', text: '远程 API' }
      ];
      for (const m of modes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = m.text;
        b.classList.toggle('is-active', eng === m.id);
        b.addEventListener('click', () => switchEngine(m.id));
        seg.appendChild(b);
      }

      pop.append(head, seg);

      if (eng === 'desktop-local' && desktop) {
        const models = desktopStatus?.models || [
          { id: 'q4_k_m', name: 'Qmarkdownx-FIM-0.5B (Q4_K_M · 极速轻量)', filename: 'Qmarkdownx-FIM-0.5B-Q4_K_M.gguf', sizeMb: 398, downloaded: false, path: '', custom: false },
          { id: 'q8_0', name: 'Qmarkdownx-FIM-0.5B (Q8_0 · 轻量无损)', filename: 'Qmarkdownx-FIM-0.5B-Q8_0.gguf', sizeMb: 531, downloaded: false, path: '', custom: false },
          { id: '1.5b_q4_k_m', name: 'Qmarkdownx-FIM-1.5B (Q4_K_M · 推荐高精度)', filename: 'Qmarkdownx-FIM-1.5B-Q4_K_M.gguf', sizeMb: 986, downloaded: false, path: '', custom: false },
          { id: '1.5b_q8_0', name: 'Qmarkdownx-FIM-1.5B (Q8_0 · 1.5B 满血精度)', filename: 'Qmarkdownx-FIM-1.5B-Q8_0.gguf', sizeMb: 1650, downloaded: false, path: '', custom: false }
        ];
        const selId = getDesktopModelId();
        const curModel = models.find((m) => m.id === selId) || models[0];

        const selectEl = document.createElement('select');
        selectEl.className = 'qmx-fim-model-select';
        selectEl.disabled = phase === 'loading';
        for (const m of models) {
          const opt = document.createElement('option');
          opt.value = m.id;
          opt.textContent = `${m.name} · ${m.sizeMb} MB${m.downloaded ? ' [已下载]' : ''}`;
          opt.selected = m.id === curModel.id;
          selectEl.appendChild(opt);
        }
        selectEl.addEventListener('change', () => {
          ctx.setSetting('desktopModelId', selectEl.value);
          renderUi();
        });
        pop.appendChild(selectEl);

        const meta = document.createElement('div');
        meta.className = 'qmx-fim-pop-meta';
        if (phase === 'loading' && progressInfo) {
          meta.textContent = `状态：${progressInfo.detail}`;
        } else if (desktopStatus?.running) {
          const sameModel = desktopStatus.activeModelId === curModel.id;
          meta.textContent =
            `引擎：内置 llama-server（${desktopStatus.backend || '本地'} · 端口 ${desktopStatus.port}）\n` +
            `运行中：${desktopStatus.activeModelId}${sameModel ? '' : '（点击切换启动所选模型）'}` +
            (lastLatencyMs !== null ? ` · 上次耗时 ${lastLatencyMs} ms` : '') +
            `\n策略：规则 0ms 抢答 + 块对齐 KV Cache · 闲置 10 分钟自动释显存`;
        } else {
          const readyFlag = curModel.downloaded && desktopStatus?.engineInstalled;
          const hwHint =
            desktopStatus?.hasGpu === true
              ? '（检测到 Vulkan GPU，推荐 1.5B-Q4_K_M）'
              : desktopStatus?.hasGpu === false
                ? '（CPU 环境，推荐 0.5B-Q4_K_M）'
                : '';
          meta.textContent = readyFlag
            ? `状态：模型与引擎已缓存在本地，点击秒启${hwHint}`
            : `状态：首次需下载推理引擎 (~29 MB) 与 ${curModel.sizeMb} MB 权重${hwHint}`;
        }
        pop.appendChild(meta);

        if (phase === 'loading') {
          const bar = document.createElement('div');
          bar.className = 'qmx-fim-bar';
          const fill = document.createElement('div');
          fill.className = 'qmx-fim-bar-fill';
          fill.style.width = `${progressInfo?.percent ?? 5}%`;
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

        const isCurRunning = desktopStatus?.running && desktopStatus.activeModelId === curModel.id;
        const canInstantStart = curModel.downloaded && Boolean(desktopStatus?.engineInstalled);

        if (isCurRunning) {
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

          const stopBtn = document.createElement('button');
          stopBtn.type = 'button';
          stopBtn.className = 'qmx-fim-act';
          stopBtn.textContent = '停止释放显存';
          stopBtn.addEventListener('click', () => void stopDesktopModel());
          actions.appendChild(stopBtn);
        } else {
          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'qmx-fim-act is-primary';
          goBtn.disabled = phase === 'loading';
          goBtn.textContent =
            phase === 'loading'
              ? '正在准备中…'
              : canInstantStart
                ? desktopStatus?.running
                  ? '切换并启动该模型'
                  : '启动本地模型'
                : `一键下载并启动 (~${curModel.sizeMb + (desktopStatus?.engineInstalled ? 0 : 29)} MB)`;
          goBtn.addEventListener('click', () => {
            if (canInstantStart) {
              void startCachedDesktopModel(curModel.id, false);
            } else {
              void downloadAndStartDesktopModel(curModel.id);
            }
          });
          actions.appendChild(goBtn);
        }

        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.className = 'qmx-fim-act';
        autoBtn.textContent = autoOn ? '停顿触发：开' : '停顿触发：关';
        autoBtn.addEventListener('click', () => {
          ctx.setSetting('autoTrigger', !autoOn);
          renderUi();
        });
        actions.appendChild(autoBtn);

        const importBtn = document.createElement('button');
        importBtn.type = 'button';
        importBtn.className = 'qmx-fim-act';
        importBtn.disabled = phase === 'loading';
        importBtn.textContent = '导入 GGUF';
        importBtn.addEventListener('click', async () => {
          try {
            desktopStatus = await desktopAiImportGguf();
            renderUi();
            ctx.toast('已更新本地模型列表');
          } catch (err) {
            ctx.toast(`导入失败：${err instanceof Error ? err.message : String(err)}`);
          }
        });
        actions.appendChild(importBtn);

        const openDirBtn = document.createElement('button');
        openDirBtn.type = 'button';
        openDirBtn.className = 'qmx-fim-act';
        openDirBtn.textContent = '模型目录';
        openDirBtn.addEventListener('click', () => void desktopAiOpenModelsDir());
        actions.appendChild(openDirBtn);

        const kbd = document.createElement('div');
        kbd.className = 'qmx-fim-kbd';
        kbd.textContent = 'Tab 采纳整段 · Alt+→ 逐词采纳 · Esc 取消 · Alt+\\ 手动触发';
        pop.append(actions, kbd);
        return;
      }

      // Non-desktop-local modes (Rules / Ollama / Custom API)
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
      pop.appendChild(meta);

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
        if (lastFixCommand) {
          const cmdWrap = document.createElement('div');
          cmdWrap.style.cssText = 'margin-top:6px;display:flex;align-items:center;gap:6px;';
          const codeEl = document.createElement('code');
          codeEl.style.cssText =
            'flex:1;padding:4px 6px;border-radius:4px;background:rgba(0,0,0,0.08);font-family:var(--qmx-font-mono);font-size:10.5px;overflow-x:auto;white-space:nowrap;';
          codeEl.textContent = lastFixCommand;
          const cpBtn = document.createElement('button');
          cpBtn.type = 'button';
          cpBtn.className = 'qmx-fim-act';
          cpBtn.textContent = '复制命令';
          cpBtn.addEventListener('click', () => {
            void navigator.clipboard?.writeText(lastFixCommand).then(() => ctx.toast('已复制修复命令'));
          });
          cmdWrap.append(codeEl, cpBtn);
          errBox.appendChild(cmdWrap);
        }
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
      if (popoverOpen) {
        renderUi();
        if (desktop) void syncDesktopStatus();
      }
    });

    const onDocClick = (e: MouseEvent) => {
      if (!popoverOpen) return;
      const t = e.target as Node | null;
      if (t && (pop.contains(t) || wrap.contains(t))) return;
      popoverOpen = false;
      pop.hidden = true;
    };
    document.addEventListener('click', onDocClick);

    const onAiProgress = (ev: Event) => {
      const detail = (ev as CustomEvent<DesktopAiProgress>).detail;
      if (!detail) return;
      progressInfo = detail;
      if (phase === 'loading') renderUi();
    };
    const onAiIdleUnload = () => {
      if (desktopStatus) desktopStatus.running = false;
      phase = 'idle';
      lastLatencyMs = null;
      renderUi();
      ctx.toast('本地 FIM 引擎闲置 10 分钟，已自动释放显存');
    };
    if (desktop) {
      window.addEventListener('qmx:ai-progress', onAiProgress);
      window.addEventListener('qmx:ai-idle-unload', onAiIdleUnload);
    }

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
      if (desktop && getEngine() === 'desktop-local' && phase === 'busy') {
        desktopAiCancel();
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

    /* ── Completion Dispatch (Rule-First Cascade -> Desktop Local AI / Ollama / API) ── */
    const requestCompletion = async (view: EditorView, manual: boolean) => {
      activeView = view;
      const sel = view.state.selection.main;
      if (!sel.empty || view.composing) return;

      const pos = sel.head;
      const fullDoc = view.state.doc.toString();
      const { prefix, suffix, kind } = buildFimContext(fullDoc, pos);
      const extraStops = getContextStops(kind);
      const eng = getEngine();

      // 0) Rule-First Cascade: deterministic Markdown syntax answers at 0ms without touching GPU/API!
      const ruleHit = suggestByRules(fullDoc.slice(Math.max(0, pos - 600), pos), suffix);
      if (ruleHit) {
        const reqId = ++reqSeq;
        pendingReqPos = { reqId, pos };
        lastLatencyMs = 0;
        applyGhostIfCurrent(view, reqId, pos, ruleHit);
        return;
      }

      if (eng === 'rules') {
        if (manual) {
          ctx.toast('当前位置暂无内置规则建议（可切换本地模型 / Ollama / 远程 API）');
        }
        return;
      }

      // 2) 桌面内置本地 GGUF 模型（llama-server sidecar，带块对齐 KV Cache 与实时取消）
      if (eng === 'desktop-local') {
        if (!desktopStatus?.running) {
          if (manual) {
            popoverOpen = true;
            pop.hidden = false;
            renderUi();
            ctx.toast('请先在右下角浮层点击「下载并启动」或「启动本地模型」');
          }
          return;
        }
        if (!manual && prefix.trim().length < 4) return;
        const reqId = ++reqSeq;
        pendingReqPos = { reqId, pos };
        phase = 'busy';
        lastError = '';
        renderUi();
        try {
          const res = await desktopAiComplete(prefix, suffix, getMaxTokens(), extraStops);
          if (res.cancelled) {
            if (pendingReqPos?.reqId === reqId) {
              phase = 'ready';
              renderUi();
            }
            return;
          }
          const cleaned = cleanCompletion(res.text, suffix);
          phase = 'ready';
          lastLatencyMs = res.latencyMs;
          renderUi();
          applyGhostIfCurrent(view, reqId, pos, cleaned);
        } catch (err) {
          if (pendingReqPos?.reqId !== reqId) return;
          phase = 'error';
          lastError = `本地模型推理异常：${err instanceof Error ? err.message : String(err)}`;
          renderUi();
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
        const mergedStops = ['<|endoftext|>', '<|file_sep|>', '<|fim_prefix|>', ...extraStops];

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
                stop: mergedStops
              }
            })
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const data = (await resp.json()) as { response?: string };
          rawText = String(data.response ?? '');
        } else {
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
                stop: mergedStops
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
      // Prefix-match anti-flicker: if ghost survived the user's keystroke, keep showing remaining text with zero recompute!
      if (u.state.field(ghostField, false)) return;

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
      // Cancel previous stale inference immediately while typing new chars
      if (phase === 'busy') cancelInflight();
      if (eng === 'desktop-local' && !desktopStatus?.running) return;

      // Check deterministic rules immediately at 60ms even when AI engine is active;
      // for plain flowing prose, apply a gentler non-intrusive debounce gate!
      const pos = u.state.selection.main.head;
      const fullDoc = u.state.doc.toString();
      const quickRule = suggestByRules(fullDoc.slice(Math.max(0, pos - 600), pos), fullDoc.slice(pos, pos + 120));
      let wait: number;
      if (eng === 'rules' || quickRule) {
        wait = 60;
      } else {
        const kind = classifyCursorContext(fullDoc.slice(0, pos), fullDoc.slice(pos, pos + 120));
        const baseWait = Math.max(150, Math.min(2000, getDebounceMs()));
        wait = kind === 'prose' ? Math.max(660, baseWait + 260) : baseWait;
      }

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

    if (desktop) {
      ctx.registerCommand({
        id: 'mod-fim:desktop-open-models',
        title: '打开桌面端本地模型文件夹',
        run: () => void desktopAiOpenModelsDir()
      });
      ctx.registerCommand({
        id: 'mod-fim:desktop-stop',
        title: '停止桌面本地 AI 引擎并释放显存',
        run: () => void stopDesktopModel()
      });
    } else {
      ctx.registerCommand({
        id: 'mod-fim:probe-ollama',
        title: '测试本机 Ollama 连通性',
        run: () => {
          popoverOpen = true;
          pop.hidden = false;
          void probeOllama();
        }
      });
    }

    ctx.on('settings:change', (e) => {
      if (e.moduleId !== 'fim-copilot') return;
      lastError = '';
      lastProbeNote = '';
      if (getEngine() === 'desktop-local') {
        phase = desktopStatus?.running ? 'ready' : 'idle';
      } else {
        phase = 'ready';
      }
      renderUi();
    });

    renderUi();

    // 桌面端：检测本地模型目录；若上次已下载且开启了自动唤醒，静默启动 llama-server
    if (desktop) {
      void syncDesktopStatus().then((st) => {
        if (!st) return;
        const targetId = getDesktopModelId();
        const found = st.models.find((m) => m.id === targetId);
        if (
          getEngine() === 'desktop-local' &&
          !st.running &&
          st.engineInstalled &&
          found?.downloaded &&
          Boolean(ctx.getSetting('autoStartDesktopAi'))
        ) {
          void startCachedDesktopModel(targetId, true);
        }
      });
    }

    return () => {
      document.removeEventListener('click', onDocClick);
      if (desktop) {
        window.removeEventListener('qmx:ai-progress', onAiProgress);
        window.removeEventListener('qmx:ai-idle-unload', onAiIdleUnload);
        void desktopAiStop().catch(() => {});
      }
      pop.remove();
      cancelInflight();
    };
  }
};

export default fimCopilotModule;
