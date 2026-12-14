# Qmarkdownx

> 一款轻量、开源、完全开放自定义的 Typora 风格 Markdown 写作与阅读器。  
> *An open-source, ultra-lightweight, deeply customizable Markdown writer & reader inspired by Typora.*

## 设计理念

- **像纸一样安静的写作与阅读**：默认单栏实时渲染（Live Preview），光标离开语法自动隐身、点回即显；支持一键切换 **纯净阅读模式（Reader）** 与 **纯源码模式（Source）**，绝不破坏原始 `.md` 文件和 YAML Front-Matter。
- **真正轻量、零框架负担**：基于 Vite + 原生 TypeScript + CodeMirror 6 构建，冷启动极快、长文不卡顿；本地硬盘 `.md` 与整个文件夹直读直写（File System Access API），并可安装为独立窗口 PWA。
- **彻底开放的自定义系统**：
  - 4 套内置高质感排版主题（素纸 Paper / 墨夜 Ink Night / 报刊 Newsprint / 冷灰 Slate）
  - **JSON 主题包一键导入 / 导出**，便于开源社区分享主题
  - **实时自定义 CSS 编辑器** + 全部 `--qmx-*` 设计变量开放
  - **自定义模板片段（Snippets）** 与 `Ctrl+K` 命令面板
  - **运行时扩展接口 `window.QMarkdownx`**，支持注册主题、命令、模板与导出钩子
- **桌面端平滑演进（Route C）**：所有本地读写已抽象至 [src/core/fsAdapter.ts](src/core/fsAdapter.ts)，后续套壳 **Tauri 2** 即可产出 10 MB 以内的原生 Windows / macOS / Linux 独立客户端。

## 核心功能

| 类别 | 能力 |
| --- | --- |
| 三种视图 | 单栏实时写作（Live） / 纯净精读（Reader，`Ctrl+E`） / 纯源码（Source，`Ctrl+/`） |
| Markdown 渲染 | 标题、引用、加粗/斜体/删除线、GFM 表格、可点击任务清单、围栏代码高亮、LaTeX/KaTeX 数学公式、YAML Front-Matter 属性卡片、图片内联预览 |
| 本地工作区 | 打开单个 `.md` 或挂载本地整个文件夹（左侧文件树 + 实时大纲）、新建 `.md`、`Ctrl+S` 原地保存、`Ctrl+V` 粘贴截图自动存至同目录 `assets/` |
| 沉浸写作 | 打字机居中模式、专注模式（淡化非当前段落）、自动弱化顶栏、精准中英文混合字数与阅读时长估算 |
| 导出 | 导出带当前主题样式的独立 HTML、打印 / 导出 PDF |

## 常用快捷键

- `Ctrl + S`：保存当前文档到本地硬盘
- `Ctrl + O`：打开本地 Markdown 文件
- `Ctrl + K`：打开命令面板（快速切主题、插模板、导出）
- `Ctrl + E`：切换「纯净阅读 / 实时写作」
- `Ctrl + /`：切换「纯源码 / 实时写作」
- `Ctrl + \`：折叠 / 展开左侧大纲与文件栏
- `Ctrl + 1` ~ `Ctrl + 6` / `Ctrl + 0`：设置 H1–H6 标题或恢复正文
- `Ctrl + B` / `Ctrl + I` / `Ctrl + Shift + X` / `` Ctrl + ` ``：加粗 / 斜体 / 删除线 / 行内代码

## 本地运行与构建

```bash
npm install
npm run dev      # 启动本地开发服务
npm run build    # TypeScript 类型检查 + 生产构建（产物在 dist/）
npm run preview  # 本地预览生产构建
```

## 开放自定义与贡献

详见 [docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md)，包含：
1. 完整 `--qmx-*` CSS 变量表
2. 编写与分享 JSON 主题包格式规范
3. 编写 `window.QMarkdownx` 插件示例
4. Tauri 2 桌面端打包对接说明

## License

[MIT](./LICENSE) © 2026 QIXIANG-258
