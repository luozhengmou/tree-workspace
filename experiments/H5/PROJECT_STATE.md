# Tree Workspace · 最新交接 · H5 已封存

**2026-12-17 悉尼。H5 仅新增 C+ 一组，7/7 次真实调用全部结束，0 重试、0 人工修正、无在途请求。停止。** 未开发产品功能，V0.5 仍是冻结源码基线。未追加同期 A、B 或其他实验。不要重新启动已计费序列。

## 当前结论

| 核查项 | 结果 |
|---|---|
| 质量 | 6/6 任务通过。R5、R6 各 18/18，均逐字保留客服、逐单对账、顺序、零实收、整数分和批准原则 |
| 状态 | 9,800 Active，8,500 Superseded，100 Proposed。运费 450。一次有效合并，v2 文档，两次交付后无待处理事项 |
| 路径 | R1 至 R6 的调用数为 1、1、1、2、1、1。R4 额外一次参数提取。R2 不进全局审查，R5 和 R6 均没有收尾审查 |
| 成本 | C+ 共 108,767 Token。H4 C 共 150,199。减少 41,432（27.58%）。未缓存输入为 54,460，反而多 758。不能直接推算费用 |
| 比较边界 | 一次历史对照，六次正常应用层请求均逐字节相同。H4 A 为 159,750，B 为 127,846。B 缺少同等标注，尚不能认定树状结构本身胜出 |

## 如何接手

先看 H5-Report.md。当前目录是独立实验，不覆盖产品，也不并入截至 12 月 16 日的旧版归档。evidence/H4/PROJECT_STATE.md 保留上一阶段交接全文，evidence/H4/H4-Report.md 解释对照设计。完整产品与历史研究仍在并列目录 TreeWorkspace-v0.5、TreeWorkspace-H1、TreeWorkspace-H2、TreeWorkspace-H3、TreeWorkspace-H4。封存时根据各自原始清单核对 136、75、43、17、79 项，合计 350 项通过。H1 清单名为 H1-SHA256SUMS。

项目优先级仍为 P0 长期目标和状态保真，P1 降低理解与监督负担，P2 同等质量下减少 Token。H1 测单次长历史，H2 发现目标被聊天窗口挤出以及分支批准未进主线。V0.5 增加目标锚点和决定同步，确定性测试 41/41，Luna / low 两次真实交付均未过关。H3 对同两份交付请求使用 GPT-6.2-Astra / Medium，2/2 通过。H4 完整计入维护，普通活文档累计最少，树状组在两次只读交付后仍各做了一次空审查。H5 检验显式用户操作能否避免这些调用。旧结果保持原样。

## H5 的实现与证据

- 用户给定的操作按轮直接存放于 inputs/operations.json。只有轮次和操作，没有答案。inputs/design.json、inputs/key.json、grade.mjs、fusion.mjs、engine/ 均沿用 H4。答案键只用于评分。未实现长按界面。
- protocol.mjs 是本轮独立调度器。R1 用本轮真实回答建档。R2 只记旁支。R3 从普通回执提取建议金额并用用户原文核对。R4 只发送该条原话、来源与参数提取要求。程序设置授权和同步字段，仍经 V0.5 的 processReview、原话校验、依赖检查和 Patch 提交。R5、R6 通过 formal 并使用只读对话日志。不会清空任何预存待审队列。
- scoring.mjs 保留 H4 业务评分，按两次单条入队验证来源编号，核对状态和合并。H4 同批的 id 2、3 在 H5 各自的单条批次中均为 1。两次交付还要求保留批准原则。两条内部事件中只有一条使用额外的模型调用。
- inputs/PLAN.md、inputs/catalog.json、inputs/preflight.json 和 inputs/LOCK.sha256 对应事前约定、模型目录摘录、零调用预检和冻结清单。records/started.json 是一次性启动锁。运行器保留为 run.mjs.txt，校验器会映射旧名。没有恢复或重发任务。
- records/C+-*.json 共 7 份，含 operation 元数据、context_snapshot、实际发送的 payload、SHA-256、响应、CLI 事件、用量和计时。records/finished.json 记录次序和墙钟。evidence/H4/records/ 是历史回执，不计入 H5。
- results/states.json、scores.json、ledger.json、calls.csv、rounds.csv 分别记录逐轮状态、逐字段验收、总账、逐笔及逐轮累计用量。results/stage-log.md 保留阶段记录。时间后缀 Z 表示 UTC。
- H4 原清单在 evidence/H4/SHA256SUMS，用于核对本包复用的 29 项材料。其余 H4 文件留在独立 H4 包。当前包只用根目录的 SHA256SUMS 做全量校验。

## 离线复核

解压后进入 TreeWorkspace-H5。以下命令用 Node.js 26.8.2 和系统校验工具验证，无需联网、外部模型或安装依赖。

```sh
shasum -a 256 -c SHA256SUMS
node --permission --allow-fs-read='*' offline.mjs | cmp - inputs/preflight.json
node --permission --allow-fs-read='*' verify.mjs
node --permission --allow-fs-read='*' tables.mjs calls | cmp - results/calls.csv
node --permission --allow-fs-read='*' tables.mjs rounds | cmp - results/rounds.csv
```

offline.mjs 用 H4 历史回答验证请求形状和拦截条件。verify.mjs 仅用本次已保存的响应重建 C+ 流程，逐一检查实际输入、模型配置、独立线程、原始用量、只读状态、完整目标和订单，并核对 H4 C 的历史账本。预期 7 个不同线程，验收 true，总量 108767，差额 41432。

## 未解决事项和停止边界

历史说明块仍同时写着“目前尚无已失效的门槛。”与“旧门槛 8500 分已废止。”。原文保留，状态机与交付结论一致。自动合并仅覆盖当前订单适配器支持的明确变更。用户误标、标注心智负担、同期同标注 B、不同缓存下的实际费用和跨任务推广均未经验证。没有安排后续任务。继续实验或开发需另行指定范围和预算。
