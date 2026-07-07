# records 目录规则

`records/` 承载结论、依据和影响：[decision-log.md](./decision-log.md) 是已锁定决策索引，`decision-notes/` 承载重要决策的推理过程和备选方案，[source-index.md](./source-index.md) 是外部来源索引和复查入口。归类注册见 [documentation-model.md](../documentation-model.md)。

## 更新规则

- 产品、架构、接口或合规结论先写到对应主题文档。
- 难以逆转、以后会被追问原因、且当时有真实备选方案的决定，写一份 decision note。
- `decision-log.md` 承载最终结论，并链接对应 decision note。
- 未拍板的问题留在对应主题文档或设计文档；不要混进 decision note。
- 外部资料、竞品调研、供应商文档和实测结果先写入 `source-index.md`。
- 如果外部来源影响了一个已锁定决定，把关键依据摘要写入对应 decision note，并在 `source-index.md` 的“用于”字段链接该 decision note。
- `source-index.md` 不保存最终结论，不写聊天式研究过程。
- decision-log 条目引用契约规范值时链接对应契约章节，不复述数字；追加记录一旦复述数字，规范值变化时会静默过时。

## 编号规则

- decision-log 的 `Dnnn` 序列和 `decision-notes/` 的四位文件编号是两个相互独立的序列。
- 两个序列的下一个编号都是现存最大编号加一；编号缺口永久保留，不复用、不重排。
- 写新 note 时复制 [_template.md](decision-notes/_template.md)：

```text
0001-repo-structure.md
0003-initial-platform-and-auth.md
```
