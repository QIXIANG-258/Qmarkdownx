---
language:
  - zh
  - en
license: apache-2.0
base_model: Qwen/Qwen2.5-Coder-1.5B
base_model_relation: finetune
library_name: transformers
pipeline_tag: text-generation
tags:
  - fim
  - fill-in-the-middle
  - markdown
  - qwen2.5
  - lora
  - gguf
  - onnx
  - qmarkdownx
---

# Qmarkdownx-FIM-1.5B

**Qmarkdownx-FIM-1.5B** 是基于 [`Qwen/Qwen2.5-Coder-1.5B`](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B) 进行 **FIM（Fill-in-the-Middle，光标中间填空）** 专项 LoRA 微调的高精度 Markdown 写作补全模型，专为开源模块化 Markdown 编辑器 [**Qmarkdownx**](https://qmarkdownx.qxtime.dev/)（[GitHub](https://github.com/QIXIANG-258/Qmarkdownx)）的 **Windows 桌面端内置 GPU 推理引擎** 与 **本机 Ollama** 打造。

相比同系列极速轻量版 [`Qmarkdownx-FIM-0.5B`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B)，**1.5B** 在保留精准停笔与 0 死循环的基础上，大幅提升了中英技术语义理解、YAML Front-Matter 规范化、快捷键/表格单元格含义推断与自然段落续写质量。

---

## 仓库文件与量化版本一览

| 路径 | 体积（HF 十进制） | 精度 / 格式 | 推荐场景 |
| --- | --- | --- | --- |
| [`gguf/Qmarkdownx-FIM-1.5B-Q4_K_M.gguf`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/blob/main/gguf/Qmarkdownx-FIM-1.5B-Q4_K_M.gguf) | **986 MB** | GGUF `Q4_K_M` | **Qmarkdownx 桌面端 / 本机 Ollama 高精度主力**（RTX / 核显毫秒级响应） |
| [`gguf/Qmarkdownx-FIM-1.5B-Q8_0.gguf`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/blob/main/gguf/Qmarkdownx-FIM-1.5B-Q8_0.gguf) | **1.65 GB** | GGUF `Q8_0` | 桌面端 / Ollama 近乎 100% 满血精度 |
| [`gguf/Modelfile`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/blob/main/gguf/Modelfile) | < 1 KB | Ollama 配置 | 已内置精确 FIM 停笔符，一条命令导入 |
| [`onnx/model_q4f16.onnx`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/blob/main/onnx/model_q4f16.onnx) | **1.34 GB** | ONNX 4-bit + FP16 嵌入 | ONNX Runtime / WebGPU 端侧推理归档（`inputs=59, outputs=57`） |
| [`model.safetensors`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B/blob/main/model.safetensors) | **3.09 GB** | BF16 Safetensors | 完整合并权重母版（28 层 · `hidden_size=1536`） |

> 注：未单独提供 FP32 嵌入的 `model_q4.onnx`，因 1.5B 词表层保持 FP32 时体积会超过单文件 Protobuf 2 GB 上限；`onnx/model_q4f16.onnx`（1.34 GB）兼顾单文件完整性与精度。

---

## 训练数据与方法

- **混合高纯度 Markdown FIM 语料（8,000 条）**：226 篇开源真实中英 Markdown（OI-wiki、Vite 中文文档、阮一峰周刊、Vue / KaTeX / Marked 文档等）+ `DeepSeek4.1flash-1017` 合成文档与定向光标难例 + 88 条强规则结构闭环样本；训练集 **7,591 条**、整篇文档隔离验证集 **409 条**，零特殊词元污染。
- **Target-Only Loss Masking**：严格沿用 Qwen2.5 原生 `<|fim_prefix|>{prefix}<|fim_suffix|>{suffix}<|fim_middle|>{middle}<|endoftext|>` 格式，仅对 `{middle}` 与 `<|endoftext|>` 计算交叉熵损失。
- **微调配置**：LoRA (`r=16`, `alpha=32`, 全部 7 个线性层，可训练参数 `18,464,768` / `1.182%`)，2 Epochs（476 步），`lr=2e-4` (Cosine)，`max_seq_len=768`，Google Colab A100 (`bf16`) 训练完成（最优验证 Loss `1.5041` @ Step 200）。
- **可复现训练与多量化打包笔记本**：见 [QIXIANG-258/Qmarkdownx/training](https://github.com/QIXIANG-258/Qmarkdownx/tree/main/training)。

---

## Before vs After 实测对比（节选自 30 题固定评测集）

| 场景 | 基座 1.5B 原版输出（Before） | 微调后 1.5B 输出（After） | 相比 0.5B 的提升 |
| --- | --- | --- | --- |
| **快捷键表 `Ctrl + B`** | ``加粗 \|\n\| `Ctrl + U` \| 下划线``（越界多写一行） | `加粗` | 0.5B 误答 `插入段落`，1.5B 语义精准且停笔干净 |
| **4 列表头补分隔行** | `\| --- \| --- \| --- \| --- \|\n\| name \| string...` | `\| --- \| --- \| --- \| --- \|` | 精准收口，零多余行 |
| **YAML Front-Matter** | `tags: markdown` | `tags: [markdownx, qmarkdownx]` | 标准 YAML 数组格式，贴合上下文项目名 |
| **行内/块级 LaTeX 公式** | `c^2$，其中 $a$ 和 $b$ 分别为直角边...`（写穿 `$` 展开讲题） | `c^2` / `(y_i - \hat{y}_i)^2` | 精准在公式闭合符前停笔 |
| **任务列表续写** | 一次吐出 5 条重复待办 | `完成首屏设计` | 单条贴合语义，零刷屏 |
| **中文段落续写（图片原理）** | `...无法识别图片的路径，所以 Markdown 无法识别图片的路径`（复读） | `Markdown 本身是纯文本格式，无法保存图片的路径` | 语义准确通顺，彻底消除复读 |

---

## 快速使用

### 1. Qmarkdownx Windows 桌面端（开箱即用，推荐）
1. 打开 **Qmarkdownx 桌面端** → 右上角「模块」启用 **FIM 语法补全**。
2. 点击右下角 `FIM` 状态胶囊 → 下拉菜单选择 `Qmarkdownx-FIM-1.5B (Q4_K_M · 推荐高精度)` 或 `Q8_0`。
3. 点击 **「一键下载并启动」**，自动启用本机 Vulkan GPU 加速，离线毫秒级幽灵字补全（`Tab` 采纳、`Alt+→` 逐词采纳、`Esc` 取消、`Alt+\` 手动触发）。

### 2. 本机 Ollama + 接入 Qmarkdownx Web 端
下载本仓库 `gguf/` 下的 `Qmarkdownx-FIM-1.5B-Q4_K_M.gguf` 与 `Modelfile` 至同一目录：

```bash
ollama create qmarkdownx-fim-1.5b -f Modelfile
```

启动跨域服务并在 https://qmarkdownx.qxtime.dev/editor 中切换至「Ollama」（模型名填 `qmarkdownx-fim-1.5b`）：

```powershell
$env:OLLAMA_ORIGINS="*"; ollama serve
```

### 3. Python (`transformers`) 推理示例

```python
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

repo = "QIXIANG-259/Qmarkdownx-FIM-1.5B"
tokenizer = AutoTokenizer.from_pretrained(repo)
model = AutoModelForCausalLM.from_pretrained(repo, dtype=torch.bfloat16, device_map="auto")

prefix = "| 快捷键 | 功能 |\n| --- | --- |\n| `Ctrl + S` | 保存 |\n| `Ctrl + B` | "
suffix = " |\n| `Ctrl + I` | 斜体 |"
prompt = f"<|fim_prefix|>{prefix}<|fim_suffix|>{suffix}<|fim_middle|>"

inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
out = model.generate(**inputs, max_new_tokens=48, do_sample=False, eos_token_id=tokenizer.eos_token_id)
print(tokenizer.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True))
# 输出: 加粗
```

### 4. Transformers.js（ONNX / WebGPU）

```javascript
import { AutoTokenizer, AutoModelForCausalLM } from "@huggingface/transformers";

const repo = "QIXIANG-259/Qmarkdownx-FIM-1.5B";
const tokenizer = await AutoTokenizer.from_pretrained(repo);
const model = await AutoModelForCausalLM.from_pretrained(repo, {
  dtype: "q4f16",
  device: "webgpu",
});
```

---

## 局限性与协议

- 模型定位为 **Markdown 语法闭合、LaTeX 公式、代码围栏、YAML 与中英短段写作续写**（FIM），训练序列长度上限 `768` tokens，不建议当作通用百科对话大模型使用；推理时建议将上下文窗口控制在 `Prefix 512 + Suffix 160` tokens 以内以获得最佳停笔精度。
- 遵循基座模型 [`Qwen/Qwen2.5-Coder-1.5B`](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B) 的 **Apache-2.0** 协议开源。
- 同系列极速轻量版：[`QIXIANG-259/Qmarkdownx-FIM-0.5B`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B)。
