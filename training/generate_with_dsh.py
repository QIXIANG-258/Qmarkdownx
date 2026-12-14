#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Qmarkdownx-FIM Step 1b: 调用本机 dsh（百度千帆 DeepSeek4.1flash-1017）批量合成高质量多样化 Markdown 语料
特点：
  - 支持断点续跑（已生成的主题自动跳过）
  - 兼顾「完整高质量 Markdown 场景文档」+「精准 FIM 语法难例对」
  - 并发可控（默认 3 路并发），每篇独立原子落盘到 training/raw_synth/

用法：
    python -X utf8 training/generate_with_dsh.py --docs 48 --fim-batches 12 --workers 3
"""
from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE / "raw_synth"
WEB_PATCH = Path(os.path.expanduser(r"~\.dsh\profiles\web\cordis.patch.yml"))
BAIDU_PATCH = HERE / "dsh_baidu_patch.yml"

# 48 个覆盖真实学生、开发者与写作者高频场景的 Markdown 主题（中英混排、表格、公式、YAML、代码、任务清单）
DOC_TOPICS = [
    ("01_yaml_blog", "写一篇带完整 YAML Front-Matter（title/date/tags/author/summary）的中文技术博客，主题是《前端静态站点缓存与 CSP 安全头避坑指南》，包含表格、代码块和引用提示。"),
    ("02_gis_crs", "写一篇 GIS 学习笔记《WGS84、GCJ-02 与投影坐标系一文搞懂》，包含 Markdown 对比表格、常见踩坑列表、Python 代码块和要点引用。"),
    ("03_ml_lora", "写一篇深度学习笔记《LoRA 与 QLoRA 微调原理速查》，包含 LaTeX 行内与块级公式（低秩分解 ΔW = BA）、超参数对比表格和 PyTorch 代码片段。"),
    ("04_fim_intro", "写一篇中文技术文档《代码与写作补全中的 FIM（Fill-in-the-Middle）训练方法》，包含 PSM 格式示例、Loss Masking 公式推导与实现要点列表。"),
    ("05_campus_food", "写一篇轻松真实的大学生校园生活攻略《大学城周边宝藏小店与避雷清单》，包含人均/距离/必点菜 GFM 表格、分类列表和实用建议引用块。"),
    ("06_python_async", "写一篇 Python 实用教程《asyncio 并发请求与限流最佳实践》，包含多段 Python 代码块、同步与异步耗时对比表、常见错误排查清单。"),
    ("07_git_workflow", "写一篇团队协作手册《Git 日常分支管理与 rebase 救场命令》，包含常用命令速查表格、bash 代码块、注意事项引用与任务清单。"),
    ("08_linear_algebra", "写一篇考研/本科数学复习笔记《特征值、特征向量与奇异值分解 SVD》，包含清晰的 LaTeX 行内与独立块级公式、性质对照表与例题步骤。"),
    ("09_prob_stats", "写一篇概率统计笔记《贝叶斯定理、最大似然估计与交叉熵》，包含完整 LaTeX 公式推导、分布参数表格和直觉解释引用。"),
    ("10_ts_generics", "写一篇 TypeScript 进阶笔记《泛型约束、工具类型与类型收窄实战》，包含 TypeScript 代码块、内置 Utility Types 对比表格与避坑提示。"),
    ("11_css_layout", "写一篇前端排版笔记《CSS Grid 与 Flexbox 实战速查手册》，包含 CSS 代码块、属性对照表、响应式断点建议与引用块。"),
    ("12_linux_ops", "写一篇运维笔记《Linux 进程排查、端口占用与 systemd 服务配置》，包含 bash 命令块、参数速查表、上线前检查任务清单。"),
    ("13_sql_tuning", "写一篇数据库笔记《SQL 索引设计、EXPLAIN 分析与慢查询优化》，包含 SQL 代码块、索引失效场景对比表格与排查步骤列表。"),
    ("14_docker_compose", "写一篇容器化笔记《Dockerfile 多阶段构建与镜像瘦身实践》，包含 Dockerfile/YAML 代码块、基础镜像体积对比表格与安全检查清单。"),
    ("15_vite_perf", "写一篇前端工程化文档《Vite 按需懒加载与分包优化实录》，包含 vite.config.ts 代码块、优化前后首屏体积对比表与结论总结。"),
    ("16_photo_raw", "写一篇摄影后期笔记《RAW 格式曝光宽容度、直方图与色彩管理》，包含参数对比表格、不同光线拍摄清单和器材体验引用。"),
    ("17_lens_guide", "写一篇摄影器材选购笔记《35mm、50mm 与 85mm 定焦镜头视角与人像对比》，包含焦段参数表格、适用场景列表和新手选购建议。"),
    ("18_book_notes", "写一篇带 YAML 头部属性的中文读书笔记《深度工作与专注写作方法摘录》，包含多段引用块、行动项任务清单与章节小结。"),
    ("19_paper_read", "写一篇论文精读笔记《Attention Is All You Need 核心要点拆解》，包含缩放点积注意力 LaTeX 块级公式、复杂度对比表与关键启示。"),
    ("20_regex_cheat", "写一篇实用速查文档《正则表达式高频模式与中文匹配技巧》，包含完整符号速查表、Python/JS 代码示例与性能回溯避坑提示。"),
    ("21_network_http", "写一篇计网笔记《HTTP/1.1、HTTP/2 与 HTTP/3 核心演进对比》，包含协议特性对比表格、握手流程列表和抓包命令块。"),
    ("22_cf_workers", "写一篇云原生笔记《Cloudflare Workers + R2 搭建零费用个人静态站群》，包含 wrangler.jsonc JSON 代码块、免费额度表和缓存规则清单。"),
    ("23_tauri_rust", "写一篇跨平台开发笔记《从 Electron 到 Tauri 2：轻量桌面应用打包对比》，包含体积/内存对比表格、Rust 命令片段与配置说明。"),
    ("24_katex_guide", "写一篇 Markdown 数学排版手册《KaTeX 常用希腊字母、矩阵与分段函数语法大全》，包含大量 LaTeX 行内/块级公式示例与符号速查表。"),
    ("25_gfm_tables", "写一篇 Markdown 进阶排版指南《如何用表格、脚注、引用与代码块写出清爽的技术文档》，包含各种对齐表格、嵌套列表和正反例对比。"),
    ("26_weekly_log", "写一篇开发周报《独立开源项目开发周志 #12》，带 YAML 头部、本周已完成/待办任务清单（`- [x]` / `- [ ]`）、性能指标变化表与下周规划。"),
    ("27_api_design", "写一篇接口设计文档《RESTful API 错误码规范与分页响应约定》，包含 JSON 请求/响应代码块、HTTP 状态码表格与设计原则列表。"),
    ("28_webgpu_intro", "写一篇浏览器 AI 笔记《WebGPU 与 ONNX Runtime 在浏览器中运行微型语言模型》，包含量化格式（FP16/INT8/INT4）对比表、JS 调用片段与硬件门槛说明。"),
    ("29_algo_dp", "写一篇算法笔记《动态规划状态转移方程设计套路：背包与最长公共子序列》，包含递推 LaTeX 公式、时空复杂度表格和 Python 代码块。"),
    ("30_algo_graph", "写一篇算法笔记《Dijkstra、Bellman-Ford 与 Floyd 最短路算法对比》，包含复杂度对比表、LaTeX 松弛公式与代码模板。"),
    ("31_remote_sensing", "写一篇遥感入门笔记《NDVI 植被指数计算与 Sentinel-2 常用波段组合》，包含波段波长表格、NDVI 块级 LaTeX 公式与 Python rasterio 代码片段。"),
    ("32_qgis_tips", "写一篇 QGIS 实战技巧《批量裁剪栅格、矢量拓扑检查与高清专题图导出》，包含操作步骤有序列表、常见报错对照表与效率快捷键。"),
    ("33_study_plan", "写一篇大学学期规划笔记《大三上学期学习、科研与实习平衡复盘》，包含时间分配表格、复盘引用块和可执行待办任务清单。"),
    ("34_resume_tips", "写一篇求职攻略《计算机与 GIS 方向实习简历撰写避坑指南》，包含 STAR 法则改写前后对比表格、项目亮点模板与投递清单。"),
    ("35_audio_dsp", "写一篇音频信号处理笔记《FFT 频谱分析、采样率与 Web Audio API 实时可视化》，包含离散傅里叶变换 LaTeX 公式、参数表格和 JS 代码片段。"),
    ("36_security_web", "写一篇前端安全笔记《XSS、CSRF 与 Content-Security-Policy 实战防御》，包含 CSP 指令速查表格、攻击与防御对照表和配置示例。"),
    ("37_readme_en", "Write a crisp, idiomatic English open-source README.md for a lightweight CLI markdown linter tool, including YAML badges/metadata, installation bash block, CLI flags table, config JSON block, and contributing checklist."),
    ("38_sdk_en", "Write an English developer documentation page `Plugin SDK Reference` in Markdown with TypeScript interfaces, lifecycle hook table, code examples, callout blockquotes, and troubleshooting FAQ."),
    ("39_changelog_en", "Write a structured English `CHANGELOG.md` and release guide following Keep a Changelog format, with version comparison table, migration bash snippets, and upgrade checklist."),
    ("40_architecture_cn", "写一篇软件架构笔记《微内核架构（Microkernel）与插件生命周期设计实践》，包含核心与插件职责对照表、TypeScript 接口代码块和设计权衡列表。"),
    ("41_color_theory", "写一篇设计笔记《网页暗色模式配色、对比度 WCAG 标准与纸感主题设计》，包含 CSS 变量代码块、明暗对比度公式与色板表格。"),
    ("42_markdown_img", "写一篇实用教程《Markdown 图片防裂图完全指南：本地相对路径、WebP 压缩与对象存储图床》，包含四种方案优缺点对比表、配置步骤与避坑提示。"),
    ("43_shell_ps", "写一篇 Windows 开发笔记《PowerShell 5.1 常用自动化命令与编码避坑》，包含 PowerShell 与 Bash 命令对照表格、脚本代码块和编码注意点。"),
    ("44_meeting_note", "写一篇清晰简洁的产品评审会议纪要（带 YAML Front-Matter），包含参会决议表格、风险评估、负责人待办任务清单（`- [ ]`）与时间线。"),
    ("45_physics_opt", "写一篇光学基础笔记《镜头焦距、景深与超焦距计算公式推导》，包含超焦距与弥散圆 LaTeX 公式、不同光圈景深对比表与实拍口诀。"),
    ("46_eval_llm", "写一篇大模型评测笔记《如何构建小模型微调的自动化评测集与过拟合监控》，包含训练/验证 Loss 异常诊断表、评测指标公式与脚本片段。"),
    ("47_travel_chengdu", "写一篇轻松真实的周末漫游手账《成都及温江周边半日散步与扫街路线记录》，包含路线距离/耗时/亮点表格、交通贴士与装备清单。"),
    ("48_faq_trouble", "写一篇高频排错文档《前端与 Node.js 开发环境 10 个经典报错速查手册》，包含错误症状与解决步骤表格、命令行代码块和自检任务清单。"),
]

FIM_BATCH_THEMES = [
    "Markdown GFM 表格表头补分隔行、单元格内容填空与表格续行",
    "LaTeX 行内公式 $...$ 与块级公式 $$...$$ 的数学符号、分式、求和与闭合填空",
    "YAML Front-Matter 头部字段补全（title/date/tags/author/category/summary）与闭合 ---",
    "代码块围栏语言标注（python/ts/bash/json/sql/css）与围栏闭合 ``` 补全",
    "中文技术笔记与博客中的标题补全、引用提示块续写、列表与任务清单 - [ ] 续写",
    "Markdown 链接 [文字](url)、行内代码 `code`、加粗 **text** 与中英文混排句中填空",
    "英文开源项目 README、API 文档、Changelog 中的表格与代码说明 FIM 填空",
    "GIS 制图、机器学习微调与前端工程化笔记中的专业术语与参数表格填空",
]


def call_dsh(prompt: str, timeout: int = 120) -> str:
    cmd = [
        "dsh.cmd",
        "--profile",
        "headless",
        "--patch",
        str(WEB_PATCH),
        "--patch",
        str(BAIDU_PATCH),
        "-",
    ]
    p = subprocess.run(
        cmd,
        input=prompt.encode("utf-8"),
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
    )
    if p.returncode != 0:
        err = p.stderr.decode("utf-8", "replace").strip()
        raise RuntimeError(f"dsh rc={p.returncode}: {err[:300]}")
    out = p.stdout.decode("utf-8", "replace").strip()
    # 剥离可能外包的一层 ```markdown ... ```
    m = re.match(r"^```(?:markdown|md)?\s*\n([\s\S]*?)\n```\s*$", out)
    if m:
        out = m.group(1).strip()
    return out


def gen_one_doc(slug: str, instruction: str) -> tuple[str, bool, str]:
    out_path = OUT_DIR / f"dsh__{slug}.md"
    if out_path.is_file() and out_path.stat().st_size > 400:
        return slug, True, "cached"

    prompt = (
        "你是一位极其注重排版规范的技术写作者。请严格按以下要求输出一篇完整的纯 Markdown 文档：\n"
        f"主题要求：{instruction}\n\n"
        "硬性规范：\n"
        "1. 只输出 Markdown 文档正文，不要任何开场白、结束语或外层 ```markdown 包裹。\n"
        "2. 篇幅控制在 700–1500 字，结构紧凑真实，禁止空话水字数。\n"
        "3. 禁止滥用花哨 emoji，保持清爽克制的编辑排版风格。\n"
        "4. 所有 Markdown 表格、代码块围栏、LaTeX 公式必须语法严格合法且完整闭合。\n"
    )
    try:
        md = call_dsh(prompt, timeout=150)
        if len(md) < 300 or md.count("\n") < 8:
            return slug, False, f"too short ({len(md)} chars)"
        out_path.write_bytes((md.replace("\r\n", "\n") + "\n").encode("utf-8"))
        return slug, True, f"{len(md)} chars"
    except Exception as e:
        return slug, False, str(e)[:180]


def gen_one_fim_batch(idx: int, theme: str) -> tuple[int, list[dict], str]:
    prompt = (
        f"请为 Markdown FIM（Fill-in-the-Middle）语法补全模型生成 15 条高质量训练样本，聚焦场景：{theme}。\n\n"
        "严格输出一个 JSON 数组（不要任何 Markdown 代码块包裹或多余解释），每个元素包含 4 个字符串字段：\n"
        '- "prefix": 光标前的上文（40–240 字符，保留真实换行 \\n）\n'
        '- "suffix": 光标后的下文（0–140 字符，可为空字符串或真实后续内容）\n'
        '- "middle": 光标处最自然、精炼、语法准确的补全文本（3–70 字符，不能重复 prefix 结尾或 suffix 开头！）\n'
        '- "kind": 英文类别名（如 table_sep / table_cell / math_inline / math_block / code_close / heading / list_item / frontmatter / link_url / prose）\n'
        "要求：每条样本的 prefix + middle + suffix 拼起来必须是一段严格合法、自然通顺的 Markdown！"
    )
    try:
        raw = call_dsh(prompt, timeout=150)
        # 提取 JSON 数组
        m = re.search(r"\[[\s\S]*\]", raw)
        if not m:
            return idx, [], "no JSON array found"
        arr = json.loads(m.group(0))
        valid = []
        for item in arr:
            if isinstance(item, dict) and item.get("prefix") and item.get("middle"):
                mid = str(item["middle"])
                if 1 <= len(mid) <= 140:
                    valid.append({
                        "prefix": str(item["prefix"]),
                        "suffix": str(item.get("suffix", "")),
                        "middle": mid,
                        "kind": str(item.get("kind", "synth_fim")),
                    })
        return idx, valid, f"{len(valid)} pairs"
    except Exception as e:
        return idx, [], str(e)[:180]


def main():
    ap = argparse.ArgumentParser(description="Synthesize Markdown FIM corpus via dsh DeepSeek4.1flash-1017")
    ap.add_argument("--docs", type=int, default=24, help="要生成的完整场景 Markdown 文档数（最多 48）")
    ap.add_argument("--fim-batches", type=int, default=8, help="要生成的专项 FIM 样本批次（每批 ~15 条）")
    ap.add_argument("--workers", type=int, default=3, help="并发数（默认 3）")
    args = ap.parse_args()

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not WEB_PATCH.is_file():
        print(f"找不到 dsh web 配置文件：{WEB_PATCH}", file=sys.stderr)
        sys.exit(1)

    topics = DOC_TOPICS[: max(0, min(args.docs, len(DOC_TOPICS)))]
    print(f"== [1/2] 使用 dsh (DeepSeek4.1flash-1017) 合成 {len(topics)} 篇多样化 Markdown 场景文档 ==")
    t0 = time.time()
    ok_docs = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(gen_one_doc, slug, inst) for slug, inst in topics]
        for fut in concurrent.futures.as_completed(futs):
            slug, ok, info = fut.result()
            if ok:
                ok_docs += 1
            print(f"  [{'OK' if ok else 'ERR'}] {slug:<22} {info}", flush=True)

    print(f"\n== [2/2] 合成 {args.fim_batches} 批专项 FIM 难例对 ==")
    fim_path = OUT_DIR / "fim_pairs.jsonl"
    existing_pairs = 0
    if fim_path.is_file():
        existing_pairs = sum(1 for l in fim_path.read_text(encoding="utf-8", errors="replace").splitlines() if l.strip())

    new_pairs = 0
    if args.fim_batches > 0:
        batches = [(i, FIM_BATCH_THEMES[i % len(FIM_BATCH_THEMES)]) for i in range(args.fim_batches)]
        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
            futs = [ex.submit(gen_one_fim_batch, i, th) for i, th in batches]
            with fim_path.open("a", encoding="utf-8", newline="\n") as fw:
                for fut in concurrent.futures.as_completed(futs):
                    idx, rows, info = fut.result()
                    for r in rows:
                        fw.write(json.dumps(r, ensure_ascii=False) + "\n")
                    new_pairs += len(rows)
                    print(f"  [batch {idx+1:>2}] {info}", flush=True)

    elapsed = time.time() - t0
    print(f"\n完成！耗时 {elapsed:.1f}s | 文档就绪 {ok_docs}/{len(topics)} | FIM 专项对累计 {existing_pairs + new_pairs} 条 → {OUT_DIR}")


if __name__ == "__main__":
    main()
