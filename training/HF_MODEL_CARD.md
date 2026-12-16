---
language:
  - zh
  - en
license: apache-2.0
base_model: Qwen/Qwen2.5-Coder-0.5B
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

# Qmarkdownx-FIM-0.5B

**Qmarkdownx-FIM-0.5B** 是基于 [`Qwen/Qwen2.5-Coder-0.5B`](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B) 进行 **FIM（Fill-in-the-Middle，光标中间填空）** 专项 LoRA 微调的超轻量 Markdown 写作补全模型，专为开源模块化 Markdown 编辑器 [**Qmarkdownx**](https://qmarkdownx.qxtime.dev/)（[GitHub](https://github.com/QIXIANG-258/Qmarkdownx)）打造。

模型重点强化了中英混排 Markdown 写作中的**语法闭合与精准停笔能力**：GFM 表格分隔行与单元格填空、行内/块级 LaTeX 公式、代码围栏语言标注与闭合、YAML Front-Matter、列表顺延、链接补全及中文上下文衔接。

> 如需更强的中英语义理解与长段续写精度，可使用同系列高精度版：[**`QIXIANG-259/Qmarkdownx-FIM-1.5B`**](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B)。

---

## 仓库文件与量化版本一览

本仓库同时提供母版权重、本机 Ollama / 桌面端专用 GGUF，以及浏览器 / 端侧 ONNX 多档量化文件，按需取用：

| 路径 | 体积（HF 十进制） | 精度 / 格式 | 推荐场景 |
| --- | --- | --- | --- |
| [`gguf/Qmarkdownx-FIM-0.5B-Q4_K_M.gguf`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/gguf/Qmarkdownx-FIM-0.5B-Q4_K_M.gguf) | **398 MB** | GGUF `Q4_K_M` | **Qmarkdownx 桌面端 / 本机 Ollama 极速轻量主力**（几十毫秒响应） |
| [`gguf/Qmarkdownx-FIM-0.5B-Q8_0.gguf`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/gguf/Qmarkdownx-FIM-0.5B-Q8_0.gguf) | **531 MB** | GGUF `Q8_0` | 本机 Ollama / 桌面端轻量近乎无损精度 |
| [`gguf/Modelfile`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/gguf/Modelfile) | < 1 KB | Ollama 配置 | 已内置精确 FIM 停笔符，一条命令导入 |
| [`onnx/model_q4f16.onnx`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/onnx/model_q4f16.onnx) | **475 MB** | ONNX 4-bit + FP16 嵌入 | WebGPU / ONNX Runtime 轻量化推理（`inputs=51, outputs=49`） |
| [`onnx/model_q4.onnx`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/onnx/model_q4.onnx) | **770 MB** | ONNX 4-bit + FP32 嵌入 | WebGPU / WASM CPU 通用兜底 |
| [`model.safetensors`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-0.5B/blob/main/model.safetensors) | **988 MB** | BF16 Safetensors | 完整合并权重母版（24 层 · `hidden_size=896`） |

---

## 训练数据与方法

### 1. 混合高纯度 Markdown FIM 语料（8,000 条）
- **开源真实 Markdown（226 篇，~2.81 MB）**：覆盖 OI-wiki（数学 / 数据结构 / 杂项）、Vite 中文文档、阮一峰科技周刊、Vue 文档、KaTeX / Marked 官方文档与自有技术文档。
- **合成蒸馏语料（`DeepSeek4.1flash-1017`）**：47 篇多样化中英场景 Markdown 文档 + 195 条定向光标难例 FIM 补全对。
- **强规则语法闭环样本**：88 条唯一结构闭合样本（GFM 表格对齐分隔行、代码块围栏、LaTeX 公式、YAML Front-Matter、任务清单与 Callout）。
- **划分与防污染**：训练集 **7,591 条**、整篇文档隔离验证集 **409 条**（来自 14 个独立来源，零同文档泄漏），全部清洗过滤正文内 `<|fim_*|>` / `<|endoftext|>` 字面量（**0 特殊词元污染**）。

### 2. 训练策略：Target-Only Loss Masking
沿用 Qwen2.5 原生 PSM（Prefix-Suffix-Middle）格式：

```text
<|fim_prefix|>{prefix}<|fim_suffix|>{suffix}<|fim_middle|>{middle}<|endoftext|>
```

训练时将 `<|fim_prefix|>` 至 `<|fim_middle|>` 的标签全部置为 `-100`，**仅对真正需要补全的 `{middle}` 与 `<|endoftext|>` 计算交叉熵损失**，迫使模型精准学习在结构闭合处停笔，杜绝复读下文与死循环。

- **微调配置**：LoRA (`r=16`, `alpha=32`, 全部 7 个线性投影层 `q/k/v/o/gate/up/down_proj`，可训练参数 `8,798,208` / `1.750%`)，2 Epochs（422 步，有效 Batch Size 36），`lr=2e-4` (Cosine)，`max_seq_len=768`，Google Colab L4 (`bf16`) 训练完成并完整合并导出。
- **完整可复现训练与打包笔记本**：见 [QIXIANG-258/Qmarkdownx/training](https://github.com/QIXIANG-258/Qmarkdownx/tree/main/training)。

---

## Before vs After 实测对比（节选自 30 题固定评测集）

在 30 题覆盖表格、数学公式、代码围栏、YAML、中英写作的固定测试集中，原版 0.5B 基座有 20+ 题出现越界续写、复读下文或死循环；微调后几乎全部实现精准闭合与干净停笔（0 死循环、0 复读下文）：

| 场景 | 基座原版输出（Before） | 微调后输出（After） |
| --- | --- | --- |
| **4 列表头补分隔行** | `\| --- \| --- \| --- \| --- \|\n\| name \| string \| ...`（越界乱写 6 行） | `\| --- \| --- \| --- \| --- \|` |
| **表格续写新行** | `\n## Markdown\n\n...博客文章、博客文章…`（陷入死循环） | ``\| PDF \| `.pdf` \| 文档分享 \|`` |
| **代码块语言标注** | `\ndef add(a, b):\n return a + b...`（复读下文代码） | `python` |
| **代码块闭合围栏** | `` ```\n\n打开浏览器，访问 localhost 即可预览。 ``（复读下文） | `` ``` `` |
| **行内欧拉公式** | `e^{i\pi/2} = ...$。因此，$e^{ix} = i$`（算错且写穿 `$`） | `\cos x + i\sin x` |
| **块级均方误差公式** | `(y_i - \hat{y}_i)^2\n$$\n\n其中...`（重复输出 `$$`） | `(y_i - \hat{y}_i)^2` |
| **英文列表项补全** | `Support for multiple languages`（连续死循环 9 遍） | `Customizable theme and layout` |
| **GIS 坐标系句中填空** | `是先进行图层的重投影`（与后文逻辑矛盾） | `先检查两个图层是否在同一个坐标系内` |

---

## 快速使用

### 1. Qmarkdownx Windows 桌面端（内置一键下载，推荐）

打开 **Qmarkdownx Windows 桌面端** → 右上角 **「模块」** 启用 **「FIM 语法补全」** → 点击右下角 `FIM` 状态胶囊，在下拉菜单选择 `Qmarkdownx-FIM-0.5B (Q4_K_M)` 或 `Q8_0`，点击 **「一键下载并启动」** 即可自动启用 Vulkan GPU 本地离线加速（`Tab` 采纳、`Alt+→` 逐词采纳、`Esc` 取消、`Alt+\` 手动触发）。

### 2. 本机 Ollama + 接入 Qmarkdownx Web 端

下载本仓库 `gguf/` 下的 `Qmarkdownx-FIM-0.5B-Q4_K_M.gguf` 与 `Modelfile` 至同一目录：

```bash
ollama create qmarkdownx-fim -f Modelfile
```

如需从网页版 [**Qmarkdownx**](https://qmarkdownx.qxtime.dev/editor) 直连本机 Ollama，启动时放行跨域即可：

```powershell
# Windows PowerShell
$env:OLLAMA_ORIGINS="*"; ollama serve
```

打开 https://qmarkdownx.qxtime.dev/editor → 右上角 **「模块」** 开启 **「FIM 语法补全」** → 点击右下角状态胶囊切换至 **「Ollama」** 并点击 **「连通测试」** 即可使用。

### 3. Python (`transformers`) 推理示例

```python
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

repo = "QIXIANG-259/Qmarkdownx-FIM-0.5B"
tokenizer = AutoTokenizer.from_pretrained(repo)
model = AutoModelForCausalLM.from_pretrained(repo, dtype=torch.bfloat16, device_map="auto")

prefix = "| 参数名 | 类型 | 默认值 | 说明 |\n"
suffix = ""
prompt = f"<|fim_prefix|>{prefix}<|fim_suffix|>{suffix}<|fim_middle|>"

inputs = tokenizer(prompt, return_tensors="pt").to(model.device)
out = model.generate(**inputs, max_new_tokens=48, do_sample=False, eos_token_id=tokenizer.eos_token_id)
print(tokenizer.decode(out[0][inputs["input_ids"].shape[1]:], skip_special_tokens=True))
# 输出: | --- | --- | --- | --- |
```

### 4. Transformers.js（ONNX / WebGPU）

```javascript
import { AutoTokenizer, AutoModelForCausalLM } from "@huggingface/transformers";

const repo = "QIXIANG-259/Qmarkdownx-FIM-0.5B";
const tokenizer = await AutoTokenizer.from_pretrained(repo);
const model = await AutoModelForCausalLM.from_pretrained(repo, {
  dtype: "q4f16",
  device: "webgpu",
});
```

---

## 局限性与协议

- 模型体量仅 0.5B，强项在于 **Markdown 语法闭合、LaTeX 公式、代码围栏与上下文短句续写**，并非通用百科问答模型；追求更高语义精度推荐同系列 [`QIXIANG-259/Qmarkdownx-FIM-1.5B`](https://huggingface.co/QIXIANG-259/Qmarkdownx-FIM-1.5B)。
- 遵循基座模型 [`Qwen/Qwen2.5-Coder-0.5B`](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B) 的 **Apache-2.0** 协议开源。
