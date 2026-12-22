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

## 2. 扩展角色主题包规范（Theme Pack v2.5 声明式框架）

从 `themes` 模块 v2.5 起，Qmarkdownx 内置完整的**声明式主题自定义框架**（支持本地文件夹 / `.zip` / 单文件 `.json` 导入），**无需手写 CSS** 即可在 `theme.json` 中一站式配置明暗双态色板、Markdown 语义高亮、**4 套内置条框纹理预设**（`gothic-victorian` / `minimal-frame` / `cyber-hud` / `washi-ink`）、顶部流光细边、**4 套点击粒子特效**（`wine` / `sparkle` / `petal` / `ink`）以及光标伴行像素小人；未选中的内置包 0 KB 网络加载。

> **完整字段 Schema、内置预设对照表、壁纸与像素雪碧图制作手册及零 CSS 起步模板**，请参阅专题文档：[docs/THEME_FRAMEWORK.md](./THEME_FRAMEWORK.md)。

### 2.1 标准目录结构

```text
public/themes/<pack-id>/       # 或本地任意文件夹 / .zip 压缩包
├── theme.json                 # 主题包元信息 + dark/light 双版本 tokens + 遮罩与资产路径
├── theme.css                  # 可选：以 html[data-qmx-theme-pack="<id>"]:not(.qmx-is-portal) 为作用域
├── wallpaper.webp             # 可选：16:9 衬底壁纸（也可拆成 wallpaper-dark.webp / wallpaper-light.webp）
├── sticker.webp               # 可选：透明底角落挂件（仅挂载在侧栏左下角或空文档引导角）
├── cursor.png                 # 可选：32×32 透明底定制指针（编辑区正文内始终保持文本光标）
├── caret-idle.webp            # 可选：光标伴行像素小人静止帧（停笔时站在打字竖杠后）
└── caret-run.webp             # 可选：光标伴行像素小人横向奔跑雪碧图（打字时向前奔跑，配合 caretRunFrames）
```

> **优雅降级规则**：`wallpaper.webp`、`sticker.webp`、`cursor.png` 均为可选。未提供时自动回退为纯 CSS 氛围底色/纯色背景、静默隐藏贴纸 DOM、保留系统默认指针，无报错、无破图、无空 `src=""`。

### 2.2 接入方式（Web 与桌面端通用）

1. **导入本地目录或 `.zip`**：点击编辑器右上角调色盘按钮 → **角色与扩展主题包** → 点「导入文件夹」或「导入 .zip」，资源会离线持久化到浏览器的 IndexedDB（`qmarkdownx-theme-packs-v1`）。
2. **给现有主题包补图**：选中任意主题包（例如内置示范包「芙兰朵露 · 红魔馆」）后，可直接在「素材槽位」里分别上传暗/浅衬底壁纸、角落挂件或 32×32 定制指针。
3. **新增内置角色包（如蕾米莉亚 / 帕秋莉）**：复制 `public/themes/flandre/` 目录，修改 `theme.json`、`theme.css` 与可选素材，再把简要目录项登记到 `public/themes/index.json` 即可。

### 2.3 Theme Pack v2 `theme.json` 示例

```json
{
  "schemaVersion": 2,
  "id": "flandre",
  "name": "芙兰朵露 · 红魔馆",
  "author": "Qmarkdownx Showcase",
  "version": "1.0.0",
  "description": "暗色「绯夜地下室」× 浅色「绯红羊皮纸」双态角色主题",
  "defaultVariant": "dark",
  "previewSwatches": ["#140E10", "#D6384B", "#E8B858", "#52B788", "#38BDF8", "#A855F7"],
  "css": "./theme.css",
  "assets": {
    "wallpaper": "./wallpaper.webp",
    "sticker": "./sticker.webp",
    "stickerPlacement": "both",
    "cursor": "./cursor.png",
    "cursorHotspot": [4, 4]
  },
  "variants": {
    "dark": {
      "label": "绯夜地下室",
      "isDark": true,
      "tokens": {
        "bg": "#140E10",
        "bgSurface": "#1A1215",
        "bgElevated": "#21171B",
        "bgCode": "#24191D",
        "ink": "#F0E8EA",
        "inkMuted": "#A8959B",
        "inkFaint": "#7D676E",
        "accent": "#D6384B",
        "accentSoft": "rgba(214, 56, 75, 0.24)",
        "border": "rgba(240, 232, 234, 0.10)"
      },
      "bg": {
        "wash": 0.84,
        "position": "right center",
        "paperCard": true,
        "paperBg": "rgba(27, 19, 22, 0.84)"
      }
    }
  }
}
```

> 仍完全兼容旧版单文件 JSON（顶层直接含 `id`、`name`、`isDark`、`tokens`、`extraCss`）的导出与导入。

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
