# Branch & Merge / Tree Workspace

**私人开发档案 · 2026 年 12 月 16 日 · 悉尼**

这个项目探索如何让对话分支独立展开，让经过确认的结论回到共享文档。此处保存从产品设计到 Tree Workspace V0.4 的原始证据。归档没有重跑实验，也没有开发新功能。

## 从哪里开始

| 目的 | 入口 |
| --- | --- |
| 追溯用户需求和里程碑 | [历史与引文](HISTORY.md) · [实验需求](USER-REQUESTS.md) |
| 理解产品 | [主文档 V0.2](Space-02-Product.md) · [项目总控台](Space-01-Control.md) · [项目入口](Space-00-Home.md) |
| 追溯最早的变更 | [选择性合并与原文对照](Space-04-Research.md) · [咖啡店依赖测试](Space-03-EXP002.md) |
| 查看早期实验 | [咖啡店记录](Early-Coffee-Experiment.json) · [早期研究](Early-TreeLab-Study.md) · [0.2.1 总账](V021-TreeLab-Ledger.csv) · [四场景报告](V021-TreeLab-Study.md) |
| 对比合并调用和增量更新 | [V0.3 售后](MVP-Returns-Comparison.md) · [V0.4 方案](V04-PLAN.md) · [V0.4 结果](V04-Research.md) |
| 核查最新原始证据 | [暂停快照](V04-paused-02.json) · [完成账本](V04-trial.json) · [逐次用量](V04-V04-Calls.csv) · [离线报告](V04-TreeLab-V04-Results.html) |
| 接手项目 | [最新版本状态](V04-PROJECT-STATE.md) · [归档交接](ARCHIVE-HANDOFF.md) · [还原说明](RESTORE.md) |
| 寻找特定文件 | [路径与时间清单](MANIFEST.csv) · [原包索引](ORIGINAL-PACKAGES.csv) · [页面索引](SPACE-INDEX.json) · [完整性校验](ARCHIVE.sha256) |

## 如何阅读

GitHub 中直接保留独立文档、实验 JSON、CSV 和报告。源码与其他文本以可读的新增文件补丁保存。按 [RESTORE.md](RESTORE.md) 可从 8 份 Sources 补丁和独立文件还原 610 条来源路径，包含 V0.1、V0.2、0.2.1、V0.3 以及 V0.4 实验前后版本。同一字节内容仅保存一次。一个版本可能引用其他补丁中的相同文件，须使用整套清单还原。

早期 Branch & Merge 的产品版本号与 Tree Workspace 软件版本号分别记录。页面中的“下一步”、交接文档中的“续跑”和旧报告中的“待运行”都属于不同时间点。V0.4 最终批次已完成 16/16，第二阶段一致性为 5/6。不要将历史快照与最终账本重复相加。

仓库应保持私有。模型输入、回复和用量仅用于内部复核。
