# Qmarkdownx-FIM-0.5B 训练与微调指南

本目录包含 **Qmarkdownx 专属 Markdown 补全小模型（FIM，Fill-in-the-Middle）** 的语料采集、蒸馏合成、样本切分脚本，以及可直接在 Google Colab 上一键运行的 LoRA 微调与导出笔记本。

[![Train In Colab](https://colab.research.google.com/assets/colab-badge.svg)](https://colab.research.google.com/github/QIXIANG-258/Qmarkdownx/blob/main/training/qmarkdownx_fim_colab.ipynb)
&nbsp;
[![Quantize Pack In Colab](https://img.shields.io/badge/Colab-一键多量化打包_(GGUF_+_ONNX)-F9AB00?logo=googlecolab)](https://colab.research.google.com/github/QIXIANG-258/Qmarkdownx/blob/main/training/qmarkdownx_quantize_pack.ipynb)

---

## 目录结构

| 文件 | 作用 |
| --- | --- |
| `collect_real_md.py` | 拉取高质量开源中/英 Markdown（OI-wiki、Vite 中文文档、阮一峰周刊、Vue 文档、KaTeX/Marked 等）与本地 Markdown 文档，输出至 `raw_real/`（gitignored） |
| `generate_with_dsh.py` | 通过本地 `dsh` 调用百度千帆 `DeepSeek4.1flash-1017` 断点续传式合成多样化场景文档与定向 FIM 补全对，输出至 `raw_synth/`（gitignored） |
| `dsh_baidu_patch.yml` | 无密钥配置叠加层：启用 `dsh` 本地凭据服务并路由至 `baidu / deepseek-v4.1-flash-1017`（`reasoningEffort: low`） |
| `build_fim_dataset.py` | 按 Markdown 语法结构（标题、表格、围栏代码、LaTeX、任务列表、引用、链接、图片、中文句中续写等）切分 Qwen2.5 FIM 训练/验证集，并生成 30 题固定评测集 |
| `data/eval_prompts.jsonl` | 30 题固定 Markdown FIM 评测基准（入库保留，用于 Before vs After 同屏对比） |
| `qmarkdownx_fim_colab.ipynb` | Google Colab 端到端训练笔记本（T4 / L4 / A100 自适配、Target-Only Loss Masking、LoRA 微调、30 题对比、ONNX / GGUF 导出） |
| `qmarkdownx_quantize_pack.ipynb` | 一键多量化打包笔记本（无需重训，直接拉取 HF 母版打包 `Q4_K_M.gguf`、`Q8_0.gguf`、`Modelfile` 与小体积 `model_q4f16.onnx` 并补传回 HF） |
| `HF_MODEL_CARD.md` | 0.5B Hugging Face 开源模型卡片（对应 `QIXIANG-259/Qmarkdownx-FIM-0.5B`） |
| `HF_MODEL_CARD_1.5B.md` | 1.5B Hugging Face 开源模型卡片（对应 `QIXIANG-259/Qmarkdownx-FIM-1.5B`） |

---

## 本地重新构造语料（可选）

```powershell
# 1. 拉取开源真实 Markdown（约 200+ 篇）
python -X utf8 training/collect_real_md.py

# 2. 使用 dsh (DeepSeek4.1flash-1017) 合成场景文档与定向 FIM 补全对（支持断点续传）
python -X utf8 training/generate_with_dsh.py --docs 48 --fim-batches 16 --workers 4

# 3. 切分结构化 FIM 数据集（输出 data/train.jsonl、data/val.jsonl、data/eval_prompts.jsonl）
python -X utf8 training/build_fim_dataset.py --target 8000
```

> 说明：`raw_real/`、`raw_synth/`、`data/train.jsonl`、`data/val.jsonl` 均已加入 `.gitignore`，避免大体积语料污染主仓库。

---

## 在 Google Colab 开始微调

1. 点击上方 **Open in Colab** 按钮打开 `qmarkdownx_fim_colab.ipynb`。
2. 右上角「代码执行程序 → 更改运行时类型」选择任意 **GPU（免费 T4 / L4 / A100）**。
3. 依次运行 Cell 1–6：
   - **Cell 1**：检测 GPU 精度（L4/A100 自动 `bf16`，T4 自动 `fp16`）并安装依赖（可选挂载 Google Drive 持久化保存权重）。
   - **Cell 2**：上传本地 `training/data/` 下的 `train.jsonl` 与 `val.jsonl`（或直接上传打包好的 `data.zip`）；`eval_prompts.jsonl` 可自动从本仓库拉取。
   - **Cell 3**：加载 `Qwen/Qwen2.5-Coder-0.5B` 基座并跑微调前 30 题 Baseline。
   - **Cell 4**：执行 Target-Only Loss Masking 的 LoRA FIM 微调（免费 T4 约 12–20 分钟，L4 约 6–10 分钟）。
   - **Cell 5**：同屏对比微调前后 30 题结果，并支持自定义光标前后文实时试玩。
   - **Cell 6**：合并 LoRA 权重，按需导出 **ONNX 4-bit** 或 **GGUF**，亦可一键推送至个人 Hugging Face 仓库（如 `QIXIANG-259/Qmarkdownx-FIM-0.5B` 或 `QIXIANG-259/Qmarkdownx-FIM-1.5B`）。

---

## Colab 依赖兼容与排错记录

| 现象 / 报错 | 根因 | 已内置修复方案 |
| --- | --- | --- |
| `TypeError: TrainingArguments.__init__() got an unexpected keyword argument 'group_by_length'` | Colab 升级至 `transformers 5.27+` 后移除了旧布尔参数 `group_by_length=True`，改为统一采样策略参数 `train_sampling_strategy="group_by_length"`。 | `qmarkdownx_fim_colab.ipynb` Cell 4 已通过 `inspect.signature(TrainingArguments.__init__)` 自动适配 `transformers 5.x` 与 `4.x`（同时兼容 `eval_strategy` / `evaluation_strategy`）。 |
| `RuntimeError: operator torchvision::nms does not exist`（ONNX 导出阶段） | Colab 预装的 `diffusers` / `torchvision` 与升级后的 `optimum[onnxruntime]` 版本冲突。 | 导出前先卸载 `diffusers torchvision torchaudio` 并在独立子进程运行 `optimum-cli`。 |
| 1.5B+ 模型导出中间 FP16 ONNX 时触发 Protobuf 2 GB 单文件上限 | 1.5B 模型 FP16 权重约 ~3 GB，超过 ONNX 单文件 2 GB 限制。 | `qmarkdownx_quantize_pack.ipynb` Cell 3 中间 FP16 步骤已改为 `save_as_external_data=True`，随后再量化为单文件 `model_q4f16.onnx`（~1.1 GB）；GGUF 文件名亦自动随 `hf_repo_id` 生成（如 `Qmarkdownx-FIM-1.5B-Q4_K_M.gguf`）。 |
| `AttributeError: 'list' object has no attribute 'keys'`（`transformers 5.x` 导出的分词器在 4.x / optimum 报错） | `transformers 5.x` 保存的 `extra_special_tokens` 格式变更。 | 合并权重时直接从上游基座复制标准 `tokenizer.json` / `tokenizer_config.json` / `vocab.json` / `merges.txt`，保证 4.x / 5.x / llama.cpp 全兼容。 |
