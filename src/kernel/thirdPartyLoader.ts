import type { QmxModule, StoredThirdPartyModule } from './types';

const LS_TP_KEY = 'qmarkdownx:third-party-modules:v1';

/**
 * 第三方模块加载与持久化引擎：
 * 支持 4 种安装形态：
 *   1. 本地 .js / .mjs ES Module 文件导入
 *   2. 在线粘贴模块代码热安装
 *   3. 远程 ESM URL 加载（GitHub Raw / jsDelivr / 自建静态站）
 *   4. 运行时 window.QMarkdownx.registerModule(mod)
 */

export function loadStoredThirdParty(): StoredThirdPartyModule[] {
  try {
    const raw = localStorage.getItem(LS_TP_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveStoredThirdParty(list: StoredThirdPartyModule[]): void {
  try {
    localStorage.setItem(LS_TP_KEY, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function validateModuleExport(mod: unknown): QmxModule {
  const candidate = (mod as { default?: unknown })?.default ?? mod;
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('模块必须默认导出一个包含 manifest 和 setup(ctx) 的对象');
  }
  const obj = candidate as Partial<QmxModule>;
  if (!obj.manifest || typeof obj.manifest.id !== 'string' || typeof obj.manifest.name !== 'string') {
    throw new Error('缺少合法的 manifest.id 或 manifest.name');
  }
  if (typeof obj.setup !== 'function') {
    throw new Error('缺少 setup(ctx) 生命周期函数');
  }
  const rawManifest = obj.manifest as Partial<QmxModule['manifest']> & { id: string; name: string };
  return {
    manifest: {
      ...rawManifest,
      version: rawManifest.version || '0.1.0',
      description: rawManifest.description || '社区第三方扩展模块',
      category: rawManifest.category || 'community',
      author: rawManifest.author || 'Community'
    },
    setup: obj.setup
  };
}

export async function evaluateModuleCode(code: string): Promise<QmxModule> {
  const blob = new Blob([code], { type: 'text/javascript' });
  const blobUrl = URL.createObjectURL(blob);
  try {
    const ns = await import(/* @vite-ignore */ blobUrl);
    const mod = validateModuleExport(ns);
    mod.manifest.source = 'third-party-code';
    return mod;
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

export async function fetchModuleFromUrl(url: string): Promise<QmxModule> {
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('远程模块地址必须以 https:// 或 http:// 开头');
  }
  const ns = await import(/* @vite-ignore */ trimmed);
  const mod = validateModuleExport(ns);
  mod.manifest.source = 'third-party-url';
  mod.manifest.sourceUrl = trimmed;
  return mod;
}

/** 内置 2 个可直接一键安装的社区示范模块（零外部依赖，方便用户体验与仿写） */
export const COMMUNITY_DEMO_MODULES: Array<{ title: string; subtitle: string; code: string }> = [
  {
    title: '番茄钟写作计时器',
    subtitle: '在底部状态栏挂载 25 分钟沉浸写作倒计时（支持自动生成配置项）',
    code: `export default {
  manifest: {
    id: 'community-pomodoro',
    name: '写作番茄钟',
    version: '1.0.0',
    author: 'Qmarkdownx Community',
    description: '在状态栏添加轻巧的番茄钟计时器，一键开始专注冲刺。',
    category: 'community',
    settingsSchema: [
      { key: 'minutes', label: '单轮时长（分钟）', type: 'number', default: 25, min: 5, max: 90, step: 5 }
    ]
  },
  setup(ctx) {
    let running = false;
    let remaining = Number(ctx.getSetting('minutes') || 25) * 60;
    let timer = null;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qmx-status-toggle';
    const render = () => {
      const m = String(Math.floor(remaining / 60)).padStart(2, '0');
      const s = String(remaining % 60).padStart(2, '0');
      btn.textContent = running ? \`专注中 \${m}:\${s}\` : \`番茄钟 \${m}:\${s}\`;
      btn.classList.toggle('is-on', running);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = null;
      running = false;
      render();
    };
    btn.addEventListener('click', () => {
      if (running) {
        stop();
        ctx.toast('番茄钟已暂停');
      } else {
        if (remaining <= 0) remaining = Number(ctx.getSetting('minutes') || 25) * 60;
        running = true;
        render();
        timer = setInterval(() => {
          remaining--;
          if (remaining <= 0) {
            stop();
            remaining = Number(ctx.getSetting('minutes') || 25) * 60;
            ctx.toast('本轮番茄写作完成，起来活动一下吧');
          }
          render();
        }, 1000);
      }
    });
    btn.addEventListener('dblclick', () => {
      stop();
      remaining = Number(ctx.getSetting('minutes') || 25) * 60;
      render();
      ctx.toast('番茄钟已重置');
    });
    render();
    ctx.registerSlot('statusRight', btn, 10);
    return () => { if (timer) clearInterval(timer); };
  }
};`
  },
  {
    title: '轻柔打字机音效',
    subtitle: '纯 Web Audio 合成清脆机械轴键音，零音频下载，音量可调',
    code: `export default {
  manifest: {
    id: 'community-key-sound',
    name: '轻柔机械键音',
    version: '1.0.0',
    author: 'Qmarkdownx Community',
    description: '纯 Web Audio 实时合成轻柔键击反馈，无需额外音频文件。',
    category: 'community',
    settingsSchema: [
      { key: 'volume', label: '音量 (0.02 - 0.30)', type: 'number', default: 0.08, min: 0.02, max: 0.3, step: 0.02 }
    ]
  },
  setup(ctx) {
    let audioCtx = null;
    const playClick = () => {
      try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520 + Math.random() * 140, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.028);
        const vol = Number(ctx.getSetting('volume') || 0.08);
        gain.gain.setValueAtTime(vol, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.032);
      } catch {}
    };
    ctx.on('doc:change', playClick);
    ctx.toast('机械键音模块已挂载，敲字即可聆听');
  }
};`
  }
];
