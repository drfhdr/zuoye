# Redact 文档测试资产

本目录保存已提交的合成 Redact fixture 文档，用于本地开发和验证。文档内容按真实业务材料书写，文件正文不标注 synthetic。

## 覆盖范围

- 格式：`.txt`、`.md`、`.docx`、带文字层 `.pdf`、`.pptx`。
- 语言：英文和中文。
- 长度：short、medium、long。
- 支持格式正向资产总数：30；unsupported 资产 5 个。

## 长度和密度目标

| 长度 | PDF/DOCX 渲染目标 | PPTX 目标 | 内容形态 |
|---|---:|---:|---|
| short | 1 页 | 3 页幻灯片 | 完整业务 note，包含摘要、决策背景、流转细节和行动项。 |
| medium | 2 页 | 5 页幻灯片 | 工作 memo，包含审批、时间线、控制、决策和流转章节。 |
| long | 4-5 页 | 8 页幻灯片 | 紧凑 review packet，包含执行摘要、时间线、合同/支付分析、行动矩阵和附录流转。 |

长度档位表示业务材料深度；medium 和 long 文件应当读起来像连续业务记录，有章节推进、可读的高密度页面，不重复套页模板。

渲染页面应保持可读且内容充实。这些文件面向抽取、脱敏和同格式输出检查，形态接近真实业务材料。

## 目录结构

```text
test-assets/redact-documents/
  txt/{en,zh}/{short,medium,long}.txt
  markdown/{en,zh}/{short,medium,long}.md
  docx/{en,zh}/{short,medium,long}.docx
  pdf/{en,zh}/{short,medium,long}.pdf
  pptx/{en,zh}/{short,medium,long}.pptx
  unsupported/docx/{comments,revision,embedded-object}.docx
  unsupported/pptx/{embedded-object,chart}.pptx
```

## 预期敏感值

`manifest.json` 记录每个场景、文件路径、预期敏感值、长度目标、密度预期、格式结构和 unsupported 资产原因。新增抽取或脱敏验证时，以该文件为事实源。

测试资产包含虚构邮箱、手机号、身份引用、支付引用、地址、人物、组织、内部 case ID 和自定义敏感词。不得把它们当作真实客户、支付、供应商、凭证或生产日志数据。
