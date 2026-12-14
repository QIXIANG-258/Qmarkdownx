export const WELCOME_MARKDOWN = `---
title: 欢迎使用 Qmarkdownx
date: ${new Date().toISOString().slice(0, 10)}
author: Qmarkdownx
category: 快速上手
summary: 轻量、开源、像纸一样安静的 Markdown 写作与阅读器。
---

# 欢迎使用 Qmarkdownx

**Qmarkdownx** 是一款受 Typora 启发的轻量开源 Markdown 写作与阅读器：单栏实时渲染、无损保留纯文本源码，同时把**主题变量、自定义 CSS、模板片段与插件接口**完全开放出来。

点击这一行里的 **加粗**、*斜体*、~~删除线~~ 或 \`行内代码\`，你会看到原始语法悄然显现；光标移开后，又立刻恢复成干净的排版。

---

## 三种无干扰视图

| 模式 | 快捷键 | 适合场景 |
| --- | --- | --- |
| 实时写作（Live） | 默认 | Typora / Obsidian 风格单栏所见即所得 |
| 纯净阅读（Reader） | \`Ctrl + E\` | 长文精读、复核排版、勾选任务与复制代码 |
| 纯源码（Source） | \`Ctrl + /\` | 精细调整 Markdown 符号与 YAML 头部 |

## 常用元素实时演示

### 1. 任务清单（可直接点击勾选）

- [x] 单栏实时渲染标题、引用、分割线与行内样式
- [x] 通过 File System Access API 直接读写本地 \`.md\` 与整个文件夹
- [ ] 点击右上角 **外观与自定义**，试试切换主题或直接写自定义 CSS
- [ ] 按下 \`Ctrl + K\` 打开命令面板，插入 **GIS 指南攻略头部** 模板

### 2. 引用与数学公式

> 好的写作工具应当像一张平整的纸：平时几乎感觉不到它的存在，需要定制时每一寸都为你敞开。

行内公式示例：欧拉恒等式 $e^{i\\pi} + 1 = 0$，以及块级公式：

$$
\\mathrm{Score}(d) = \\sum_{i=1}^{n} w_i \\cdot \\log\\left(1 + f_{i,d}\\right)
$$

### 3. 代码块高亮

\`\`\`ts
// 任何人都可以在控制台或扩展脚本里直接调用开放 API
window.QMarkdownx?.registerCommand({
  id: 'insert-timestamp',
  title: '插入当前时间戳',
  run: () => window.QMarkdownx?.insertText(new Date().toLocaleString())
});
\`\`\`

## 开始写你的文章

- 点顶部 **打开文件夹** 可直接挂载你的 \`content/\` 目录，左侧自动生成文件树与大纲。
- 直接按 \`Ctrl + V\` 粘贴截图：若已打开文件夹，图片会自动存进同目录 \`assets/\` 文件夹。
- 写完按 \`Ctrl + S\` 原地保存，或按 \`Ctrl + K\` 导出独立 HTML / 打印 PDF。
`;
