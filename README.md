# Branch & Merge · Tree Workspace

让不同方案在独立分支里展开，把确认的结论合并回共享文档。

**[项目现状](versions/v0.4/V04-PROJECT-STATE.md)　·　[最新研究报告](versions/v0.4/V04-Research.md)　·　[交接与缺失材料](archive/ARCHIVE-HANDOFF.md)　·　[离线还原](archive/RESTORE.md)**

## 项目脉络

| 阶段 | 研究问题 | 资料 |
| --- | --- | --- |
| 产品设计 | 分支中的哪些结论应该写回主文档？ | [产品说明](docs/design/Space-02-Product.md) · [选择性合并](docs/design/Space-04-Research.md) |
| 早期原型 | 改动销量后，哪些内容需要跟着变？ | [咖啡店案例](docs/design/Space-03-EXP002.md) · [实验记录](versions/early/Early-Coffee-Experiment.json) |
| V0.2 → V0.2.1 | 不同对话方式在四个场景中表现如何？ | [版本说明](versions/v0.2/V02-README.md) · [研究报告](versions/v0.2.1/V021-TreeLab-Study.md) · [总账](versions/v0.2.1/V021-TreeLab-Ledger.csv) |
| V0.3 | 将回答、总结和文档维护合并一次调用，能省多少？ | [售后对照](versions/mvp/MVP-Returns-Comparison.md) · [逐次用量](versions/mvp/MVP-Returns-Calls.csv) |
| V0.4 | 只改受影响的区块，能否兼顾成本和一致性？ | [实验方案](versions/v0.4/V04-PLAN.md) · [结果分析](versions/v0.4/V04-Research.md) · [逐次用量](versions/v0.4/V04-V04-Calls.csv) |

> V0.4 最终批次已完成 **16/16** 次调用，依赖测试 **5/6** 通过。以[最终账本](versions/v0.4/V04-trial.json)为准，[暂停快照](versions/v0.4/V04-paused-02.json)不重复计入。[可视化报告](versions/v0.4/V04-TreeLab-V04-Results.html)下载后可离线打开。

## 目录导航

| 目录 | 内容 |
| --- | --- |
| [docs](docs/) | [开发历史](docs/HISTORY.md)、[原始需求节选](docs/USER-REQUESTS.md)和[设计页面](docs/design/) |
| [versions](versions/) | 分版本保存报告、实验数据与状态。跨版本交付物见 [MVP](versions/mvp/)，V0.4 [实验前快照](versions/v0.4/before/)单独存放 |
| [sources](sources/) | 8 份去重源码补丁，包含 V0.1 至 V0.4。请整套还原 |
| [archive](archive/) | [610 条路径与时间记录](archive/MANIFEST.csv)、[原包索引](archive/ORIGINAL-PACKAGES.csv)、[校验表](archive/ARCHIVE.sha256)和交接资料 |

私人开发档案 · 2026 年 12 月 16 日 · 模型输入、回答及用量仅供内部复核
