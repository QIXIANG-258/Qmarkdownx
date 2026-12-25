# Qmarkdownx

> **极简微内核 × 一切皆可插拔模块** —— 一款你可以用得极致轻简，也可以自由武装到花里胡哨的开源 Markdown 写作机器。  
> *A microkernel, truly modular, open-source Markdown writing machine.*
>
> - **线上官网与 Web 编辑器**：<https://qmarkdownx.qxtime.dev/>
> - **Windows 桌面端发布（Tauri 2）**：[Release v0.4.0](https://github.com/QIXIANG-258/Qmarkdownx/releases/tag/v0.4.0)（含 NSIS 安装包、便携 ZIP、Ed25519 签名更新清单 `latest.json` 与 `SHA256SUMS.txt`）
> - **更新日志**：[CHANGELOG.md](CHANGELOG.md)
> - **自训本地 FIM 补全模型**：[Qmarkdownx-FIM-0.5B](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B) · [Qmarkdownx-FIM-1.5B](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B)

## 核心设计理念：本体是地基，万物皆模块

- **极致轻量的裸核本体**：只保留最纯粹的单栏实时渲染写作 + 直接新建/打开/保存本地 `.md`（`Alt+N` / 桌面端 `Ctrl+N`、`Ctrl+O`、`Ctrl+S`）+ `Alt+T` 左侧 10 秒 Markdown 语法速查 + 源码切换（`Ctrl+/`）+ 模块宿主。没有任何模块注册到侧栏或状态栏时，这些区域**直接隐身不渲染**；未启用的重型能力（如 KaTeX 公式、多语言代码高亮、阅读模式渲染器）**不会被浏览器下载也不会占用内存**。
- **首次打开由你决定**：首次启动会弹出透明的初始方案选择页，把 **极简裸核（0 模块）/ 轻量写作（4 模块）/ 全功能工坊（14 模块）** 的**优势与取舍**摊开讲清楚，也支持逐个自由勾选。
- **14 个官方懒加载模块（随开随关、彻底热卸载）**：
  - **阅读与导航**：`标题大纲`、`纯净阅读模式 (Ctrl+E)`
  - **写作增强**：`字数与阅读时长`、`打字机与专注模式`、`命令面板 (Ctrl+K) 与模板片段`、`FIM 语法补全（零下载轻客户端：内置 0 延迟 Markdown 语法规则 + 直连本机 Ollama 自训 GGUF + 自定义远程 API）`
  - **扩展语法**：`YAML 头部属性卡`、`GFM 表格实时预览`、`LaTeX 数学公式 (KaTeX)`、`多语言代码高亮`
  - **外观定制**：`主题与排版定制（4 纯色底盘 + Theme Pack v2.5 声明式主题框架 + 内置「芙兰朵露 · 红魔馆」双态示范包 + 0–100% 写字纸透明度 + 4 套零外链 SVG 条框纹理 + 点击粒子 + 像素伴行小人 + 离线 .zip 导入）`、`自定义字体工坊（离线导入 .ttf/.otf/.woff2 至 IndexedDB + 标题/正文/代码三轨独立配字 + 本机字体扫描 + 在线字体 CSS + 命中检测）`
  - **文件与导出**：`本地文件夹工作区`、`图片托管与导出（自动 WebP 压缩存本地/自定义 R2·PicGo 图床 Webhook + 防裂图检查 + HTML/PDF 导出）`
- **面面俱到的第三方扩展生态**：
  - 支持 **本地 `.js/.mjs` 文件导入**、**在线粘贴代码热安装**、**远程 ESM URL 加载** 与 **`window.QMarkdownx.registerModule()`** 四种扩展方式；
  - 支持通过 `settingsSchema` **自动生成可视化模块设置面板**；
  - 独立错误隔离边界 + `?safe=1` 安全模式自救；
  - 内置 2 个一键试用的社区示范模块（`写作番茄钟`、`轻柔机械键音`）与 [`examples/modules/`](examples/modules/) 脚手架。

## 本地运行与构建

```bash
npm install
npm run dev      # 本地开发体验
npm run build    # TypeScript 严格校验 + 生产按模块分包构建（产物在 dist/）
npm run preview  # 本地预览生产构建
```

## 文档索引

- **10 分钟写一个主题包（Theme Pack v2.5 规范）**：[docs/THEME_FRAMEWORK.md](docs/THEME_FRAMEWORK.md)
- **模块开发完整手册（ES Module SDK）**：[docs/MODULE_SDK.md](docs/MODULE_SDK.md)
- **CSS 变量与轻量定制**：[docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md)
- **在线使用指南**：<https://qmarkdownx.qxtime.dev/guide>
- **自训 FIM 补全模型（语料流水线 & Colab 笔记本）**：[training/README.md](training/README.md) · [Hugging Face 模型仓库](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B)
- **第三方示范模块**：[examples/modules/](examples/modules/) · **官方主题包范例**：[public/themes/flandre-scarlet/](public/themes/flandre-scarlet/)

## 桌面端与本地 FIM 引擎（Tauri 2 · 已发布 `v0.4.0`）

所有本地文件读写均已收口在 [src/kernel/fsCore.ts](src/kernel/fsCore.ts)，Web 与桌面端模块生态 100% 通用。
Windows 原生桌面端（Tauri 2）支持 **零打扰手动检查更新与 Ed25519 加密签名原地覆盖升级**（绝不后台弹窗催更，仅在你主动打开「模块 → 开发与安全」或命令面板检查时联网，升级前自动保护未保存文档并释放本地 AI 显存，保留全部文档、离线字体库、模块偏好与已下载 GGUF 模型），启用无白边微内核 Q 图标，内置核心直接新建 `.md`、`Alt+T` 语法速查、14 个可插拔模块（含「自定义字体工坊」）以及 0ms 规则抢答 + 本地 GGUF FIM 引擎（支持 `0.5B` 与 `1.5B` 两档模型、块对齐 KV Cache 滑窗、请求取消与闲置 10 分钟自动释放显存）。官网 `/` 与 `/guide` 采用扁平黑白纸墨 × 交互式 Bento 舞台设计，桌面端启动自动跳过官网直进编辑器。

## License

[MIT](./LICENSE) © 2026 QIXIANG-258
