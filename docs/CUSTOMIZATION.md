# Qmarkdownx 开放自定义与扩展指南

Qmarkdownx 的一切视觉样式、排版参数、模板片段和命令入口均面向用户与开源社区开放。

---

## 1. CSS 设计变量（Custom CSS）

点击右上角 **外观与自定义 -> 自定义 CSS**，直接覆写以下变量即可实时生效：

```css
:root {
  /* 画布与纸面色 */
  --qmx-bg: #faf8f4;
  --qmx-bg-surface: #f3efe6;
  --qmx-bg-elevated: #ffffff;
  --qmx-bg-code: #f1ede4;

  /* 墨色与强调色 */
  --qmx-ink: #1f2421;
  --qmx-ink-muted: #545e58;
  --qmx-ink-faint: #8c9690;
  --qmx-accent: #1d5642;
  --qmx-accent-soft: rgba(29, 86, 66, 0.10);

  /* 边框、引用与选区 */
  --qmx-border: rgba(31, 36, 33, 0.11);
  --qmx-border-strong: rgba(31, 36, 33, 0.22);
  --qmx-selection: rgba(29, 86, 66, 0.18);
  --qmx-quote-bar: #1d5642;
  --qmx-quote-bg: rgba(29, 86, 66, 0.045);

  /* 字体与版心 */
  --qmx-font-body: "PingFang SC", system-ui, sans-serif;
  --qmx-font-heading: var(--qmx-font-body);
  --qmx-font-mono: "JetBrains Mono", Consolas, monospace;
  --qmx-font-size: 16px;
  --qmx-line-height: 1.78;
  --qmx-max-width: 760px;
}
```

---

## 2. JSON 主题包格式

在 **排版主题** 面板中，可以一键导出当前主题为 `.json` 文件，修改后再导入或分享给他人：

```json
{
  "id": "forest-camp",
  "name": "林间夜营",
  "description": "深松绿暗色主题示例",
  "isDark": true,
  "tokens": {
    "bg": "#111815",
    "bgSurface": "#18211d",
    "bgElevated": "#1f2a25",
    "bgCode": "#16201c",
    "ink": "#ece6d8",
    "inkMuted": "#b0b8b1",
    "inkFaint": "#6d7870",
    "accent": "#6ec29e",
    "accentSoft": "rgba(110, 194, 158, 0.15)",
    "border": "rgba(236, 230, 216, 0.12)",
    "borderStrong": "rgba(236, 230, 216, 0.25)",
    "selection": "rgba(110, 194, 158, 0.26)",
    "quoteBar": "#6ec29e",
    "quoteBg": "rgba(110, 194, 158, 0.07)",
    "syntaxMuted": "#5a6960"
  },
  "extraCss": ".cm-qmx-h1 { letter-spacing: 0.02em; }"
}
```

---

## 3. 运行时插件 API（`window.QMarkdownx`）

```ts
window.QMarkdownx?.use({
  id: 'word-goal-helper',
  name: '写作辅助插件示例',
  setup(api) {
    // 1. 注册命令面板快捷命令
    api.registerCommand({
      id: 'insert-divider-date',
      title: '插入带日期的章节分割线',
      run: () => api.insertText(`\n---\n\n> 记录于 ${new Date().toLocaleDateString()}\n\n`)
    });

    // 2. 注册自定义模板片段
    api.registerSnippet({
      id: 'reading-log',
      name: '读书摘录模板',
      description: '书名 + 摘录 + 批注',
      content: '## 《书名》\n\n> 摘录内容\n\n**我的批注**：\n'
    });

    // 3. 注册 HTML 导出后处理钩子
    api.registerExportHook((ctx) => ({
      ...ctx,
      html: ctx.html + '\n<footer style="margin-top:48px;opacity:.5;font-size:12px;">由 Qmarkdownx 导出</footer>'
    }));
  }
});
```

---

## 4. Tauri 2 桌面端演进说明（Route C）

本项目已将全部文件读写逻辑收敛在 `src/core/fsAdapter.ts`：
- 当前 Web / PWA 版本调用浏览器 File System Access API；
- 安装 Rust 工具链后，只需在仓库根目录初始化 `src-tauri/`（指向 `dist/`）并在 `fsAdapter.ts` 中检测 `window.__TAURI_INTERNALS__` 分发到 `@tauri-apps/plugin-fs` / `@tauri-apps/plugin-dialog`，即可产出原生 Windows `.exe`（支持双击关联 `.md` 文件）。
