# scripts 目录规则

- 脚本负责开发、测试、打包、生成或部署编排。`scripts/` 的产品业务逻辑边界见 [invariants.md](../docs/architecture/invariants.md)。
- 生成文件必须有稳定输入来源。
- 脚本默认在仓库根目录执行；如果不是，文件内写清楚工作目录要求。
