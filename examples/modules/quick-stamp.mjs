/**
 * Qmarkdownx 第三方模块示例：自定义顶部快捷工具（插入当前时间与分割线）
 */
export default {
  manifest: {
    id: 'community-quick-stamp',
    name: '时间戳快捷印章',
    version: '1.0.0',
    author: 'Qmarkdownx Community',
    description: '向顶栏与命令面板添加「插入日期时间」快捷按钮，适合写日记与实验记录。',
    category: 'community'
  },
  setup(ctx) {
    const insertStamp = () => {
      const now = new Date();
      const pad = (n) => String(n).padStart(2, '0');
      const text = `> 记录于 ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}\n\n`;
      ctx.insertText(text);
    };

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'qmx-btn';
    btn.textContent = '时间戳';
    btn.addEventListener('click', insertStamp);

    ctx.registerSlot('topRight', btn, 25);
    ctx.registerCommand({
      id: 'community-quick-stamp:insert',
      title: '插入当前日期时间戳',
      run: insertStamp
    });
  }
};
