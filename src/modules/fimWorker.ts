/**
 * Qmarkdownx FIM Web Worker
 *
 * Runs @huggingface/transformers (loaded lazily from CDN — 0 bytes in core bundle)
 * inside an isolated Worker thread with WebGPU priority and automatic WASM fallback.
 * Model weights (e.g. QIXIANG-259/Qmarkdownx-FIM-0.5B · onnx/model_q4.onnx) are cached
 * persistently by the browser Cache API after first download.
 */

export type FimDevicePreference = 'webgpu' | 'wasm';

export type WorkerInMsg =
  | {
      type: 'load';
      modelId: string;
      hfMirror: string;
      devicePref: FimDevicePreference;
      cdnUrl?: string;
    }
  | {
      type: 'complete';
      reqId: number;
      prefix: string;
      suffix: string;
      maxNewTokens: number;
    }
  | { type: 'cancel' }
  | { type: 'unload' };

export type WorkerOutMsg =
  | { type: 'status'; phase: 'loading'; progress: number; detail: string }
  | { type: 'ready'; modelId: string; device: 'webgpu' | 'wasm'; loadMs: number }
  | { type: 'result'; reqId: number; text: string; latencyMs: number }
  | { type: 'cancelled'; reqId: number }
  | { type: 'error'; reqId?: number; message: string };

const DEFAULT_TF_CDN =
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.min.js';
const FALLBACK_TF_CDN =
  'https://unpkg.com/@huggingface/transformers@3.8.1/dist/transformers.web.min.js';

const FIM_PREFIX = '<|fim_prefix|>';
const FIM_SUFFIX = '<|fim_suffix|>';
const FIM_MIDDLE = '<|fim_middle|>';
const STOP_MARKERS = ['<|endoftext|>', '<|file_sep|>', '<|repo_name|>', '<|fim_prefix|>', '<|fim_middle|>', '<|im_end|>'];

/* eslint-disable @typescript-eslint/no-explicit-any */
let tfMod: any = null;
let tokenizer: any = null;
let model: any = null;
let stoppingCriteria: any = null;
let loadedKey = '';
let activeDevice: 'webgpu' | 'wasm' = 'wasm';
let currentReqId = 0;
let generating = false;
let pendingReq: { reqId: number; prefix: string; suffix: string; maxNewTokens: number } | null = null;

function post(msg: WorkerOutMsg) {
  (self as unknown as Worker).postMessage(msg);
}

async function loadTransformersRuntime(customCdn?: string): Promise<any> {
  if (tfMod) return tfMod;
  const candidates = [customCdn?.trim(), DEFAULT_TF_CDN, FALLBACK_TF_CDN].filter(Boolean) as string[];
  let lastErr: unknown = null;
  for (const url of candidates) {
    try {
      post({ type: 'status', phase: 'loading', progress: 2, detail: '拉取 Web ONNX 运行时…' });
      tfMod = await import(/* @vite-ignore */ url);
      return tfMod;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`无法加载 Transformers.js 运行时：${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}

async function probeWebGPU(): Promise<boolean> {
  try {
    const nav = self.navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

function normalizeMirror(mirror: string): string {
  const clean = (mirror || 'https://huggingface.co').trim().replace(/\/+$/, '');
  return `${clean}/`;
}

function cleanCompletion(raw: string, suffix: string): string {
  let out = raw;
  for (const m of STOP_MARKERS) {
    const idx = out.indexOf(m);
    if (idx !== -1) out = out.slice(0, idx);
  }
  // 去掉与光标右侧紧邻文本重复的尾部，避免插入后出现双闭合符（如 $$ 或 ））
  const suffixHead = suffix.slice(0, 32);
  if (suffixHead.length > 0 && out.length > 0) {
    const maxOverlap = Math.min(out.length, suffixHead.length);
    for (let k = maxOverlap; k >= 1; k--) {
      const tail = out.slice(out.length - k);
      if (suffixHead.startsWith(tail)) {
        // 对单个空格不做裁剪，只裁剪实际符号或词组重叠
        if (tail.trim().length > 0) {
          out = out.slice(0, out.length - k);
          break;
        }
      }
    }
  }
  return out;
}

async function handleLoad(
  modelId: string,
  hfMirror: string,
  devicePref: FimDevicePreference,
  cdnUrl?: string
) {
  const host = normalizeMirror(hfMirror);
  const key = `${modelId}|${host}|${devicePref}`;
  if (model && tokenizer && loadedKey === key) {
    post({ type: 'ready', modelId, device: activeDevice, loadMs: 0 });
    return;
  }

  const t0 = performance.now();
  try {
    await unloadModel();
    const tf = await loadTransformersRuntime(cdnUrl);

    tf.env.allowLocalModels = false;
    tf.env.useBrowserCache = true;
    tf.env.remoteHost = host;
    if (tf.env.backends?.onnx?.wasm) {
      tf.env.backends.onnx.wasm.proxy = false;
      if (!(self as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated) {
        tf.env.backends.onnx.wasm.numThreads = 1;
      }
    }

    const canWebGpu = devicePref === 'webgpu' ? await probeWebGPU() : false;
    const devicesToTry: Array<'webgpu' | 'wasm'> = canWebGpu ? ['webgpu', 'wasm'] : ['wasm'];

    post({ type: 'status', phase: 'loading', progress: 6, detail: '加载分词器…' });
    tokenizer = await tf.AutoTokenizer.from_pretrained(modelId);

    const fileProgress = new Map<string, { loaded: number; total: number }>();
    const progress_callback = (info: any) => {
      if (!info) return;
      if (info.status === 'progress' && info.file) {
        fileProgress.set(info.file, { loaded: info.loaded || 0, total: info.total || 0 });
        let loaded = 0;
        let total = 0;
        for (const v of fileProgress.values()) {
          loaded += v.loaded;
          total += v.total;
        }
        const pct = total > 0 ? Math.min(96, Math.max(8, Math.round((loaded / total) * 90) + 6)) : 12;
        const mbLoaded = (loaded / (1024 * 1024)).toFixed(0);
        const mbTotal = total > 0 ? (total / (1024 * 1024)).toFixed(0) : '?';
        post({
          type: 'status',
          phase: 'loading',
          progress: pct,
          detail: total > 10 * 1024 * 1024 ? `下载 4-bit 权重 ${mbLoaded}/${mbTotal} MB` : `拉取 ${info.file}`
        });
      } else if (info.status === 'ready') {
        post({ type: 'status', phase: 'loading', progress: 98, detail: '初始化推理图…' });
      }
    };

    let lastLoadErr: unknown = null;
    for (const dev of devicesToTry) {
      try {
        post({
          type: 'status',
          phase: 'loading',
          progress: 10,
          detail: dev === 'webgpu' ? '载入模型（WebGPU）…' : '载入模型（WASM CPU）…'
        });
        model = await tf.AutoModelForCausalLM.from_pretrained(modelId, {
          dtype: 'q4',
          device: dev,
          progress_callback
        });
        activeDevice = dev;
        break;
      } catch (err) {
        lastLoadErr = err;
        model = null;
        if (dev === 'webgpu') {
          post({ type: 'status', phase: 'loading', progress: 12, detail: 'WebGPU 不可用，自动回退 WASM…' });
        }
      }
    }

    if (!model) {
      throw lastLoadErr || new Error('模型加载失败');
    }

    stoppingCriteria = tf.InterruptableStoppingCriteria ? new tf.InterruptableStoppingCriteria() : null;
    loadedKey = key;
    post({ type: 'ready', modelId, device: activeDevice, loadMs: Math.round(performance.now() - t0) });
  } catch (err) {
    await unloadModel();
    post({
      type: 'error',
      message: err instanceof Error ? err.message : String(err)
    });
  }
}

async function unloadModel() {
  if (stoppingCriteria?.interrupt) stoppingCriteria.interrupt();
  pendingReq = null;
  try {
    if (model && typeof model.dispose === 'function') {
      await model.dispose();
    }
  } catch {
    // ignore cleanup error
  }
  model = null;
  tokenizer = null;
  loadedKey = '';
}

async function runGeneration(req: { reqId: number; prefix: string; suffix: string; maxNewTokens: number }) {
  if (!model || !tokenizer) {
    post({ type: 'error', reqId: req.reqId, message: '模型尚未加载' });
    return;
  }
  generating = true;
  const t0 = performance.now();
  try {
    if (stoppingCriteria?.reset) stoppingCriteria.reset();

    const clippedPrefix = req.prefix.length > 1200 ? req.prefix.slice(-1200) : req.prefix;
    const clippedSuffix = req.suffix.length > 450 ? req.suffix.slice(0, 450) : req.suffix;
    const prompt = `${FIM_PREFIX}${clippedPrefix}${FIM_SUFFIX}${clippedSuffix}${FIM_MIDDLE}`;

    const inputs = tokenizer(prompt, { add_special_tokens: false });
    const inputLen = inputs.input_ids.dims[1] ?? inputs.input_ids.size;

    const genOpts: Record<string, unknown> = {
      ...inputs,
      max_new_tokens: Math.max(4, Math.min(96, req.maxNewTokens || 40)),
      do_sample: false,
      eos_token_id: tokenizer.eos_token_id ?? 151643,
      pad_token_id: tokenizer.eos_token_id ?? 151643
    };
    if (stoppingCriteria) {
      genOpts.stopping_criteria = [stoppingCriteria];
    }

    const outputs = await model.generate(genOpts);

    if (req.reqId !== currentReqId) {
      post({ type: 'cancelled', reqId: req.reqId });
      return;
    }

    const totalLen = outputs.dims?.[1] ?? 0;
    let cleaned = '';
    if (totalLen > inputLen) {
      const newIds = outputs.slice(null, [inputLen, null]);
      const decodedList = tokenizer.batch_decode(newIds, { skip_special_tokens: true });
      const rawText = Array.isArray(decodedList) ? String(decodedList[0] ?? '') : String(decodedList ?? '');
      cleaned = cleanCompletion(rawText, clippedSuffix);
    }

    post({
      type: 'result',
      reqId: req.reqId,
      text: cleaned,
      latencyMs: Math.round(performance.now() - t0)
    });
  } catch (err) {
    if (req.reqId !== currentReqId) {
      post({ type: 'cancelled', reqId: req.reqId });
    } else {
      post({
        type: 'error',
        reqId: req.reqId,
        message: err instanceof Error ? err.message : String(err)
      });
    }
  } finally {
    generating = false;
    if (pendingReq) {
      const next = pendingReq;
      pendingReq = null;
      if (next.reqId === currentReqId) {
        void runGeneration(next);
      }
    }
  }
}

self.addEventListener('message', (ev: MessageEvent<WorkerInMsg>) => {
  const msg = ev.data;
  if (!msg) return;
  if (msg.type === 'load') {
    void handleLoad(msg.modelId, msg.hfMirror, msg.devicePref, msg.cdnUrl);
  } else if (msg.type === 'cancel') {
    currentReqId++;
    pendingReq = null;
    if (stoppingCriteria?.interrupt) stoppingCriteria.interrupt();
  } else if (msg.type === 'unload') {
    currentReqId++;
    void unloadModel();
  } else if (msg.type === 'complete') {
    currentReqId = msg.reqId;
    if (generating) {
      pendingReq = {
        reqId: msg.reqId,
        prefix: msg.prefix,
        suffix: msg.suffix,
        maxNewTokens: msg.maxNewTokens
      };
      if (stoppingCriteria?.interrupt) stoppingCriteria.interrupt();
    } else {
      void runGeneration({
        reqId: msg.reqId,
        prefix: msg.prefix,
        suffix: msg.suffix,
        maxNewTokens: msg.maxNewTokens
      });
    }
  }
});
