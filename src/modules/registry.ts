import type { BuiltinModuleEntry, PresetProfile } from '../kernel/types';

/**
 * 14 个官方可插拔模块注册表：
 * 每个模块使用动态 import() 懒加载 —— 未启用时不会下载、不解析、不占任何内存或 UI。
 */
export const BUILTIN_MODULES: BuiltinModuleEntry[] = [
  {
    manifest: {
      id: 'outline',
      name: '标题大纲',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '在左侧栏实时生成 H1–H4 目录大纲，支持点击平滑跳转到对应章节。',
      category: 'reading',
      weightHint: '零依赖 ~2 KB'
    },
    load: () => import('./outline')
  },
  {
    manifest: {
      id: 'reader',
      name: '纯净阅读模式',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '一键切入书籍级无干扰精读视图（Ctrl+E），支持代码块复制与交互勾选任务同步回源码。',
      category: 'reading',
      weightHint: '懒加载 marked + DOMPurify'
    },
    load: () => import('./reader')
  },
  {
    manifest: {
      id: 'themes',
      name: '主题、背景与字体',
      version: '2.0.0',
      author: 'Qmarkdownx Core',
      description:
        '支持 Theme Pack v2 扩展角色主题包（目录 / .zip 离线导入、明暗双态、可选壁纸/贴纸/指针平滑降级），保留 4 套纯色主题、背景叠色与开源字体。',
      category: 'appearance',
      weightHint: '零依赖 · 主题包按需懒加载'
    },
    load: () => import('./themes')
  },
  {
    manifest: {
      id: 'custom-fonts',
      name: '自定义字体工坊',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description:
        '独立字体定制套件：离线导入本地 .ttf/.otf/.woff2 字体文件（IndexedDB 持久化）、标题/正文/代码三轨独立配字、本机字体扫描、在线字体 CSS 接入与实时命中检测。',
      category: 'appearance',
      weightHint: '零依赖 ~11 KB'
    },
    load: () => import('./customFonts')
  },
  {
    manifest: {
      id: 'stats',
      name: '字数与阅读时长',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '在底部状态栏实时统计中英文混合字数、总行数、预估阅读时长与光标行列。',
      category: 'writing',
      weightHint: '零依赖 ~1 KB'
    },
    load: () => import('./stats')
  },
  {
    manifest: {
      id: 'focus',
      name: '打字机与专注模式',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '提供打字机居中、专注段落高亮与自动弱化顶栏，沉浸无干扰写作。',
      category: 'writing',
      weightHint: '零依赖 ~2 KB'
    },
    load: () => import('./focus')
  },
  {
    manifest: {
      id: 'palette-snippets',
      name: '命令面板与模板片段',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '提供 Ctrl+K 模糊搜索命令面板与自定义 Markdown 模板片段管理。',
      category: 'writing',
      weightHint: '零依赖 ~4 KB'
    },
    load: () => import('./paletteSnippets')
  },
  {
    manifest: {
      id: 'frontmatter',
      name: 'YAML 头部属性卡',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '自动将文章开头的 --- YAML --- 折叠为优雅的属性卡片，适合静态博客与攻略写作。',
      category: 'syntax',
      weightHint: '零依赖 ~2 KB'
    },
    load: () => import('./frontmatter')
  },
  {
    manifest: {
      id: 'table',
      name: 'GFM 表格实时预览',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '光标离开表格时在编辑器内直接渲染整洁表格，点击即可回到源码编辑。',
      category: 'syntax',
      weightHint: '懒加载 marked'
    },
    load: () => import('./table')
  },
  {
    manifest: {
      id: 'math',
      name: 'LaTeX 数学公式',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '按需加载 KaTeX，在写作与阅读视图同时实时渲染 $行内$ 与 $$块级$$ 数学公式。',
      category: 'syntax',
      weightHint: '懒加载 KaTeX (~77 KB gz)'
    },
    load: () => import('./math')
  },
  {
    manifest: {
      id: 'code-highlight',
      name: '多语言代码高亮',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '按需加载多语言语法解析器，为编辑器围栏代码块与阅读模式提供精准语法高亮。',
      category: 'syntax',
      weightHint: '懒加载 language-data + hljs'
    },
    load: () => import('./codeHighlight')
  },
  {
    manifest: {
      id: 'workspace',
      name: '本地文件夹工作区',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '挂载本机任意文件夹（如 content/ 笔记目录），在左侧浏览文件树、新建并切换 .md。',
      category: 'io',
      weightHint: '零依赖 ~3 KB'
    },
    load: () => import('./workspace')
  },
  {
    manifest: {
      id: 'images-export',
      name: '图片托管与导出',
      version: '1.0.0',
      author: 'Qmarkdownx Core',
      description: '粘贴图片自动 WebP 压缩（存本地 assets / 自定义图床 Webhook / 内嵌），附裂图检查与 HTML / PDF 导出。',
      category: 'io',
      weightHint: '按需压缩与导出'
    },
    load: () => import('./imagesExport')
  },
  {
    manifest: {
      id: 'fim-copilot',
      name: 'FIM 语法补全',
      version: '2.0.0',
      author: 'Qmarkdownx Core',
      description: '零下载、零显存负担的幽灵字补全客户端：内置 0 延迟 Markdown 语法规则，可直连本机 Ollama（自训 GGUF）或自定义远程 API。',
      category: 'writing',
      weightHint: '零依赖 ~5 KB'
    },
    load: () => import('./fimCopilot')
  }
];

export const PRESET_PROFILES: PresetProfile[] = [
  {
    id: 'bare',
    name: '极简裸核',
    tagline: '0 个扩展模块 · 只剩一张安静的素纸',
    badge: '最轻最快',
    pros: [
      '冷启动最快，零额外脚本下载，内存占用降到最低',
      '没有侧栏、没有底栏、没有多余按钮，打开即写基础 Markdown 实时渲染',
      '随时可以在右上角「模块」里逐个加装需要的功能'
    ],
    tradeoffs: [
      '不包含大纲、纯净阅读模式、主题切换、数学公式与文件夹管理',
      '适合快速打草稿、纯文字记录或追求极致极简体验的用户'
    ],
    modules: []
  },
  {
    id: 'writer',
    name: '轻量写作',
    tagline: '4 个核心轻模块 · 日常写文与精读刚刚好',
    badge: '推荐起步',
    pros: [
      '开启「标题大纲 + 纯净阅读 + 主题排版 + 字数统计」，长文写作与精读都顺手',
      '依然跳过 KaTeX 公式、多语言代码高亮、图床等较重依赖，保持轻快',
      '界面干净克制，符合日常博客、随笔与攻略写作习惯'
    ],
    tradeoffs: [
      '未默认开启 LaTeX 公式、表格内联渲染、代码高亮与本地文件夹树',
      '写理工科笔记或代码文档时可随时按需点开对应模块'
    ],
    modules: ['outline', 'reader', 'themes', 'stats']
  },
  {
    id: 'studio',
    name: '全功能工坊',
    tagline: '全部 14 个官方轻模块拉满 · 一步到位',
    badge: '完整体验',
    pros: [
      '公式、代码高亮、GFM 表格、YAML 头部卡片、自定义字体工坊、FIM 幽灵字语法补全、打字机/专注、命令面板、文件夹与图片导出全开',
      '无需手动配置即可体验 Qmarkdownx 的完整扩展能力，Web 端零大模型下载负担',
      '不需要的模块依然可以随时在模块中心一键关闭卸载'
    ],
    tradeoffs: [
      '首次打开会按需拉取 KaTeX 与代码高亮等扩展包（增加约 100 KB gzip 流量）',
      '界面入口比极简档更丰富，视觉上略多几处控件'
    ],
    modules: BUILTIN_MODULES.map((m) => m.manifest.id)
  }
];
