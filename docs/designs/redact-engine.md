# Redact 引擎方案

引擎当前原样返回输入。本页确定真实脱敏的策略模型：类别的语义定义与集合演进、每个类别的检测机制、命中合并规则、模型选型与自托管约束，以及对契约和实现拆分的影响。

## 范围

覆盖范围：

- 类别的语义定义、集合从四类到七类的演进路径；
- 类别到检测机制的派工与命中合并规则；
- 模型路线选型、自托管与合规约束；
- 商业形状对引擎的输入约束；
- 契约影响与实现拆分。

外部边界：

- 文档格式的抽取、mask 回写与失败分类见 [redact-document-pipeline.md](./redact-document-pipeline.md)；
- 输出不可逆与安全底线见 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)；
- 计价数值、免费额度与扣费机制归计费方案；
- 策略模板的产品化（保存、管理界面）按 D010 单独设计。

## 事实源

- 类别枚举、policy 词表与错误形状以 `../../packages/contracts/openapi.yaml` 和 `../../packages/contracts/schemas/internal/` 为准（D009、D030）。
- 实现状态以 [current-state.md](../current-state.md) 为准。
- 模型供应商与数据出境约束见 [model-provider-policy.md](../security-compliance/model-provider-policy.md)。
- 外部调研依据见 [source-index.md](../records/source-index.md) 的 S014、S015。

## 设计

### 分层

- 契约层承诺检测什么：类别按含义定义，不绑定检测技术；policy 词表保持 `enabled_categories` 加 `custom_terms`。
- 编排层决定谁来检测：类别到检测器的派工表是引擎内部配置，可随版本演进，契约无感。
- 检测器层执行检测：规则包、中文 NER、生成式抽取，互相独立可插拔。

检测器统一接口：输入为文本段与生效策略，输出为 span 列表——字符级起止偏移、类别、命中原文、来源标记。三类检测器遵守同一输出形状；生成式检测器必须先经引文回贴得到精确偏移，不允许直接产出改写后的文本。文档回写层只消费 span，与检测机制解耦。接口签名、合并口径与关键机制见「实现设计」。

### 类别评审与集合演进

| 类别 | 含义定义 | v1 检测机制 |
|---|---|---|
| `email` | 电子邮箱地址 | 规则 |
| `phone` | 中国大陆手机号与常见固话形式 | 规则 |
| `id_number` | 中国居民身份证号 | 规则 + GB 11643 校验位 |
| `bank_card` | 银行卡号 | 规则 + Luhn 校验 |
| `person_name`（扩展） | 中文人名 | 供应商 LLM 抽取 |
| `address`（扩展） | 到楼栋门牌粒度的地址表述 | 供应商 LLM 抽取 |
| `org`（扩展） | 企业、机构与组织名称 | 供应商 LLM 抽取 |
| `custom_term` | 调用方自定义词条的命中标记 | 精确匹配 |

现有四类恰好都是模式可判定的；三个语义类别的加入使集合覆盖中文文档中最常见的敏感实体。集合扩展的决定见 decision-log 的 D038；契约枚举、五个内部 schema、产品与设计文档已随语义类别实现卡按 [change-routing.md](../change-routing.md)「内置脱敏类别集合」行同步，D009 已标记由 D038 调整。

### 检测与合并

- 规则检测器：正则加校验算法，无外部依赖，CPU 执行。
- 语义检测器：经模型供应商适配层调用境内供应商的对话模型，初期为 DeepSeek 旗舰对话模型，模型号钉在实现配置；提示词要求输出带原文引文的结构化命中，引擎按引文回贴出字符偏移。取舍原则：脱敏产品漏检代价高于多遮，提示词与过滤偏向召回。
- 语义类别实现卡的验收必须包含固定样本集的召回验证，地址样本必须覆盖到门牌粒度；不达标时先调整提示词，仍不达标则对应类别降出集合，并同步本页与 D038。
- 自定义词条精确匹配的优先级最高，表达调用方显式意图。
- 命中合并沿用 [redact-document-pipeline.md](./redact-document-pipeline.md) 的规则：重叠片段合并为最长范围；同片段多来源命中时内部保留全部类别标签，对外 `detected_categories` 聚合为种类集合。

### 模型路线

- v1 语义三类经境内供应商 DeepSeek 实现（`MODEL_PROVIDER_BASE_URL` 与 `MODEL_PROVIDER_API_KEY` 已在环境契约中，见 [env-config.md](./env-config.md)）：初期选用旗舰对话模型换取最高抽取质量，效果与成本稳定后再评估降配。供应商能力、现役模型与条款风险登记于 S016；其条款中的数据留存与训练使用约定必须在生产启用前审查通过。第三方模型服务的披露口径、适配边界与审计摘要按 [model-provider-policy.md](../security-compliance/model-provider-policy.md) 执行：只发送提取后的文本片段与必要策略信息，供应商响应转换为结构化命中后才进入引擎。
- 自托管开源模型是已评估的演进选项：`bert4ner-base-chinese`（NER，CPU 可推理）与 PP-UIE（生成式抽取）质量可用、成本量级见 S015；迁移触发条件是供应商调用成本超过自托管固定成本，或客户合规要求模型处理不出 ModeIO 运行环境。
- `openai/privacy-filter` 排除于当前路线：官方声明以英文为主，社区实测非拉丁文字漏检明显，无中文指标。依据见 S015。
- 已评估并否决的路线：生成式打码，即 LLM 直接输出打码后的全文。三个断点：PDF 回写需要字符坐标，全文重写无法提供；验证"未遮蔽内容逐字未变"所需的对齐机制等价于被省略的 span 机制本身；长文本的逐字保真不可靠。LLM 参与检测的形态只能是输出带原文引文的结构化命中，不是输出改写文本。

### 商业形状对引擎的约束

检测质量单档：全部内置类别对全部客户可用，免费与付费只区分额度（D038）。计价按文本字符量与文档页数两档，数值归计费方案；语义类别的供应商调用成本计入每页边际成本，由计费方案覆盖。引擎不感知计费，结算所需的页数与字符数已由 usage 记录承载。

## 实现设计

本节钉住实现卡共享的接口形状、模块布局与关键机制。实现卡引用对应小节，不在卡内重复定义。

### 模块布局

`engines/redact/` 的目标结构与各模块责任：

```text
engines/redact/
  contract.py            既有 worker-engine 接缝，保持不变
  redact.py              编排入口：管线选择、preflight、检测派工、命中合并、回写、验证、结果组装
  types.py               TextSegment、RedactionSpan 与生效策略的引擎内部形状
  masking.py             mask token 样式与命中区间替换
  verify.py              输出后验证：精确匹配加归一化匹配
  detectors/
    __init__.py          类别到检测器的派工表
    rules.py             email、phone、id_number、bank_card 规则检测器
    custom_terms.py      自定义词条精确匹配检测器
    llm.py               语义三类检测器：分段、提示词、响应解析、引文回贴
  provider/
    client.py            模型供应商 HTTP 客户端：MODEL_PROVIDER_* 配置、超时、重试、provider_trace
  pipelines/
    text.py              text 与 markdown 的提取与回写
    ooxml.py             DOCX 与 PPTX 共享的 ZIP/XML 读写与验证基建
    docx.py              DOCX preflight、提取、回写与输出验证
    pptx.py              PPTX preflight、提取、回写与输出验证
    pdf.py               PDF preflight、提取、回写与输出验证
```

### 检测器接口

```python
@dataclass(frozen=True)
class TextSegment:
    segment_id: str   # 管线内回写定位标识
    text: str

@dataclass(frozen=True)
class RedactionSpan:
    segment_id: str
    start: int        # 段内字符偏移，含
    end: int          # 段内字符偏移，不含
    category: str     # 类别评审表中的类别名
    value: str        # 命中原文，仅当次任务内用于回写与验证，不持久化
    source: str       # rule | llm | custom_term

class Detector(Protocol):
    def detect(
        self,
        segments: Sequence[TextSegment],
        enabled_categories: Sequence[str],
        custom_terms: Sequence[str],
    ) -> list[RedactionSpan]: ...
```

检测器以段列表整体为输入：规则检测器逐段执行，LLM 检测器可跨段拼批调用。span 不携带置信度：规则与精确匹配命中即确定，LLM 自报置信度不可校准；命中有效性由引文回贴保证，检测质量由召回样本集验收保证。按置信度过滤会成为静默降低召回的开关，与偏召回原则冲突。

### 编排与合并

```text
run_redaction(request)
  -> 按 input_type 选择管线
  -> pipeline.preflight        失败返回 unsupported
  -> pipeline.extract          产出 TextSegment 列表
  -> 按派工表执行启用类别对应的检测器，汇总 span
  -> merge(spans)
  -> pipeline.apply            按 span 回写生成同格式输出
  -> verify                    失败返回 failed，不返回文件
  -> 组装 completed 结果
```

合并口径：

- span 按 `segment_id` 分组，组内按 `start` 排序；
- 区间重叠时合并为覆盖两者的最长区间，类别标签取并集；
- `detected_categories` 为全部命中类别的种类并集，`redaction_count` 为合并后的区间数；
- 合并区间含多个类别时，mask token 的类别取 `custom_term` 优先，其余取类别名字典序最小。

### mask token

默认样式为 `[REDACTED:{category}]`，例如 `[REDACTED:email]`。

- 不保留原文长度，长度视为可泄露信息；
- 纯 ASCII，跨 XML 与 PDF 内容流无编码负担；
- 样式常量住 `masking.py`；样式调整不得违反 [redaction-output-rules.md](../security-compliance/redaction-output-rules.md) 的不可逆规则。

### LLM 响应契约与引文回贴

请求只携带提取后的文本与启用的语义类别，遵守 [model-provider-policy.md](../security-compliance/model-provider-policy.md) 披露口径。提示词要求模型仅返回 JSON 数组：

```json
[
  {"category": "person_name", "quote": "张三"},
  {"category": "address", "quote": "海淀区知春路 27 号 3 号楼 502"}
]
```

回贴与过滤规则：

- `quote` 必须是所在文本块的逐字连续子串；块内每处出现都生成 span，同值多处全部遮蔽；
- `quote` 在块内找不到时丢弃该命中，丢弃计数记入 `provider_trace`；
- `category` 不在启用集合内时丢弃；
- 响应不是合法 JSON 时携带纠错提示重试一次，仍失败按「状态和失败处理」的语义检测调用失败处理。

### 长文本分段

- 单次供应商调用的正文上限 4000 字符；超限的段按段落边界切块，相邻块重叠 200 字符，避免跨界实体漏检；
- 块内偏移加块起点还原为段内偏移，重叠区双命中按偏移去重；
- 上限与重叠值为引擎初始配置，调优随召回验收进行，不进契约。

### 验收套件启用

`engines/redact/tests/test_manifest_acceptance.py` 的启用路径：

- 移除模块级 skip，引入按格式的启用集合，未接入格式的用例带格式级 skip 标记；
- 文本规则引擎落地时启用 `txt` 与 `markdown`，文档管线卡各自把对应格式加入集合；
- 断言键随类别集合 fan-out 扩展 `person`、`address`、`organization`；
- PDF 文本提取的选型占位 skip 随 PDF 管线卡移除。

### 落地顺序中的安全中间态

文本规则引擎合并后 pass-through 即退役：`docx`、`pdf`、`pptx` 在对应管线接入前返回 `unsupported`，不允许以 completed 状态返回未脱敏文档。`./scripts/smoke` 与 `scripts/seed-demo` 的文档格式期望随该变化同步。

## 状态和失败处理

- 引擎失败分类沿用 [redact-document-pipeline.md](./redact-document-pipeline.md) 的失败分类。
- 语义检测调用失败（重试后仍失败）时，启用了语义类别的任务按失败处理，不静默降级：不允许"未执行人名检测但返回成功"的输出。
- 实现进度见 [current-state.md](../current-state.md)。

## 接口影响

- 当前契约的 `enabled_categories` 枚举已从四类扩展到七类，并按「内置脱敏类别集合」行同步 public OpenAPI、五个 internal schema、API 类型、engine 类型和文档。
- v1 不引入模式分档，不新增置信度或位置输出字段。
- v2 自定义指令需要 `policy.custom_instructions` 契约扩展与 `custom:` 前缀的类别命名空间，随对应实现卡先行设计契约；adapter 按 [adapter-contract.md](../contracts/adapter-contract.md) 输出规则透传。

## 实现拆分

| 阶段 | 内容 | 依赖 |
|---|---|---|
| B1 | 文本规则引擎：text/markdown 四类内置加 `custom_terms`，manifest 验收套件全绿 | 无 |
| B5 | 语义三类：供应商 LLM 检测器（适配层、引文回贴）、样本召回验证、类别集合 fan-out、D009 标记调整 | B1 |
| B2 | DOCX 管线接入检测器 | B1 |
| B3 | PDF 管线接入检测器 | B1 |
| B4 | PPTX 管线接入检测器 | B1 |
| B6 | 自定义指令：同一供应商集成的提示词扩展、契约扩展（v2） | B5 |

推荐波次：第一波 B1 加 B5，文本输入即达七类完整；第二波 B2、B3、B4 并行接入文档管线；B6 属 v2。B5 的验收包含固定样本集的召回验证，地址必须覆盖门牌粒度用例；样本集在 `test-assets` 内扩充维护。

v1 范围为 B1 到 B5。

## 相关文档

- [redact-document-pipeline.md](./redact-document-pipeline.md)
- [redaction-output-rules.md](../security-compliance/redaction-output-rules.md)
- [model-provider-policy.md](../security-compliance/model-provider-policy.md)
- [redact-api.md](../contracts/redact-api.md)
- [env-config.md](./env-config.md)
- [redact.md](../product/redact.md)
- [decision-log.md](../records/decision-log.md)
- [source-index.md](../records/source-index.md)
