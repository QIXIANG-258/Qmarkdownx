# Qmarkdownx 模块开发指南（Module SDK v0.2）

Qmarkdownx 采用**微内核 + 懒加载模块**架构：核心本体仅负责单栏基础实时写作与文件读写，其余所有能力（包括纯净阅读、主题、大纲、公式、代码高亮、图床、导出及社区第三方扩展）都使用**同一套模块协议**挂载到内核上。

---

## 1. 最简模块结构（零构建，单个 `.mjs` 即可运行）

任何符合标准 ES Module 规范的 `.js` / `.mjs` 文件，只要默认导出 `{ manifest, setup(ctx) }` 即可直接通过「模块中心 -> 第三方扩展」热安装：

```js
export default {
  manifest: {
    id: 'my-first-module',          // 全局唯一 ID
    name: '我的第一个模块',           // 模块中心显示名称
    version: '1.0.0',
    author: 'YourName',
    description: '一句话说明功能',
    category: 'community',
    // 可选：声明配置项，模块中心会自动渲染设置表单！
    settingsSchema: [
      { key: 'prefix', label: '日期前缀', type: 'string', default: '记录于 ' },
      { key: 'bold', label: '加粗显示', type: 'boolean', default: false }
    ]
  },

  setup(ctx) {
    const btn = document.createElement('button');
    btn.className = 'qmx-btn';
    btn.textContent = '插入日期';
    btn.addEventListener('click', () => {
      const prefix = String(ctx.getSetting('prefix') || '');
      const bold = Boolean(ctx.getSetting('bold'));
      const text = `${prefix}${new Date().toISOString().slice(0, 10)}`;
      ctx.insertText(bold ? `**${text}**` : text);
    });

    // 注册到顶栏右侧插槽（卸载模块时由内核自动回收 DOM！）
    ctx.registerSlot('topRight', btn, 30);

    // 可选返回自定义清理函数（如清理 setInterval / AudioContext）
    return () => {
      // cleanup logic
    };
  }
};
```

---

## 2. 四种第三方模块安装方式

1. **导入本地 `.js` / `.mjs` 文件**：在「模块中心 -> 第三方扩展」直接选本机文件热加载，并自动持久化，刷新后继续生效。
2. **在线粘贴脚本热安装**：无需本地环境，把别人分享的一段模块代码贴进编辑器点「验证并热安装」立即挂载。
3. **远程 ESM URL 安装**：填入任意支持 CORS 的 ES Module 链接（如 jsDelivr / 自建静态站点）直接加载。
4. **全局运行时 API**：在控制台或外挂脚本中调用 `window.QMarkdownx.registerModule(mod)`。

> **安全与自救机制**：
> - 所有模块的 `setup()` 与 `dispose()` 均运行在异常隔离边界内，单个模块崩溃不会影响写作本体。
> - 访问 `?safe=1` 可一键进入**安全模式**（跳过全部模块，纯裸核启动），随时排查或卸载问题扩展。

---

## 3. `QmxModuleContext` 完整能力一览

| 能力分组 | 方法 | 说明 |
| --- | --- | --- |
| **文档与编辑器** | `getMarkdown()`, `setMarkdown(md, opts)`, `insertText(txt)`, `scrollToLine(n)`, `jumpToHeading(id, line)`, `getCursor()`, `focusEditor()` | 读写当前 Markdown 文档、操作选区与滚动 |
| **UI 插槽** | `registerSlot(slot, el, order)` | 可挂入 `topLeft` / `topCenter` / `topRight` / `statusLeft` / `statusRight` / `overlay`；若无任何模块注册底栏，底栏自动隐藏 |
| **侧栏面板** | `registerSidebarPanel({ id, title, order, render })`, `openSidebar(id)`, `toggleSidebar()` | 向左侧栏注册独立标签页；若无面板注册，侧栏彻底隐身 |
| **主舞台视图** | `registerStageView({ id, title, mount, onMarkdownChange, onJumpToHeading })`, `setActiveView(id)` | 接管主视图区（例如官方 `纯净阅读模式` 就是用此接口实现的） |
| **编辑器扩展** | `registerEditorExtension(cmExtension)`, `registerMarkdownLanguages(loader)` | 直接注入任意 CodeMirror 6 扩展（装饰器、Widget、快捷键、语法高亮） |
| **样式注入** | `injectStyle(css)` | 注入模块专属 `<style>`，卸载时自动移除 |
| **命令与快捷键** | `registerCommand(cmd)`, `registerShortcut('mod+shift+d', fn)`, `registerSnippet(snp)` | 注册进命令面板、全局快捷键与模板库 |
| **阅读/图片/导出管线** | `registerReaderHooks(hooks)`, `registerPasteImageHandler(fn, priority)`, `registerExportHook(fn)` | 扩展阅读器渲染（如公式/高亮）、接管截图粘贴（如自定义图床）、后处理导出 HTML |
| **配置与持久化** | `getSetting(key)`, `setSetting(key, val)`, `storage.get/set/remove` | 模块级隔离存储，配合 `settingsSchema` 自动生成可视化配置面板 |
| **事件总线** | `on(event, fn)`, `emit(event, payload)`, `toast(msg)` | 监听 `doc:change` / `doc:load` / `doc:save` / `cursor:change` / `mode:change` / `workspace:change` / `theme:change` / `settings:change` |

---

## 4. 仓库内置示例

查看 [`examples/modules/`](../examples/modules/) 目录中的开箱即用示范模块：
- [`daily-goal.mjs`](../examples/modules/daily-goal.mjs)：带可配置目标字数的状态栏进度条
- [`quick-stamp.mjs`](../examples/modules/quick-stamp.mjs)：顶栏时间戳插入按钮与命令面板注册
