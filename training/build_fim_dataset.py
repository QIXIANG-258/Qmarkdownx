#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Qmarkdownx-FIM Step 2: 结构感知 Markdown FIM 数据集构造器
将 training/raw_real/ + training/raw_synth/ + 多样化强规则语法闭环样本 切分为标准 Qwen2.5 FIM JSONL：
  - training/data/train.jsonl
  - training/data/val.jsonl（按来源文档分组划分，避免同文档泄漏）
  - training/data/eval_prompts.jsonl（30 道固定评测考题，Before vs After 对比用）

每条记录格式：
  {"prefix": "...", "suffix": "...", "middle": "...", "kind": "table_cell|math|heading|...", "source": "..."}

用法：
    python -X utf8 training/build_fim_dataset.py --target 8000
"""
from __future__ import annotations
import argparse
import hashlib
import json
import random
import re
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
REAL_DIR = HERE / "raw_real"
SYNTH_DIR = HERE / "raw_synth"
OUT_DIR = HERE / "data"

MAX_PREFIX_CHARS = 1400
MAX_SUFFIX_CHARS = 600


def clip_context(prefix: str, suffix: str) -> tuple[str, str]:
    if len(prefix) > MAX_PREFIX_CHARS:
        prefix = prefix[-MAX_PREFIX_CHARS:]
        nl = prefix.find("\n")
        if 0 < nl < 180:
            prefix = prefix[nl + 1 :]
    if len(suffix) > MAX_SUFFIX_CHARS:
        suffix = suffix[:MAX_SUFFIX_CHARS]
        nl = suffix.rfind("\n")
        if nl > len(suffix) - 180 and nl > 0:
            suffix = suffix[:nl]
    return prefix, suffix


def snap_word_boundary(text: str, idx: int, direction: int = 1) -> int:
    """避免在英文单词或数字正中间截断，CJK 字符可直接切分。"""
    n = len(text)
    idx = max(0, min(n, idx))
    while 0 < idx < n and text[idx - 1].isascii() and text[idx].isascii() and (text[idx - 1].isalnum() and text[idx].isalnum()):
        idx += direction
    return max(0, min(n, idx))


def extract_structural_spans(text: str, rng: random.Random) -> list[tuple[int, int, str]]:
    """
    在 Markdown 文档中寻找高价值结构化编辑位（start, end, kind）：
    确保 middle 短小精准（2 ~ 150 字符），贴近真实写作光标补全。
    """
    spans: list[tuple[int, int, str]] = []
    lines = text.splitlines(keepends=True)
    offsets: list[int] = []
    pos = 0
    for ln in lines:
        offsets.append(pos)
        pos += len(ln)

    in_fence = False
    for i, raw in enumerate(lines):
        s = raw.rstrip("\r\n")
        base = offsets[i]

        # 1. 代码围栏头/尾与代码行
        if re.match(r"^\s*```", s):
            if not in_fence:
                m = re.match(r"^(\s*```)([a-zA-Z0-9_+-]+)\s*$", s)
                if m:
                    spans.append((base + len(m.group(1)), base + len(s), "code_lang"))
                in_fence = True
            else:
                spans.append((base, base + len(s), "code_close"))
                in_fence = False
            continue

        if in_fence:
            if 10 <= len(s.strip()) <= 95:
                lead = len(s) - len(s.lstrip())
                cut = snap_word_boundary(s, lead + max(3, len(s.strip()) // 3), 1)
                if len(s) - cut >= 4:
                    spans.append((base + cut, base + len(s), "code_line"))
            continue

        # 2. GFM 表格分隔行 & 单元格 & 整行续写
        if re.match(r"^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$", s):
            spans.append((base, base + len(s), "table_sep"))
            continue
        if "|" in s and s.count("|") >= 2:
            cells = list(re.finditer(r"(?<=\|)([^|\n]{3,48})(?=\|)", s))
            for cm in cells[:3]:
                raw_cell = cm.group(1)
                inner = raw_cell.strip()
                if inner and not re.fullmatch(r"[-:\s]+", inner):
                    lpad = len(raw_cell) - len(raw_cell.lstrip())
                    rpad = len(raw_cell) - len(raw_cell.rstrip())
                    spans.append((base + cm.start(1) + lpad, base + cm.end(1) - rpad, "table_cell"))
            if i >= 2 and "|" in lines[i - 1] and 12 <= len(s) <= 120:
                spans.append((base, base + len(s), "table_row"))
            continue

        # 3. 标题补全
        hm = re.match(r"^(#{1,4}\s+)(.{3,48})$", s)
        if hm:
            spans.append((base + len(hm.group(1)), base + len(s), "heading"))
            continue

        # 4. 列表 / 任务列表续写
        lm = re.match(r"^(\s*(?:[-*+]|\d+\.)\s+(?:\[[ xX]\]\s+)?)(.{6,100})$", s)
        if lm:
            spans.append((base + len(lm.group(1)), base + len(s), "list_item"))
            continue

        # 5. 引用块续写
        qm = re.match(r"^(\s*>\s+)(.{6,110})$", s)
        if qm:
            spans.append((base + len(qm.group(1)), base + len(s), "blockquote"))
            continue

        # 6. 行内公式 $...$、链接 [a](b)
        for mm in re.finditer(r"(?<!\$)\$([^\n$]{2,80})\$(?!\$)", s):
            spans.append((base + mm.start(1), base + mm.end(1), "math_inline"))
        for lk in re.finditer(r"\[([^\]\n]{2,42})\]\(([^)\n]{4,95})\)", s):
            spans.append((base + lk.start(2), base + lk.end(2), "link_url"))
            spans.append((base + lk.start(1), base + lk.end(1), "link_text"))

        # 7. 普通正文段：切句中/半句（规避行内语法半截破坏）
        clean = s.strip()
        if 22 <= len(clean) <= 190 and not clean.startswith(("---", "|", "<", "![")):
            cut1 = snap_word_boundary(clean, max(6, len(clean) // 3), 1)
            cut2 = snap_word_boundary(clean, min(len(clean), cut1 + rng.randint(12, 60)), 1)
            frag = clean[cut1:cut2]
            # 跳过半截反引号或半截 $，避免教会模型输出不平衡符号
            if 6 <= len(frag) <= 75 and frag.count("`") % 2 == 0 and frag.count("$") % 2 == 0:
                lead = len(s) - len(s.lstrip())
                spans.append((base + lead + cut1, base + lead + cut2, "prose"))

    # 8. 块级数学公式 $$...$$ 与闭合 $$
    for bm in re.finditer(r"\$\$\s*\n([\s\S]{6,160}?)\n(\s*\$\$)", text):
        spans.append((bm.start(1), bm.end(1), "math_block"))
        spans.append((bm.start(2), bm.end(2), "math_close"))

    # 9. YAML Front-Matter 字段值
    if text.startswith("---\n"):
        end_fm = text.find("\n---", 4)
        if 0 < end_fm < 700:
            for ym in re.finditer(r"^([a-zA-Z0-9_-]+:\s*)(.{2,65})$", text[4:end_fm], re.M):
                spans.append((4 + ym.start(2), 4 + ym.end(2), "frontmatter"))

    return spans


def synthesize_grammar_samples() -> list[dict]:
    """多样化强规则 Markdown 语法闭环专项样本（全部去重唯一，覆盖表格/代码/公式/清单/YAML/链接）"""
    samples: list[dict] = []

    # 1. 表头自动补分隔行（2~5 列 × 不同章节语境与对齐方式）
    col_sets = [
        ("方案对比", ["方案", "优点", "缺点"], ["本机 Ollama", "隐私好", "需安装客户端"]),
        ("参数配置", ["参数", "类型", "默认值", "说明"], ["`lora_r`", "`int`", "`16`", "低秩矩阵秩"]),
        ("快捷键一览", ["快捷键", "功能"], ["`Ctrl + S`", "保存当前文档"]),
        ("运行模式", ["模式", "适用场景", "显存占用"], ["`bf16`", "L4 / A100", "约 3.2 GB"]),
        ("Feature Matrix", ["Feature", "Status", "Notes"], ["FIM Completion", "Ready", "WebGPU & Ollama"]),
        ("模块清单", ["模块", "体积", "懒加载", "用途"], ["`mod-reader`", "3.1 KB", "是", "纯净阅读模式"]),
        ("评测结果", ["指标", "微调前", "微调后", "变化"], ["表格分隔行准确率", "62%", "98%", "+36%"]),
        ("部署步骤", ["步骤", "命令", "预期输出"], ["构建", "`npm run build`", "生成 `dist/`"]),
        ("字段说明", ["字段", "必填", "示例"], ["`title`", "是", "Qmarkdownx 指南"]),
        ("主题预设", ["主题", "风格", "适用场景"], ["纸墨白", "低对比纸面", "长时间沉浸写作"]),
        ("坐标系对照", ["EPSG", "名称", "单位", "常见用途"], ["`4326`", "WGS84", "度", "GPS 原始经纬度"]),
        ("API 响应码", ["状态码", "含义", "处理建议"], ["`429`", "触发限流", "指数退避重试"]),
        ("文件格式", ["格式", "扩展名", "优缺点"], ["WebP", "`.webp`", "体积小、现代浏览器全支持"]),
        ("Git 分支规范", ["前缀", "用途", "示例"], ["`feat/`", "新功能开发", "`feat/fim-module`"]),
        ("GPU 对比", ["显卡", "显存", "bf16", "Colab 耗时"], ["T4", "15 GB", "否", "约 15 分钟"]),
    ]
    for idx, (title, cols, ex) in enumerate(col_sets):
        header = "| " + " | ".join(cols) + " |\n"
        sep = "| " + " | ".join(["---"] * len(cols)) + " |"
        sep_align = "| " + " | ".join([":---"] + [":---:"] * (len(cols) - 1)) + " |"
        row1 = "| " + " | ".join(ex) + " |"
        samples.append({"prefix": f"## {title}\n\n{header}", "suffix": f"\n{row1}", "middle": sep, "kind": "rule_table_sep", "source": f"rule:tsep_{idx}_a"})
        samples.append({"prefix": f"### {title}明细\n\n{header}", "suffix": "\n", "middle": sep, "kind": "rule_table_sep", "source": f"rule:tsep_{idx}_b"})
        samples.append({"prefix": f"下面整理了{title}：\n\n{header}", "suffix": f"\n{row1}\n", "middle": sep_align, "kind": "rule_table_sep", "source": f"rule:tsep_{idx}_c"})

    # 2. 代码块语言标识 & 围栏闭合
    code_pairs = [
        ("python", "def slugify(title: str) -> str:\n    return '-'.join(title.strip().lower().split())", "生成文章短链接的函数："),
        ("typescript", "export function debounce<T extends (...args: unknown[]) => void>(fn: T, ms: number) {\n  let timer = 0;\n  return (...args: Parameters<T>) => {\n    clearTimeout(timer);\n    timer = window.setTimeout(() => fn(...args), ms);\n  };\n}", "防抖函数实现："),
        ("bash", "npm install\nnpm run build\nnpx wrangler deploy", "构建并部署到 Cloudflare Workers："),
        ("json", '{\n  "name": "qmarkdownx",\n  "version": "0.2.0",\n  "private": false\n}', "项目配置片段："),
        ("css", ":root {\n  --qmx-bg: #faf8f4;\n  --qmx-ink: #1e2421;\n  --qmx-accent: #1d5642;\n}", "纸墨主题 CSS 变量："),
        ("sql", "SELECT slug, title, published_at\nFROM articles\nWHERE status = 'published'\nORDER BY published_at DESC\nLIMIT 10;", "查询最近发布的文章："),
        ("yaml", "name: Deploy\non:\n  push:\n    branches: [main]", "GitHub Actions 触发配置："),
        ("powershell", "Get-ChildItem -Filter *.md | Measure-Object -Line -Word", "在 PowerShell 中统计文档行数："),
        ("html", '<article class="qmx-prose">\n  <h1>Hello Qmarkdownx</h1>\n</article>', "纯净阅读模式容器："),
        ("rust", "fn clamp(val: f64, lo: f64, hi: f64) -> f64 {\n    val.max(lo).min(hi)\n}", "数值裁剪函数："),
    ]
    for idx, (lang, body, intro) in enumerate(code_pairs):
        samples.append({"prefix": f"{intro}\n\n```{lang}\n{body}\n", "suffix": "\n\n确认无误后即可继续下一步。", "middle": "```", "kind": "rule_fence_close", "source": f"rule:fence_{idx}_close"})
        samples.append({"prefix": f"{intro}\n\n```", "suffix": f"\n{body}\n```", "middle": lang, "kind": "rule_code_lang", "source": f"rule:fence_{idx}_lang"})

    # 3. 数学公式内容 & 块级 $$ 闭合
    math_cases = [
        ("欧拉恒等式写作 $e^{i\\pi} + 1 = ", "$，连接了五个基本常数。", "0"),
        ("欧拉公式将复指数与三角函数联系起来：$e^{ix} = ", "$。", "\\cos x + i\\sin x"),
        ("二次方程求根公式为：\n\n$$\nx = ", "\n$$\n", "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"),
        ("交叉熵损失函数定义：\n\n$$\n\\mathcal{L} = -\\sum_{i=1}^{N} ", "\n$$", "y_i \\log \\hat{y}_i"),
        ("均方误差公式：\n\n$$\n\\mathrm{MSE} = \\frac{1}{n} \\sum_{i=1}^{n} ", "\n$$", "(y_i - \\hat{y}_i)^2"),
        ("标准正态分布密度函数：\n\n$$\nf(x) = \\frac{1}{\\sqrt{2\\pi}} ", "\n$$", "e^{-\\frac{x^2}{2}}"),
        ("勾股定理表示为 $a^2 + b^2 = ", "$。", "c^2"),
        ("缩放点积注意力公式：\n\n$$\n\\mathrm{Attention}(Q,K,V) = \\mathrm{softmax}\\left(", "\\right)V\n$$", "\\frac{QK^T}{\\sqrt{d_k}}"),
        ("梯度下降更新规则：$\\theta_{t+1} = \\theta_t - ", "$。", "\\eta \\nabla_{\\theta} \\mathcal{L}"),
        ("贝叶斯定理：\n\n$$\nP(A \\mid B) = ", "\n$$", "\\frac{P(B \\mid A) P(A)}{P(B)}"),
        ("余弦相似度定义为：\n\n$$\n\\cos(\\theta) = ", "\n$$", "\\frac{\\mathbf{a} \\cdot \\mathbf{b}}{\\|\\mathbf{a}\\| \\|\\mathbf{b}\\|}"),
        ("球面两点大圆距离（Haversine）公式：\n\n$$\nd = 2R \\arcsin\\left(\\sqrt{\\sin^2\\frac{\\Delta\\phi}{2} + \\cos\\phi_1\\cos\\phi_2\\sin^2\\frac{\\Delta\\lambda}{2}}\\right)\n", "\n\n其中 $R$ 为地球平均半径。", "$$"),
        ("信息熵定义如下：\n\n$$\nH(X) = -\\sum_{x} p(x) \\log_2 p(x)\n", "\n\n单位为比特（bit）。", "$$"),
        ("LoRA 低秩分解将权重更新写作：\n\n$$\nW' = W_0 + \\Delta W = W_0 + \\frac{\\alpha}{r} BA\n", "\n\n训练时仅更新 $A$ 与 $B$。", "$$"),
    ]
    for idx, (p, s, m) in enumerate(math_cases):
        samples.append({"prefix": p, "suffix": s, "middle": m, "kind": "rule_math", "source": f"rule:math_{idx}"})

    # 4. 任务清单、YAML Front-Matter、引用提示与图片/链接语法
    syntax_cases = [
        ("## 待办清单\n\n- [x] 完成项目初始化\n- [x] 搭建实时渲染引擎\n- [", "] 编写单元测试", " "),
        ("### 发布前检查\n\n- [x] 类型检查通过\n- [x] 生产构建通过\n", "\n- [ ] 推送主分支", "- [ ] 浏览器视觉验收"),
        ("---\ntitle: 笔记标题\ndate: 2026-12-14\n", "\n---\n\n# 笔记标题", "tags: [Markdown, 工具]"),
        ("---\ntitle: ", "\ndate: 2026-12-14\nauthor: 憩想\n---", "Qmarkdownx 使用指南"),
        ("---\ntitle: FIM 微调实验记录\ndate: 2026-12-14\ntags: [LLM, LoRA]\n", "\n\n# FIM 微调实验记录", "---"),
        ("更多文档请查阅 [在线文档](", ") 获取完整 API 列表。", "https://qmarkdownx.qxtime.dev/"),
        ("本地图片统一存放在相对路径下：![架构示意图](", ")。", "./assets/architecture.webp"),
        ("> [!NOTE]\n> ", "\n\n接下来进入正文配置。", "所有第三方模块默认在独立异常边界内运行，随时可通过 `?safe=1` 进入安全模式。"),
        ("> [!TIP]\n> ", "\n", "使用 WebP 压缩本地图片通常可减少 60%–80% 的体积。"),
    ]
    for idx, (p, s, m) in enumerate(syntax_cases):
        samples.append({"prefix": p, "suffix": s, "middle": m, "kind": "rule_syntax", "source": f"rule:syn_{idx}"})

    return samples


def build_fixed_eval_suite() -> list[dict]:
    """30 道覆盖全场景的固定 Markdown FIM 评测题（微调前 vs 微调后同屏对比）"""
    return [
        # 表格（6 题）
        {"id": "eval_01", "kind": "table_sep", "prefix": "## 方案对比\n\n| 方案 | 体积 | 离线可用 |\n", "suffix": "\n| WebGPU | 340 MB | 是 |", "expected_hint": "| --- | --- | --- |"},
        {"id": "eval_02", "kind": "table_sep", "prefix": "| 参数名 | 类型 | 默认值 | 说明 |\n", "suffix": "", "expected_hint": "| --- | --- | --- | --- |"},
        {"id": "eval_03", "kind": "table_cell", "prefix": "| 快捷键 | 功能 |\n| --- | --- |\n| `Ctrl + S` | 保存文档 |\n| `Ctrl + B` | ", "suffix": " |\n| `Ctrl + I` | 斜体 |", "expected_hint": "加粗 / 切换加粗"},
        {"id": "eval_04", "kind": "table_cell", "prefix": "| 模式 | 特点 |\n| --- | --- |\n| 写作模式 | 单栏实时渲染 |\n| 源码模式 | ", "suffix": " |", "expected_hint": "显示原始 Markdown 源码"},
        {"id": "eval_05", "kind": "table_row", "prefix": "| 格式 | 扩展名 | 用途 |\n| --- | --- | --- |\n| Markdown | `.md` | 写作源码 |\n| HTML | `.html` | 网页发布 |\n", "suffix": "", "expected_hint": "| PDF | `.pdf` | 打印归档 |"},
        {"id": "eval_06", "kind": "table_cell", "prefix": "| 指标 | 数值 |\n| --- | --- |\n| CPU | Intel i7 |\n| GPU | ", "suffix": " |\n| 显存 | 8 GB |", "expected_hint": "RTX 4060 等显卡型号"},
        # 数学公式（6 题）
        {"id": "eval_07", "kind": "math_inline", "prefix": "欧拉公式将三角函数与指数函数相连：$e^{ix} = ", "suffix": "$。", "expected_hint": "\\cos x + i\\sin x"},
        {"id": "eval_08", "kind": "math_block", "prefix": "一元二次方程 $ax^2+bx+c=0$ 的求根公式为：\n\n$$\nx = ", "suffix": "\n$$", "expected_hint": "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"},
        {"id": "eval_09", "kind": "math_inline", "prefix": "在直角三角形中，勾股定理表示为 $a^2 + b^2 = ", "suffix": "$。", "expected_hint": "c^2"},
        {"id": "eval_10", "kind": "math_block", "prefix": "均方误差（MSE）损失函数：\n\n$$\n\\mathrm{MSE} = \\frac{1}{n} \\sum_{i=1}^{n} ", "suffix": "\n$$", "expected_hint": "(y_i - \\hat{y}_i)^2"},
        {"id": "eval_11", "kind": "math_inline", "prefix": "矩阵乘法满足结合律 $(AB)C = ", "suffix": "$，但不满足交换律。", "expected_hint": "A(BC)"},
        {"id": "eval_12", "kind": "math_close", "prefix": "方差定义如下：\n\n$$\n\\mathrm{Var}(X) = E[(X - \\mu)^2]\n", "suffix": "\n\n其中 $\\mu$ 表示期望。", "expected_hint": "$$"},
        # 代码块与语法闭合（6 题）
        {"id": "eval_13", "kind": "code_close", "prefix": "安装依赖并启动开发服务器：\n\n```bash\nnpm install\nnpm run dev\n", "suffix": "\n\n浏览器打开 localhost 即可预览。", "expected_hint": "```"},
        {"id": "eval_14", "kind": "code_lang", "prefix": "下面是一个简单的 Python 函数：\n\n```", "suffix": "\ndef add(a, b):\n    return a + b\n```", "expected_hint": "python"},
        {"id": "eval_15", "kind": "code_lang", "prefix": "在配置中添加如下 JSON 字段：\n\n```", "suffix": "\n{\n  \"enabled\": true\n}\n```", "expected_hint": "json"},
        {"id": "eval_16", "kind": "link", "prefix": "更多细节请查看项目主页 [GitHub 仓库](", "suffix": ") 或提交 Issue。", "expected_hint": "https://github.com/..."},
        {"id": "eval_17", "kind": "frontmatter", "prefix": "---\ntitle: Qmarkdownx 快速上手\ndate: 2026-12-14\n", "suffix": "\n---\n\n# Qmarkdownx 快速上手", "expected_hint": "tags / author / summary 字段"},
        {"id": "eval_18", "kind": "task_list", "prefix": "## 本周计划\n\n- [x] 完成需求调研\n- [x] 搭建核心架构\n- [ ] ", "suffix": "\n- [ ] 发布 v1.0 版本", "expected_hint": "编写测试 / 完善文档"},
        # 中文 Markdown 写作与结构续写（6 题）
        {"id": "eval_19", "kind": "heading", "prefix": "# 轻量级编辑器设计笔记\n\n本文探讨如何在浏览器中实现低延迟的实时渲染体验。\n\n## ", "suffix": "\n\n我们将核心编辑器与外围功能彻底解耦，所有重型依赖均按需懒加载。", "expected_hint": "微内核与模块化架构"},
        {"id": "eval_20", "kind": "blockquote", "prefix": "在编写技术文档时，清晰比炫技更重要：\n\n> **提示**：", "suffix": "\n\n接下来我们看具体配置步骤。", "expected_hint": "贴合上下文的精炼中文提示"},
        {"id": "eval_21", "kind": "prose", "prefix": "Markdown 之所以容易出现裂图，主要是因为", "suffix": "，一旦文件移动或外链失效就无法正常显示。", "expected_hint": "图片仅以路径或外链形式引用"},
        {"id": "eval_22", "kind": "prose", "prefix": "使用 LoRA 进行微调时，只需训练少量低秩适配参数，因此", "suffix": "，非常适合在消费级显卡上快速实验。", "expected_hint": "显存占用大幅降低 / 训练速度更快"},
        {"id": "eval_23", "kind": "list_item", "prefix": "优秀的 README 通常包含以下几个部分：\n\n1. 项目简介与核心特性\n2. 快速安装与运行步骤\n3. ", "suffix": "\n4. 开源协议与致谢", "expected_hint": "配置说明 / 贡献指南 / 示例用法"},
        {"id": "eval_24", "kind": "prose", "prefix": "在 GIS 制图过程中，如果发现两个图层完全叠不到一起，第一步应该", "suffix": "，再决定是否需要重新投影。", "expected_hint": "检查两者的坐标系（CRS）是否一致"},
        # 英文 & 双语技术写作（6 题）
        {"id": "eval_25", "kind": "prose_en", "prefix": "To install the dependencies and start the development server, run `npm install` followed by ", "suffix": " in your terminal.", "expected_hint": "`npm run dev`"},
        {"id": "eval_26", "kind": "heading_en", "prefix": "# Qmarkdownx\n\nAn open-source, modular Markdown writer.\n\n## ", "suffix": "\n\n```bash\nnpm install\nnpm run build\n```", "expected_hint": "Getting Started / Quick Start"},
        {"id": "eval_27", "kind": "table_en", "prefix": "| Command | Description |\n| --- | --- |\n| `npm run dev` | Start local dev server |\n| `npm run build` | ", "suffix": " |", "expected_hint": "Build production bundle"},
        {"id": "eval_28", "kind": "code_inline", "prefix": "You can enable safe mode by appending ", "suffix": " to the URL to skip all third-party modules.", "expected_hint": "`?safe=1`"},
        {"id": "eval_29", "kind": "list_en", "prefix": "## Key Features\n\n- Single-pane live preview without split-screen clutter\n- ", "suffix": "\n- MIT licensed and open to community plugins", "expected_hint": "Lazy-loaded modular architecture / Custom themes"},
        {"id": "eval_30", "kind": "yaml_en", "prefix": "---\ntitle: Module SDK Guide\nversion: 0.2.0\n", "suffix": "\n---\n\n# Module SDK Guide", "expected_hint": "license: MIT / author / description"},
    ]


def collect_samples_from_dir(folder: Path, source_tag: str, per_doc_cap: int, rng: random.Random) -> list[dict]:
    if not folder.exists():
        return []
    out: list[dict] = []
    files = sorted(folder.glob("*.md"))
    for fp in files:
        txt = fp.read_text(encoding="utf-8", errors="replace").replace("\r\n", "\n").strip()
        if len(txt) < 120:
            continue
        spans = extract_structural_spans(txt, rng)
        if not spans:
            continue
        rng.shuffle(spans)
        # 按类型轮询抽样，避免 prose 淹没表格/公式/代码
        by_kind: dict[str, list[tuple[int, int, str]]] = {}
        for sp in spans:
            by_kind.setdefault(sp[2], []).append(sp)

        picked: list[tuple[int, int, str]] = []
        round_idx = 0
        kinds = list(by_kind.keys())
        while len(picked) < per_doc_cap:
            added = False
            for k in kinds:
                if round_idx < len(by_kind[k]):
                    picked.append(by_kind[k][round_idx])
                    added = True
                    if len(picked) >= per_doc_cap:
                        break
            if not added:
                break
            round_idx += 1

        for st, ed, kind in picked:
            mid = txt[st:ed]
            if not mid.strip() or len(mid) > 180:
                continue
            prefix, suffix = clip_context(txt[:st], txt[ed:])
            if len(prefix.strip()) < 15:
                continue
            out.append({
                "prefix": prefix,
                "suffix": suffix,
                "middle": mid,
                "kind": kind,
                "source": f"{source_tag}:{fp.stem[:32]}",
            })
    return out


SPECIAL_MARKERS = ("<|fim_", "<|endoftext|>", "<|im_start|>", "<|im_end|>", "<|file_sep|>", "<|repo_name|>", "\x00")


def dedup_rows(rows: list[dict]) -> list[dict]:
    seen = set()
    out = []
    for item in rows:
        combined = item["prefix"] + item["middle"] + item["suffix"]
        if any(tok in combined for tok in SPECIAL_MARKERS):
            continue
        key = hashlib.sha1(
            (item["prefix"][-120:] + "||" + item["middle"] + "||" + item["suffix"][:80]).encode("utf-8")
        ).hexdigest()
        if key in seen:
            continue
        seen.add(key)
        out.append(item)
    return out


def main():
    ap = argparse.ArgumentParser(description="Build Qmarkdownx FIM train/val/eval JSONL")
    ap.add_argument("--target", type=int, default=8000, help="目标总样本数（默认 8000）")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    rng = random.Random(args.seed)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    real_samples = dedup_rows(collect_samples_from_dir(REAL_DIR, "real", per_doc_cap=30, rng=rng))
    synth_doc_samples = collect_samples_from_dir(SYNTH_DIR, "synth", per_doc_cap=44, rng=rng)

    dsh_fim_samples: list[dict] = []
    synth_jsonl = SYNTH_DIR / "fim_pairs.jsonl"
    if synth_jsonl.is_file():
        for idx, line in enumerate(synth_jsonl.read_text(encoding="utf-8", errors="replace").splitlines()):
            line = line.strip()
            if not line:
                continue
            try:
                obj = json.loads(line)
                if obj.get("prefix") and obj.get("middle"):
                    p, s = clip_context(str(obj["prefix"]), str(obj.get("suffix", "")))
                    m = str(obj["middle"])
                    if 1 <= len(m) <= 180:
                        dsh_fim_samples.append({
                            "prefix": p,
                            "suffix": s,
                            "middle": m,
                            "kind": str(obj.get("kind", "synth_fim")),
                            "source": f"dsh-fim:batch_{idx // 15:02d}",
                        })
            except Exception:
                pass

    synth_samples = dedup_rows(synth_doc_samples + dsh_fim_samples)
    rule_samples = dedup_rows(synthesize_grammar_samples())

    print(
        f"去重后候选样本：real={len(real_samples)} | "
        f"synth_docs={len(synth_doc_samples)} | dsh_fim={len(dsh_fim_samples)} | rule={len(rule_samples)}"
    )

    # 优先 100% 保留 DeepSeek4.1flash 合成样本与唯一规则样本，再用 real 补齐至 target
    rng.shuffle(real_samples)
    real_budget = max(0, args.target - len(synth_samples) - len(rule_samples))
    selected = dedup_rows(synth_samples + rule_samples + real_samples[:real_budget])

    # 按文档 source 分组划分验证集（~5%），防止同文档切块同时出现在 train 和 val
    by_src: dict[str, list[dict]] = {}
    for row in selected:
        by_src.setdefault(row["source"], []).append(row)

    # 规则样本全部进训练集，验证集从真实文档和合成文档中整篇抽取
    val_candidates = [src for src in by_src if not src.startswith("rule:")]
    rng.shuffle(val_candidates)
    target_val = max(120, min(450, int(len(selected) * 0.05)))
    val_set: list[dict] = []
    val_srcs = set()
    for src in val_candidates:
        if len(val_set) >= target_val:
            break
        val_set.extend(by_src[src])
        val_srcs.add(src)

    train_set = [r for r in selected if r["source"] not in val_srcs]
    rng.shuffle(train_set)
    rng.shuffle(val_set)
    eval_suite = build_fixed_eval_suite()

    def write_jsonl(path: Path, rows: list[dict]):
        with path.open("w", encoding="utf-8", newline="\n") as f:
            for r in rows:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")

    write_jsonl(OUT_DIR / "train.jsonl", train_set)
    write_jsonl(OUT_DIR / "val.jsonl", val_set)
    write_jsonl(OUT_DIR / "eval_prompts.jsonl", eval_suite)

    kinds = Counter(r["kind"] for r in train_set)
    srcs = Counter(r["source"].split(":")[0] for r in train_set)
    print(f"\n数据集已输出至 {OUT_DIR}")
    print(f"  train.jsonl        : {len(train_set)} 条")
    print(f"  val.jsonl          : {len(val_set)} 条（整篇文档隔离，{len(val_srcs)} 个来源）")
    print(f"  eval_prompts.jsonl : {len(eval_suite)} 道固定评测考题")
    print(f"  训练集来源分布     : {dict(srcs)}")
    print(f"  训练集语法分布     : {dict(kinds.most_common())}")


if __name__ == "__main__":
    main()
