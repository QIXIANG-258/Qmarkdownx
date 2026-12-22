# Qmarkdownx 主题自定义框架规范（Theme Pack v2.5）

> 本规范沉淀自 Qmarkdownx 首个示范主题包「芙兰朵露 · 红魔馆」的完整工程与美术实践，面向主题创作者、社区贡献者与 AI 协作开发 Agent。
> 目标：**用一份声明式 `theme.json` + 可选素材图，零手写 CSS、零核心入侵地构建一套高完成度的双态 Markdown 主题包**，并支持离线文件夹 / `.zip` 导入分享。

---

## 1. 架构总览（5 层能力栈 + 3 级样式层叠）

Qmarkdownx 的主题框架运行在独立模块 `themes`（[themes.ts](../src/modules/themes.ts)）内，由加载存储引擎 [themePackEngine.ts](../src/modules/themePackEngine.ts) 与声明式样式编译器 [themePackCompiler.ts](../src/modules/themePackCompiler.ts) 协同驱动。

### 1.1 五层能力栈

| 层级 | 配置入口 | 职责与核心特性 |
| :--- | :--- | :--- |
| **L1 · 基础画布与双态色板** | `variants.dark / light.tokens` | 控制画布底色、侧栏/顶栏面色、字色、强调色、代码语法色，一键切换暗/浅双态 |
| **L2 · Markdown 语义高亮** | `variants.*.markdown` | 声明式定义标题、行内代码、链接、引用块、已完成任务框与幽灵补全字色，自动同步覆盖 **CM6 实时写作** 与 **Reader 阅读模式** |
| **L3 · 衬底壁纸与毛玻璃纸面** | `variants.*.bg` | 支持分明暗壁纸、纯 CSS 氛围兜底、遮罩浓度 `0%–100%`、写字纸面不透明度 `0%–100%`（`0%` 自动全透无框）、`noCrop` 防裁边与模糊度 |
| **L4 · 条框纹理与细饰引擎** | `ornaments` + `effects.topBar` | 零外部请求内置 **4 套矢量条框预设**（侧栏无缝暗纹、大纲分割线、卡片四角镜像角花 + 纸面噪点、顶底微棱镜线、模式胶囊翼饰、底栏宝石分隔符、`<hr>`/`<blockquote>` 呼应）+ 顶部流光细边，支持一键开关与 `.qmx-ornaments-off` |
| **L5 · 角色挂件与交互动效** | `assets` | 角落透明贴纸（侧栏左下 / 空文档）、32×32 定制指针（正文保 I-beam）、**光标伴行像素小人**（停笔站立 / 打字奔跑 / 退格转向）、**4 套点击粒子特效** |

### 1.2 三级样式层叠与零侵入铁律

主题包激活时，引擎按固定优先级注入 `<style data-qmx-theme-css="1">`：

1. **框架声明式编译层 (`compiledCss`)**：由 `theme.json` 的 `markdown` / `effects` / `ornaments` / `bg.noCrop` 自动编译；
2. **作者扩展 CSS 层 (`theme.css`，可选)**：主题包根目录自带的高级逃生舱，可精准覆写任意框架规则；
3. **用户实时自定义 CSS (`customCss`)**：用户在侧边抽屉手写的覆盖样式，优先级最高。

**五条零侵入铁律**：
- **作用域严格隔离**：所有生成样式强制限定于 `html[data-qmx-theme-pack="<id>"]:not(.qmx-is-portal)`，绝不污染 Web 产品门户页。
- **未选中 0 KB**：内置主题包仅在用户点击启用时懒加载，切回纯色主题或卸载 `themes` 模块后 100% 撤销样式、DOM、属性与 `ObjectURL`。
- **绝对不遮挡文本与交互**：所有暗纹、角花与纸面噪点均通过 `isolation: isolate` + `z-index: -1` + `pointer-events: none` 置于背景与文字之间，不降字锐度、不拦截点击/选字/滚动。
- **素材缺失静默降级**：除 `theme.json` 外所有文件均为可选，缺失时自动回退（无 404、无控制台报错、无破图）。
- **社区包安全消毒**：`themePackCompiler.ts` 对注入 SVG Data URI 的色值强制执行 `#RRGGBB` 白名单校验，杜绝第三方 `.zip` 包通过色彩字段注入恶意 SVG/CSS。

---

## 2. 标准目录与 `.zip` 结构

```text
my-theme-pack/                 # 放进 public/themes/<id>/ 或打包成 .zip 离线导入
├── theme.json                 # 【必填】主题清单（Schema v2 / v2.5）
├── theme.css                  # 【可选】高级自定义 CSS 逃生舱（绝大多数主题可省略或留空）
├── wallpaper-dark.webp        # 【可选】暗色版 16:9 衬底壁纸（也可仅放单张 wallpaper.webp）
├── wallpaper-light.webp       # 【可选】浅色版 16:9 衬底壁纸
├── sticker.webp               # 【可选】透明底角落挂件（侧栏左下 / 空文档右下）
├── cursor.png                 # 【可选】32×32 透明底定制指针
├── caret-idle.webp            # 【可选】光标伴行像素小人静止帧（1:1 透明底）
└── caret-run.webp             # 【可选】光标伴行像素小人横向奔跑雪碧图（N × 单帧宽度）
```

> **导入限制**：单包解压后上限 `35 MB`、有效文件上限 `64` 个；内置零依赖纯前端 ZIP 解压（支持无压缩 STORE 与标准 DEFLATE），导入后离线持久化至浏览器 IndexedDB（`qmarkdownx-theme-packs-v1`）。

---

## 3. `theme.json`（v2.5）完整字段参考

### 3.1 顶层字段

```jsonc
{
  "schemaVersion": 2,
  "id": "my-pack",                       // 唯一标识，仅允许 [a-z0-9_-]
  "name": "我的主题包名称",                // 面板展示名
  "author": "Author Name",               // 可选
  "version": "1.0.0",                    // 可选
  "description": "一句话说明主题气质",     // 卡片简介
  "tags": ["双态", "古风"],               // 最多展示 3 个标签
  "defaultVariant": "dark",              // "dark" | "light"
  "previewSwatches": ["#140E10", "#D6384B", "#E8B858"], // 最多 7 个预览色点
  "css": "./theme.css",                  // 可选；若完全靠声明式驱动可省略或置 null

  // 可选：顶部流光细边（支持被 variants.*.effects 覆写）
  "effects": {
    "topBar": {
      "enabled": true,
      "height": 2,                       // 1 ~ 4 px
      "opacity": 0.86,                   // 0.1 ~ 1（缺省：暗色 0.86 / 浅色 0.78）
      "sweepOnSave": true,               // 保存文档或切换专注模式时扫过流光
      "colors": ["#E84A5F", "#E8B858", "#38BDF8"] // 2 ~ 10 个色标，自动首尾无缝闭环
    }
  },

  // 可选：抽屉面板内开关的自定义中文标签（省略则使用框架中性默认文案）
  "uiLabels": {
    "effectsToggle": "顶部流光细边与保存动效",
    "ornamentsToggle": "条框暗纹与角落细饰",
    "clickSplashToggle": "鼠标点击粒子特效",
    "stickerToggle": "显示角落透明挂件（侧栏左下 / 空文档）",
    "caretToggle": "光标伴行像素小人（停笔站立 · 打字往前跑）",
    "cursorToggle": "启用定制鼠标指针（编辑正文保留文本光标）"
  },

  // 可选：包级默认资产（每个字段均可在 variants.dark/light.assets 中按明暗单独覆写）
  "assets": {
    "sticker": "./sticker.webp",
    "stickerAlt": "角落挂件说明",
    "stickerPlacement": "both",          // "sidebar" | "empty" | "both"
    "cursor": "./cursor.png",
    "cursorHotspot": [4, 4],             // 指针热点坐标 [x, y]
    "caretIdle": "./caret-idle.webp",
    "caretRun": "./caret-run.webp",
    "caretRunFrames": 8,                 // 雪碧图帧数（1 ~ 12）
    "caretSize": 32,                     // 显示尺寸 px（20 ~ 48）
    "clickSplash": {
      "enabled": true,
      "style": "wine",                   // "wine" | "sparkle" | "petal" | "ink"
      "colors": ["#D6384B", "#9E1428", "#E8B858"]
    }
  },

  // 至少包含 dark 或 light 之一；同时提供即自动出现双态切换胶囊
  "variants": {
    "dark": { /* Variant 对象，见 3.2 */ },
    "light": { /* Variant 对象，见 3.2 */ }
  }
}
```

### 3.2 单个 Variant（`variants.dark` / `variants.light`）

```jsonc
{
  "label": "暗夜书斋",
  "subtitle": "暗色主版 · 副标题提示",
  "isDark": true,
  "fontBody": "",                        // 可选：覆盖默认正文字体栈
  "fontHeading": "",                     // 可选：覆盖标题字体栈

  // 1) 基础 UI 与代码高亮 Token（必填 bg 与 ink）
  "tokens": {
    "bg": "#140E10",                     // 主画布底色
    "bgSurface": "#1A1215",              // 顶栏 / 侧栏 / 底栏底色
    "bgElevated": "#21171B",             // 浮层 / 卡片 / 按钮底色
    "bgCode": "#24191D",                 // 代码块与行内代码底色
    "ink": "#F0E8EA",                    // 正文主字色
    "inkMuted": "#A8959B",               // 次级字色
    "inkFaint": "#7D676E",               // 弱化字色 / 状态栏文字
    "accent": "#D6384B",                 // 主题强调色
    "accentSoft": "rgba(214, 56, 75, 0.24)",
    "selection": "rgba(214, 56, 75, 0.28)",
    "border": "rgba(240, 232, 234, 0.10)",
    "borderStrong": "rgba(240, 232, 234, 0.22)",
    "quoteBar": "#A855F7",
    "quoteBg": "rgba(168, 85, 247, 0.085)",
    "syntaxMuted": "#6E5A61",            // Markdown 语法符号（#、** 等）淡化色
    "synStr": "#F28C38",                 // 代码块字符串
    "synNum": "#38BDF8",                 // 代码块数字/常量
    "synProp": "#52B788",                // 代码块属性
    "synFn": "#C084FC"                   // 代码块函数名
  },

  // 2) 声明式 Markdown 语义高亮（同时覆盖写作实时渲染与纯净阅读视图）
  "markdown": {
    "heading": "#E84A5F",                // H1 / H2 / H3 标题字色
    "headingBorder": "",                 // 可选：H1 底线色（省略则按 heading 自动混色）
    "codeText": "#E8B858",               // 行内代码字色
    "codeBorder": "rgba(232, 184, 88, 0.22)",
    "link": "#38BDF8",                   // 超链接字色
    "linkUnderline": "rgba(56, 189, 248, 0.44)",
    "quote": "#A855F7",                  // 引用块左竖条色（若启用 ornaments.proseEchoes 则升级为渐变）
    "quoteBg": "rgba(168, 85, 247, 0.085)",
    "checked": "#52B788",                // 任务清单已完成复选框背景
    "checkedInk": "#140E10",             // 已完成勾选对勾色
    "ghost": "#7D676E"                   // AI FIM 幽灵续写提示字色
  },

  // 3) 声明式条框纹理与细饰引擎（4 套内置矢量预设，无需手写 CSS/SVG）
  "ornaments": {
    "preset": "gothic-victorian",        // "none" | "gothic-victorian" | "minimal-frame" | "cyber-hud" | "washi-ink"
    "primary": "#d8b680",                // 主细饰描边色（#RRGGBB；浅色版务必改用深古铜/深墨防发白）
    "secondary": "#d64456",              // 辅细饰强调色（#RRGGBB）
    "jewels": ["#d85a6a", "#d8b272", "#6fa9d8"], // 最多 3 色：用于顶底棱镜线与底栏分隔符
    "patternOpacity": 0.048,             // 侧栏暗纹透明度（0 ~ 0.14；暗色建议 0.04~0.05，浅色 0.05~0.075）
    "grainOpacity": 0.028,               // 卡片微噪点强度（0 ~ 0.08）
    // 以下 8 个区域开关均为可选（缺省全部 true，可按需关闭单个区域）
    "sidebarPattern": true,
    "sidebarDivider": true,
    "paperCorners": true,
    "paperGrain": true,
    "barHairline": true,
    "modePill": true,
    "statusSeparators": true,
    "proseEchoes": true
  },

  // 4) 画布壁纸与毛玻璃写字纸面
  "bg": {
    "wallpaper": "./wallpaper-dark.webp",
    "fallbackImage": "radial-gradient(...)", // 无壁纸时的纯 CSS 氛围兜底
    "wash": 0.28,                        // 全局纯色遮罩浓度（0 ~ 1）
    "blur": 0,                           // 壁纸模糊度（0 ~ 24 px）
    "fit": "cover",                      // "cover" | "contain" | "tile"
    "position": "right center",          // 人物偏右构图推荐 "right center"
    "noCrop": true,                      // true 时取消背景层 1.03 放大裁边，确保边缘主体完整舒展
    "paperCard": true,                   // 是否启用居中纸面衬底卡片
    "paperBg": "#1B1316",                // 纸面卡片基色
    "paperOpacity": 0.56,                // 默认纸面不透明度（0 ~ 1；用户可在面板 0%–100% 自由调节）
    "paperBlur": 4                       // 纸面毛玻璃模糊度（0 ~ 20 px）
  }
}
```

---

## 4. 内置预设速查表

### 4.1 条框纹理预设（`ornaments.preset`）

| 预设名 | 适用题材 | 侧栏暗纹 | 卡片四角 | 模式胶囊与底栏标点 |
| :--- | :--- | :--- | :--- | :--- |
| `gothic-victorian` | 欧式古典、红魔馆、暗黑手稿、奇幻书卷 | `48×48` 哥特菱格与四角玫瑰纹 | `26px` 维多利亚双卷草角花 + 内细框 + 顶底金线 | 渐隐菱形双翼 + 45° 宝石小菱形 |
| `minimal-frame` | 极简画廊、瑞士排版、现代刊物 | `32×32` 极细十字微点阵 | `20px` 建筑感圆角 L 型角标 | 无双翼、极简竖线分隔符 |
| `cyber-hud` | 赛博朋克、科幻终端、开发者主题 | `40×40` 科技坐标虚线网格 | `24px` 45° 切角 HUD 瞄准括号 + 像素点 | 尖括号双翼 + 方形像素分隔符 |
| `washi-ink` | 国风宣纸、和风书院、茶室诗笺 | `56×28` 传统青海波暗纹 | `26px` 经典回纹（Huiwen）方角框 | 方印双翼 + 圆形朱印点分隔符 |
| `none` | 纯净无纹（或由 `theme.css` 全手写） | 关闭 | 关闭 | 保持核心默认样式 |

### 4.2 点击粒子特效预设（`assets.clickSplash.style`）

| 预设名 | 视觉形态 | 物理轨迹 | 推荐搭配 |
| :--- | :--- | :--- | :--- |
| `wine` | 带高光质感的酒滴 / 水滴 + 涟漪环 | 放射飞溅 + 轻重力下坠 | 红魔馆、暗绯红、哥特主题 |
| `sparkle` | 锐利四角星芒微粒 + 扩散环 | 零重力放射旋转闪烁 | 魔法图书馆、星空、赛博主题 |
| `petal` | 柔长花瓣片 + 轻涟漪 | 慢速轻飘 + 左右摇摆飘落 | 晨雾花园、樱花、浅色日系主题 |
| `ink` | 圆形墨点微粒 + 宽扩散水波环 | 温润晕散 + 轻微沉降 | 宣纸水墨、报刊书卷主题 |

---

## 5. 美术与素材制作实战手册

以下经验全部来自芙兰主题的真实踩坑与实拍调优，遵循它们可一次产出高质感素材：

1. **16:9 衬底壁纸（`wallpaper-dark.webp` / `wallpaper-light.webp`）**
   - **黄金构图**：把角色或视觉主体放在画面**右侧 1/3**，左中 2/3 保留低对比度景深虚化或平静水面/天空作为写作区留白；不要把背景抹成纯白/纯黑死底。
   - **尺寸与体积**：推荐 `1600×900` 或 `1920×1080` WebP（质量 `82–88`），单张控制在 `80–180 KB`；配置 `"position": "right center"` 与 `"noCrop": true`。
2. **明暗双态细饰对比度红线**
   - 暗色模式下的高光香槟金（如 `#d8b680`）直接套在浅色羊皮纸（`#FAF4EE`）上会发白看不清！
   - 浅色版必须切换为**深古铜金 / 暖褐 / 深墨**（如 `#9e7438`），并将 `patternOpacity` 略高于暗色版（暗色 `0.045–0.05`，浅色 `0.06–0.075`）。
3. **光标伴行像素小人（`caret-idle.webp` + `caret-run.webp`）**
   - `caret-idle.webp`：单帧 1:1 透明底（建议 `64×64` 或 `96×96` 导出，面板按 `caretSize: 32` 以 `image-rendering: pixelated` 锐利渲染），角色面向右侧。
   - `caret-run.webp`：横向等宽拼接的透明底雪碧图（尺寸严格为 `(N × S) × S`，如 8 帧 `512×64`），`theme.json` 中配 `"caretRunFrames": 8`。
   - **无缝循环技巧**：用视频/AI 工具生成奔跑片段后，先扣净背景并等比居中对齐脚底基线，再通过首尾帧像素相似度挑选一个完整步态周期（通常 6–8 帧），避免循环跳帧。
   - 框架已自动处理：停笔站立 → 打字向右奔跑 → 退格自动水平镜像向左跑 → 光标在行中时自动半透明防遮字 → 阅读模式自动隐藏。
4. **角落贴纸与定制指针**
   - `sticker.webp`：透明底、`<= 256×256`、`< 50 KB`，仅挂载于侧栏底部与空文档引导角，绝不侵入正文。
   - `cursor.png`：严格 `32×32` 透明 PNG（部分浏览器拒绝超过 32px 或 WebP 指针），热点推荐 `[4, 4]`；框架强制在 `.cm-content` 与输入框内保留系统 `text` I-beam 光标。

---

## 6. 零 CSS 极速起步模板

下面是一份**完全不需要 `theme.css`**、导入即可直接运行的「宣纸水墨（`washi-ink`）」最小示范 `theme.json`（保存为 `.json` 或与可选壁纸打包为 `.zip`，在编辑器右上角调色盘 → **导入 .zip** 即可测试）：

```json
{
  "schemaVersion": 2,
  "id": "washi-demo",
  "name": "松烟宣纸 · 示范包",
  "author": "Community",
  "version": "1.0.0",
  "description": "零 CSS 声明式示范：使用内置 washi-ink 回纹细饰与 ink 水墨点击特效。",
  "tags": ["零CSS", "水墨", "示范"],
  "defaultVariant": "light",
  "previewSwatches": ["#F5F0E6", "#2B2623", "#B5382A", "#4A6B5D"],
  "effects": {
    "topBar": {
      "enabled": true,
      "height": 2,
      "colors": ["#B5382A", "#8C6D46", "#4A6B5D"]
    }
  },
  "assets": {
    "clickSplash": {
      "enabled": true,
      "style": "ink",
      "colors": ["#2B2623", "#59504A", "#B5382A"]
    }
  },
  "variants": {
    "light": {
      "label": "松烟宣纸",
      "subtitle": "浅色日间 · 宣纸回纹",
      "isDark": false,
      "tokens": {
        "bg": "#F5F0E6",
        "bgSurface": "#ECE5D7",
        "bgElevated": "#FAF7F0",
        "bgCode": "#EFE9DC",
        "ink": "#26221F",
        "inkMuted": "#665E57",
        "inkFaint": "#8F857B",
        "accent": "#B5382A",
        "accentSoft": "rgba(181, 56, 42, 0.12)",
        "selection": "rgba(181, 56, 42, 0.16)",
        "border": "rgba(38, 34, 31, 0.12)",
        "borderStrong": "rgba(38, 34, 31, 0.24)"
      },
      "markdown": {
        "heading": "#9E2E22",
        "codeText": "#7A5421",
        "codeBorder": "rgba(122, 84, 33, 0.22)",
        "link": "#2E5E54",
        "checked": "#3F6F5B",
        "checkedInk": "#FAF7F0"
      },
      "ornaments": {
        "preset": "washi-ink",
        "primary": "#8C6D46",
        "secondary": "#B5382A",
        "jewels": ["#B5382A", "#8C6D46", "#4A6B5D"],
        "patternOpacity": 0.06,
        "grainOpacity": 0.025
      },
      "bg": {
        "fallbackImage": "radial-gradient(60% 55% at 85% 20%, rgba(181, 56, 42, 0.10), transparent 70%), radial-gradient(50% 50% at 15% 85%, rgba(74, 107, 93, 0.10), transparent 72%)",
        "wash": 0.35,
        "paperCard": true,
        "paperBg": "#FAF7F0",
        "paperOpacity": 0.82,
        "paperBlur": 6
      }
    }
  }
}
```

---

## 7. 主题发布验收清单

发布内置包（登记到 `public/themes/index.json`）或分享社区 `.zip` 前，请逐项核验：

- [ ] **双态对比度**：暗色与浅色模式下正文、行内代码、链接、大纲文字均清晰耐读，无亮色细纹在浅底发白。
- [ ] **写字区 0% 全透模式**：拖动「写字区纸面不透明度」至 `0%` 时，卡片底色、毛玻璃与四角细饰均干净隐去，文字直接悬浮在壁纸上。
- [ ] **细饰一键关闭**：关闭抽屉内细饰开关或挂载 `.qmx-ornaments-off` 后，所有暗纹、角花与菱形分隔符完全消失，恢复原生清晰布局。
- [ ] **阅读模式与长文滚动**：切换至「阅读」模式与 1280px 窄屏长文档滚动时，卡片角花与排版无错位、无横向滚动条、光标伴行小人在阅读模式自动隐藏。
- [ ] **零侵入回归**：切换回默认「素纸 Paper」或热卸载 `themes` 模块后，状态栏分隔符恢复原样 `·`，页面零残留自定义属性、零 404 请求、零控制台报错。
- [ ] **系统偏好尊重**：在 `prefers-reduced-motion: reduce` 下停止所有流光/粒子/奔跑动画；在 `prefers-reduced-transparency: reduce` 下卡片自动转为实体高对比底面。
