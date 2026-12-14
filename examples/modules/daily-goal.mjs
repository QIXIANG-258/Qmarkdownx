/**
 * Qmarkdownx 第三方模块示例：每日写作字数目标进度条
 * 可直接在「模块中心 -> 第三方扩展 -> 导入本地 .js/.mjs」中热加载试用。
 */
export default {
  manifest: {
    id: 'community-daily-goal',
    name: '写作字数目标',
    version: '1.0.0',
    author: 'Qmarkdownx Community',
    description: '在状态栏实时显示当前文档相对目标字数的完成度，达成目标自动提醒。',
    category: 'community',
    settingsSchema: [
      {
        key: 'targetWords',
        label: '目标字数',
        type: 'number',
        default: 1000,
        min: 100,
        max: 20000,
        step: 100
      }
    ]
  },
  setup(ctx) {
    let celebrated = false;
    const badge = document.createElement('span');
    badge.className = 'qmx-status-toggle';

    const update = () => {
      const target = Math.max(100, Number(ctx.getSetting('targetWords') || 1000));
      const md = ctx.getMarkdown();
      const cjk = (md.match(/[\u4e00-\u9fff]/g) || []).length;
      const en = (md.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
      const total = cjk + en;
      const pct = Math.min(100, Math.round((total / target) * 100));
      badge.textContent = `目标 ${total}/${target} (${pct}%)`;
      badge.classList.toggle('is-on', total >= target);
      if (total >= target && !celebrated) {
        celebrated = true;
        ctx.toast(`恭喜！已达成 ${target} 字写作目标`);
      }
    };

    update();
    ctx.registerSlot('statusLeft', badge, 50);
    ctx.on('doc:change', update);
    ctx.on('doc:load', () => {
      celebrated = false;
      update();
    });
    ctx.on('settings:change', (e) => {
      if (e.moduleId === 'community-daily-goal') update();
    });
  }
};
