# Branch & Merge · Tree Workspace

让不同方案在独立分支里展开，把确认的结论合并回共享文档。

**[最新交接](PROJECT_STATE.md)　·　[H6 报告](experiments/H6/H6-Report.md)　·　[H5 报告](experiments/H5/H5-Report.md)　·　[H5 逐笔用量](experiments/H5/results/calls.csv)　·　[V0.1 至 V0.4 离线还原](archive/RESTORE.md)**

## H6 · 前提变了，哪些推断还成立？

两份短文档中，完整文档组和树状组都正确修订了 4 项直接依赖和 4 项间接依赖，各保留 28 个无关段落。树状组同样读取了全文。4 次真实调用共 54,641 Token，B 比 A 多 33。人物案例中 B 把同一更正分散在两段，单读原段会漏掉一部分信息。

[实验结果与局限](experiments/H6/H6-Report.md) · [原始回执](experiments/H6/records/) · [离线复核](experiments/H6/PROJECT_STATE.md)

## H5 · 用户预标注的上下文管理

2026 年 12 月 17 日，悉尼。V0.5 产品冻结。实验程序直接读取用户的操作类型。用户选择只读交付后，程序跳过交付后的决定审查。用户批准变更时，仍提取金额，并校验原话、依赖和提交结果。

| 同一条六轮订单任务 | H4 树状 C（历史） | H5 预标注 C+ |
|---|---:|---:|
| 正常任务 + 独立维护 | 6 + 3 | 6 + 1 |
| 总 Token | 150,199 | 108,767 |
| 未缓存输入 | 53,702 | 54,460 |
| 任务通过 / 订单字段正确 | 6/6 · 36/36 | 6/6 · 36/36 |

两次只读交付各省去一次空审查。按回执计算，**总量减少 41,432 Token（27.58%），未缓存输入增加 758**。H4 与 H5 分日执行。缓存情况不同，无法据此推算费用或订阅额度。普通活文档组尚未在同期获得相同标注，树状结构本身的额外收益待验证。

历史说明块仍同时保留“目前尚无已失效的门槛”和“旧门槛 8500 分已废止”。两批交付均正确。详见[状态记录](experiments/H5/results/states.json)和[后续核查方向](PROJECT_STATE.md#已知问题与下一步)。

### 离线复核

在仓库根目录执行下列命令。只读取已保存的回答和用量，已用 Node.js 26.8.2 验证，无需模型账号。

```sh
cd experiments/H5
shasum -a 256 -c SHA256SUMS
node --permission --allow-fs-read='*' verify.mjs
```

公开回执用摘要替代服务端会话标识。请求正文、回答、用量和时间保持原样。[交接文档](PROJECT_STATE.md)列出原始校验清单、完整复核步骤和资料边界。

## 项目脉络

| 阶段 | 研究问题 | 资料 |
| --- | --- | --- |
| 产品设计 | 分支中的哪些结论应该写回主文档？ | [产品说明](docs/design/Space-02-Product.md) · [选择性合并](docs/design/Space-04-Research.md) |
| 早期原型 | 改动销量后，哪些内容需要跟着变？ | [咖啡店案例](docs/design/Space-03-EXP002.md) · [实验记录](versions/early/Early-Coffee-Experiment.json) |
| V0.2 → V0.2.1 | 不同对话方式在四个场景中表现如何？ | [版本说明](versions/v0.2/V02-README.md) · [研究报告](versions/v0.2.1/V021-TreeLab-Study.md) · [总账](versions/v0.2.1/V021-TreeLab-Ledger.csv) |
| V0.3 | 将回答、总结和文档维护合并一次调用，能省多少？ | [售后对照](versions/mvp/MVP-Returns-Comparison.md) · [逐次用量](versions/mvp/MVP-Returns-Calls.csv) |
| V0.4 | 只改受影响的区块，能否兼顾成本和一致性？ | [实验方案](versions/v0.4/V04-PLAN.md) · [结果分析](versions/v0.4/V04-Research.md) · [逐次用量](versions/v0.4/V04-V04-Calls.csv) |
| H1 → H2 → V0.5 → H3 → H4 | 如何保留目标、同步决定并核算全流程成本？ | [阶段交接与失败记录](experiments/H5/evidence/H4/PROJECT_STATE.md) · [H4 报告](experiments/H5/evidence/H4/H4-Report.md) |
| V0.5 · H5 | 用户预先选择操作能减少多少维护调用？ | [事前方案](experiments/H5/inputs/PLAN.md) · [逐轮账本](experiments/H5/results/rounds.csv) · [验收结果](experiments/H5/results/scores.json) |

> V0.4 最终批次已完成 **16/16** 次调用，依赖测试 **5/6** 通过。以[最终账本](versions/v0.4/V04-trial.json)为准，[暂停快照](versions/v0.4/V04-paused-02.json)不重复计入。[可视化报告](versions/v0.4/V04-TreeLab-V04-Results.html)下载后可离线打开。

## 目录导航

| 目录 | 内容 |
| --- | --- |
| [experiments/H6](experiments/H6/) | 自然语言依赖实验、事前验收表、修订全文与复现脚本 |
| [experiments/H5](experiments/H5/) | H5 独立快照、公开回执、冻结引擎子集和复核所需的 H4 资料 |
| [docs](docs/) | [开发历史](docs/HISTORY.md)、[原始需求节选](docs/USER-REQUESTS.md)和[设计页面](docs/design/) |
| [versions](versions/) | 分版本保存报告、实验数据与状态。跨版本交付物见 [MVP](versions/mvp/)，V0.4 [实验前快照](versions/v0.4/before/)单独存放 |
| [sources](sources/) | 8 份去重源码补丁，包含 V0.1 至 V0.4。请整套还原 |
| [archive](archive/) | [610 条路径与时间记录](archive/MANIFEST.csv)、[原包索引](archive/ORIGINAL-PACKAGES.csv)、[校验表](archive/ARCHIVE.sha256)和交接资料 |

[V0.4 项目状态](versions/v0.4/V04-PROJECT-STATE.md) · [V0.4 研究报告](versions/v0.4/V04-Research.md) · [2026 年 12 月 16 日旧档案交接与缺失材料](archive/ARCHIVE-HANDOFF.md)

2026 年 12 月 16 日的原档案保留其使用范围说明，模型输入、回答及用量仅供内部复核。
