# Qmarkdownx

> **极简微内核 × 一切皆可插拔模块** —— 一款你可以用得极致轻简，也可以自由武装到花里胡哨的开源 Markdown 写作机器。  
> *A microkernel, truly modular, open-source Markdown writing machine.*

## 核心设计理念：本体是地基，万物皆模块

- **极致轻量的裸核本体**：只保留最纯粹的单栏实时渲染写作 + 打开/保存本地 `.md` + 源码切换（`Ctrl+/`）+ 模块宿主。没有任何模块注册到侧栏或状态栏时，这些区域**直接隐身不渲染**；未启用的重型能力（如 KaTeX 公式、多语言代码高亮、阅读模式渲染器）**不会被浏览器下载也不会占用内存**。
- **首次打开由你决定**：首次启动会弹出透明的初始方案选择页，把 **极简裸核（0 模块）/ 轻量写作（4 模块）/ 全功能工坊（12 模块）** 的**优势与取舍**摊开讲清楚，也支持逐个自由勾选。
- **13 个官方懒加载模块（随开随关、彻底热卸载）**：
  - **阅读与导航**：`标题大纲`、`纯净阅读模式 (Ctrl+E)`
  - **写作增强**：`字数与阅读时长`、`打字机与专注模式`、`命令面板 (Ctrl+K) 与模板片段`、`FIM 语法补全（AI，按需在浏览器 WebGPU / WASM 运行自训 4-bit 模型 Qmarkdownx-FIM-0.5B 或连接本机 Ollama）`
  - **扩展语法**：`YAML 头部属性卡`、`GFM 表格实时预览`、`LaTeX 数学公式 (KaTeX)`、`多语言代码高亮`
  - **外观定制**：`主题与排版定制（4 主题 + JSON 主题包 + 实时自定义 CSS）`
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

- 模块开发完整手册：[docs/MODULE_SDK.md](docs/MODULE_SDK.md)
- CSS 变量与主题定制：[docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md)
- 自训 FIM 补全模型（语料流水线 & Colab 笔记本）：[training/README.md](training/README.md) · [Hugging Face 模型仓库](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B)
- 第三方示范模块：[examples/modules/](examples/modules/)

## 桌面端演进路线（Route C）

所有本地文件读写均已收口在 [src/kernel/fsCore.ts](src/kernel/fsCore.ts)。当前优先打磨纯 Web / PWA 体验；后续套壳 **Tauri 2** 即可产出 10 MB 以内的轻量原生桌面端，模块生态 100% 通用。

## License

[MIT](./LICENSE) © 2026 QIXIANG-258
