#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Qmarkdownx-FIM Step 1a: 收集高质量真实开源 Markdown 语料（中英混排、表格、公式、技术文档、笔记）
输出至 training/raw_real/（不进 Git 仓库，仅作为本地/Colab 训练输入）。

用法：
    python -X utf8 training/collect_real_md.py
"""
from __future__ import annotations
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT_DIR = HERE / "raw_real"
PROXY = os.environ.get("HTTP_PROXY") or os.environ.get("HTTPS_PROXY") or ""

# 精选高纯度开源 Markdown 源（均含丰富的标题/表格/代码块/公式/中英文技术写作）
GITHUB_SOURCES = [
    # (owner, repo, branch, path_prefix, max_files, label)
    ("OI-wiki", "OI-wiki", "master", "docs/math", 45, "oi-math"),
    ("OI-wiki", "OI-wiki", "master", "docs/ds", 30, "oi-ds"),
    ("OI-wiki", "OI-wiki", "master", "docs/misc", 25, "oi-misc"),
    ("vitejs", "docs-cn", "main", "guide", 35, "vite-cn"),
    ("vitejs", "docs-cn", "main", "config", 15, "vite-cfg"),
    ("ruanyf", "weekly", "master", "docs", 35, "ruanyf-weekly"),
    ("vuejs", "docs", "main", "src/guide", 30, "vue-en"),
    ("KaTeX", "KaTeX", "main", "docs", 18, "katex-docs"),
    ("markedjs", "marked", "master", "docs", 12, "marked-docs"),
]

# 本地自有公开 Markdown（零版权风险、贴近中文实用攻略与工具文档风格）
LOCAL_DIRS = [
    (HERE.parent / "docs", "local-qmx"),
    (HERE.parent, "local-qmx-root"),
    (HERE.parent.parent / "06-GIS-Proj" / "content", "local-gis"),
]


def make_opener():
    handlers = []
    if PROXY:
        handlers.append(urllib.request.ProxyHandler({"http": PROXY, "https": PROXY}))
    return urllib.request.build_opener(*handlers)


OPENER = make_opener()


def fetch_json(url: str, token: str | None = None):
    req = urllib.request.Request(url)
    req.add_header("User-Agent", "Qmarkdownx-FIM-Collector/1.0")
    req.add_header("Accept", "application/vnd.github+json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with OPENER.open(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8", "replace"))


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url)
    req.add_header("User-Agent", "Qmarkdownx-FIM-Collector/1.0")
    with OPENER.open(req, timeout=25) as r:
        return r.read().decode("utf-8", "replace")


def get_github_pat() -> str | None:
    import subprocess
    try:
        p = subprocess.run(
            ["git", "credential", "fill"],
            input=b"protocol=https\nhost=github.com\n\n",
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=10,
        )
        for line in p.stdout.decode("utf-8", "replace").splitlines():
            if line.startswith("password="):
                return line.split("=", 1)[1].strip()
    except Exception:
        pass
    return None


def is_clean_markdown(text: str) -> bool:
    if len(text) < 300 or len(text) > 45000:
        return False
    # 过滤纯 HTML 页面或极少换行文件
    if text.count("\n") < 8:
        return False
    html_tags = len(re.findall(r"<(?:div|table|tr|td|script|style)\b", text, re.I))
    if html_tags > 25:
        return False
    return True


def collect_local(seen_hashes: set[str]) -> int:
    saved = 0
    for folder, tag in LOCAL_DIRS:
        if not folder.exists():
            continue
        files = [folder / "README.md"] if tag == "local-qmx-root" else sorted(folder.glob("*.md"))
        for fp in files:
            if not fp.is_file():
                continue
            txt = fp.read_text(encoding="utf-8", errors="replace").strip()
            if not is_clean_markdown(txt):
                continue
            h = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:12]
            if h in seen_hashes:
                continue
            seen_hashes.add(h)
            out = OUT_DIR / f"{tag}__{fp.stem}__{h}.md"
            out.write_bytes((txt.replace("\r\n", "\n") + "\n").encode("utf-8"))
            saved += 1
    return saved


def collect_github_source(owner: str, repo: str, branch: str, prefix: str, limit: int, label: str, token: str | None, seen_hashes: set[str]) -> int:
    tree_url = f"https://api.github.com/repos/{owner}/{repo}/git/trees/{branch}?recursive=1"
    try:
        tree = fetch_json(tree_url, token=token)
    except Exception as e:
        print(f"  [skip] {owner}/{repo}: {e}")
        return 0

    candidates = [
        item["path"]
        for item in tree.get("tree", [])
        if item.get("type") == "blob"
        and item["path"].startswith(prefix + "/")
        and item["path"].endswith(".md")
        and 400 <= item.get("size", 0) <= 40000
    ]
    # 均匀抽样，避免只取字母表开头
    if len(candidates) > limit:
        step = max(1, len(candidates) // limit)
        candidates = candidates[::step][:limit]

    saved = 0
    for rel in candidates:
        raw_url = f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{rel}"
        try:
            txt = fetch_text(raw_url).strip()
        except Exception:
            continue
        if not is_clean_markdown(txt):
            continue
        h = hashlib.sha1(txt.encode("utf-8")).hexdigest()[:12]
        if h in seen_hashes:
            continue
        seen_hashes.add(h)
        safe_name = re.sub(r"[^\w\u4e00-\u9fff-]+", "_", Path(rel).stem)[:40]
        out = OUT_DIR / f"{label}__{safe_name}__{h}.md"
        out.write_bytes((txt.replace("\r\n", "\n") + "\n").encode("utf-8"))
        saved += 1
    print(f"  [ok] {label:<16} {saved:>3} / {len(candidates)} docs ({owner}/{repo}/{prefix})")
    time.sleep(0.2)
    return saved


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    for existing in OUT_DIR.glob("*.md"):
        seen.add(hashlib.sha1(existing.read_text(encoding="utf-8", errors="replace").strip().encode("utf-8")).hexdigest()[:12])

    print(f"开始收集真实 Markdown 语料 → {OUT_DIR}")
    n_local = collect_local(seen)
    print(f"  [ok] local            {n_local:>3} docs")

    token = get_github_pat()
    total_gh = 0
    for owner, repo, branch, prefix, limit, label in GITHUB_SOURCES:
        total_gh += collect_github_source(owner, repo, branch, prefix, limit, label, token, seen)

    total_files = len(list(OUT_DIR.glob("*.md")))
    total_kb = sum(p.stat().st_size for p in OUT_DIR.glob("*.md")) / 1024
    print(f"\n完成！raw_real/ 当前共 {total_files} 篇真实 Markdown（约 {total_kb:.1f} KB）")


if __name__ == "__main__":
    main()
