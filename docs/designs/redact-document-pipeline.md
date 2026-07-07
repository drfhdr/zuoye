# Redact 文档处理链路

Redact 文档处理链路的正式目标是返回同格式、不可逆的脱敏输出；如果无法验证安全，不返回文件。当前 runtime 状态见 [current-state.md](../current-state.md)。

## 范围

文档处理目标支持：

| 输入 | 输出 | 说明 |
|---|---|---|
| 纯文本 | 纯文本 | UTF-8 文本。 |
| Markdown | Markdown | 保持 Markdown 文本，不转换成 HTML、PDF 或纯文本。 |
| DOCX | DOCX | 仅支持可安全解析和验证的 `.docx`。 |
| 带文字层 PDF | PDF | 仅支持可提取文字层的 PDF。 |
| PPTX | PPTX | 仅支持可安全解析和验证的 `.pptx`。 |

公开契约固定使用 `mask`。API 创建请求不接受 `redaction_style`。

## 总流程

```text
input
  -> classify input type
  -> preflight structural checks
  -> extract text segments
  -> detect sensitive spans
  -> apply mask
  -> generate same-format output
  -> verify output text and metadata
  -> return output or terminal job error
```

API 在创建 job 前处理认证、10 MB 限制和 canonical create envelope 校验。JSON 请求提交文本；multipart 请求提交 `request` JSON + `file`。worker 和 `engines/redact` 负责更深的文档结构检查和输出验证。

## 内部数据模型

引擎内部至少需要三类对象：

| 对象 | 内容 |
|---|---|
| `TextSegment` | 从输入中提取的可处理文本片段，并保留回写位置。 |
| `RedactionSpan` | 需要脱敏的范围、类别、原始值和来源。 |
| `VerificationTarget` | 输出后需要检查的文本、XML、元数据或 PDF 提取内容。 |

`RedactionSpan` 的原始值用途限于当前任务内的回写和验证，不持久化到长期存储。

## 检测来源

检测来源：

- Model Redaction Engine
- `policy.enabled_categories`
- `policy.custom_terms`

Redact API 只接收 canonical policy，并允许调用方省略 policy 使用 ModeIO 默认策略。`enabled_categories` 固定控制 `email`、`phone`、`id_number` 和 `bank_card`；`custom_terms` 命中时输出类别为 `custom_term`。Adapter 或客户控制台的模板名不进入 API。

不同来源命中同一片段时，合并成一个 `RedactionSpan`。重叠片段按最长范围处理，避免部分原文残留。

## 文本

纯文本处理：

1. 按 UTF-8 字符串读取。
2. 构造单个或多个 `TextSegment`。
3. 检测敏感片段。
4. 用 `mask` 替换命中范围。
5. 验证输出字符串不包含已命中且应脱敏的原始值。

输出 MIME 使用 `text/plain`。

## Markdown

Markdown 按源文本处理。输出仍是 Markdown 字符串。

处理规则：

- 不把 Markdown 渲染成 HTML 后再处理。
- 不把 Markdown 转成 PDF 或纯文本。
- 敏感值出现在正文、标题、链接文本、URL、表格或代码片段中时，按源文本范围脱敏。
- 脱敏可能改变局部 Markdown 可读性，但不能泄露原文。

输出验证检查 Markdown 源文本本身，不只检查渲染后的结果。

输出 MIME 使用 `text/markdown`。

## DOCX

DOCX 预检查：

1. 确认文件是可打开的 ZIP 包。
2. 确认存在主要文档 XML。
3. 检查批注、修订记录和嵌入对象。
4. 检查核心属性和自定义属性是否可读取。

以下情况返回 `unsupported`：

- 文件不是有效 DOCX。
- 存在批注。
- 存在修订记录。
- 存在不支持的嵌入对象。
- XML 结构无法安全映射回写位置。

DOCX 提取范围：

- 正文文本；
- 表格文本；
- 页眉和页脚文本；
- 脚注和尾注文本，如果实现能安全处理；
- 核心元数据和可读自定义属性。

DOCX 回写规则：

- 尽量保留原有段落、表格和样式结构。
- 脱敏值写回原 XML 位置。
- 如果命中片段跨越复杂 XML 边界且无法安全回写，返回 `unsupported` 或 `failed`，不输出文件。
- 元数据中的敏感值需要清除或脱敏。

DOCX 输出验证：

- 解压输出 DOCX。
- 检查受支持 XML 文件。
- 检查核心属性和可读自定义属性。
- 确认已命中且应脱敏的原始值不存在。

## PDF

PDF 预检查：

1. 确认文件可解析。
2. 提取文本层。
3. 如果没有可提取文本，返回 `unsupported`。
4. 如果判断为扫描版、纯图片 PDF 或无文字层 PDF，返回 `unsupported`。

PDF 脱敏要求：

- 不能只在原文字上方画黑框或遮罩。
- 输出 PDF 的可提取文本不能包含已命中且应脱敏的原始值。
- PDF 元数据不能包含已命中且应脱敏的原始值。
- 版式保留失败时，安全优先于版式。

PDF 管线使用 `pypdf` 6.x 解析、提取文本、读取/写入文档信息字典并生成输出 PDF。`pypdf` 的包元数据标记 `License-Expression: BSD-3-Clause`，符合当前分支的宽松许可依赖要求。PyMuPDF 可提供真实 PDF redaction 操作，但其开源许可为 AGPL，商业使用需要商业授权；本分支不引入 PyMuPDF。当前实现从可提取文本和可读元数据重建 PDF 页面，不复制原始 page content stream；版式保留低于安全验证优先级。

PDF 输出验证：

- 从输出 PDF 重新提取文本。
- 读取可访问的文档元数据。
- 确认已命中且应脱敏的原始值不存在。

如果工具无法验证输出，任务返回 `failed` 或 `unsupported`，不返回文件。

## PPTX

PPTX 预检查：

1. 确认文件是可打开的 ZIP 包。
2. 确认存在 presentation 和 slide XML。
3. 检查备注、页眉页脚和可读属性是否可读取。
4. 检查是否包含无法安全处理的嵌入对象或复杂结构。

以下情况返回 `unsupported`：

- 文件不是有效 PPTX。
- XML 结构无法安全映射回写位置。
- 存在无法安全解析或验证的嵌入对象。

PPTX 提取范围：

- 幻灯片文本；
- 表格和形状文本；
- 演讲者备注；
- 页眉页脚文本；
- 核心元数据和可读自定义属性。

PPTX 回写规则：

- 尽量保留原有幻灯片、形状和样式结构。
- 脱敏值写回原 XML 位置。
- 如果命中片段跨越复杂 XML 边界且无法安全回写，返回 `unsupported` 或 `failed`，不输出文件。
- 元数据中的敏感值需要清除或脱敏。

PPTX 输出验证：

- 解压输出 PPTX。
- 检查受支持 XML 文件。
- 检查核心属性和可读自定义属性。
- 确认已命中且应脱敏的原始值不存在。

## mask 规则

`mask` 必须不可逆：规则见 [invariants.md](../architecture/invariants.md)，按格式的不可逆细节见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)。

mask 实现必须满足：

- 命中片段整体替换，不在输出中保留可还原的原文片段。
- 不能把原文存入隐藏文本、注释、元数据、替代文本或可恢复映射表。

具体遮盖样式（token 文案、是否按长度替换等）可随实现调整，但不得影响不可逆要求。

## 失败分类

下表把本链路的具体情况映射到 job 状态；状态值含义和状态机转换以 [api-gateway-job-flow.md](api-gateway-job-flow.md) 为准。

| 情况 | job 状态 |
|---|---|
| 输入类型不在支持范围内 | `unsupported` |
| 文档结构无法安全解析 | `unsupported` |
| DOCX 含批注、修订记录或嵌入对象 | `unsupported` |
| PDF 没有文字层 | `unsupported` |
| PPTX 结构无法安全解析或验证 | `unsupported` |
| 处理过程中发生系统错误 | `failed` |
| 输出后验证发现原文泄漏 | `failed` |

两种状态都不返回 `output_file`。

## 验证范围

生成输出后必须验证：

- 文本和 Markdown：输出文本中不能包含已命中且应脱敏的原始值。
- DOCX：解压后的受支持 XML、文档文本、核心元数据和可读自定义属性中不能包含已命中且应脱敏的原始值。
- PDF：可提取文本和元数据中不能包含已命中且应脱敏的原始值。
- PPTX：解压后的受支持 XML、幻灯片文本、备注文本、核心元数据和可读自定义属性中不能包含已命中且应脱敏的原始值。

验证时至少做两种匹配：

- 原始值精确匹配；
- 基础归一化匹配，例如忽略常见换行、连续空白和 PDF 提取产生的简单分隔差异。

验证只能证明已识别片段没有泄漏，不能证明所有未知敏感内容都已识别。产品文档和测试说明不能把 `redaction_count` 解释成完整 PII 数量。

## 测试样本

已提交的支持格式 fixture 位于 `../../test-assets/redact-documents/`。该目录包含 `.txt`、Markdown、DOCX、带文字层 PDF 和 PPTX，每种格式都有英文/中文 short、medium、long 三档业务文档。长度层级代表连续业务材料的深度，不是复制段落后的页数；`manifest.json` 列出每个场景的 expected sensitive values、length targets 和 density expectations，用于抽取、脱敏、规模分层和验证检查。

已提交 fixture 覆盖：

- 纯文本：邮箱、手机号、自定义词条。
- Markdown：标题、表格、链接、代码块中的敏感值。
- DOCX：正文、表格、页眉页脚、元数据。
- PDF：带文字层的单页和多页 PDF。
- PPTX：幻灯片正文、表格、备注、元数据。

需要按实现进度另行补充的 failure/unsupported 样本：

- DOCX unsupported：批注、修订记录、嵌入对象。
- PDF unsupported：扫描版、纯图片、无文字层；当前提交包含 `pdf/unsupported/no-text.pdf`。
- 验证失败样本：输出后仍可提取原始敏感值。

测试样本不得包含真实客户数据。

## 相关文档

- [redact.md](../product/redact.md)
- [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)
- [data-handling.md](../security-compliance/data-handling.md)
- [redact-api.md](../contracts/redact-api.md)
- [api-gateway-job-flow.md](./api-gateway-job-flow.md)
