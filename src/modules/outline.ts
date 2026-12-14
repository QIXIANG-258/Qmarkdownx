import { extractOutline } from '../kernel/mdLite';
import type { QmxModule } from '../kernel/types';

const outlineModule: QmxModule = {
  manifest: {
    id: 'outline',
    name: '标题大纲',
    version: '1.0.0',
    author: 'Qmarkdownx Core',
    description: '在左侧栏实时生成 H1–H4 目录大纲，支持点击平滑跳转到对应章节。',
    category: 'reading',
    weightHint: '零依赖 ~2 KB'
  },
  setup(ctx) {
    let listContainer: HTMLElement | null = null;

    const renderList = () => {
      if (!listContainer) return;
      const items = extractOutline(ctx.getMarkdown());
      if (!items.length) {
        listContainer.innerHTML =
          '<div class="qmx-empty-hint">暂无标题。<br>输入 <code># 标题</code> 自动生成目录。</div>';
        return;
      }
      const ul = document.createElement('ul');
      ul.className = 'qmx-outline-list';
      for (const item of items) {
        const li = document.createElement('li');
        li.className = 'qmx-outline-item';
        li.setAttribute('data-lv', String(item.level));
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = item.text;
        btn.title = item.text;
        btn.addEventListener('click', () => ctx.jumpToHeading(item.id, item.line));
        li.appendChild(btn);
        ul.appendChild(li);
      }
      listContainer.innerHTML = '';
      listContainer.appendChild(ul);
    };

    ctx.registerSidebarPanel({
      id: 'outline',
      title: '大纲',
      order: 10,
      render(container) {
        listContainer = container;
        renderList();
        return () => {
          listContainer = null;
        };
      }
    });

    ctx.on('doc:change', renderList);
    ctx.on('doc:load', renderList);
    ctx.registerCommand({
      id: 'mod-outline:open',
      title: '查看文档标题大纲',
      run: () => ctx.openSidebar('outline')
    });
  }
};

export default outlineModule;
