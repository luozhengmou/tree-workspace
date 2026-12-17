# H6 交接 · 自然语言语义依赖

2026 年 12 月 17 日，悉尼。H6 已完成并封存。V0.5 继续冻结。授权的 4 次调用已全部用完，不再发起真实请求。历史依据为 [H5 研究报告](../H5/H5-Report.md)与[上一份根交接](https://github.com/luozhengmou/tree-workspace/blob/a37cc6a7d4ec65aef480936268f28ba13e9f006c/PROJECT_STATE.md)。

[研究报告](H6-Report.md) · [输入与方案](inputs/) · [原始回答和用量](records/) · [逐笔 CSV](results/calls.csv) · [逐条判断](results/review.json) · [评分汇总](results/scores.json)

## 已确认的边界

- 全文 A 和树状 B 各执行人物、游戏两例。两组均为前提 2/2、直接 4/4、间接 4/4，无关误改 0/28，独立支持项误删 0/6。A 用 27,304，B 用 27,337，共 54,641 Token。没有额外模型审核、运行中人工干预或重试。
- 双方都看到全部段落，仅 B 多 70 字节分支上下文。没有证明树状检索或节省 Token 的优势。B 的人物更正分散在 04 与 08，单读 04 不完整。H5 的订单自动提交路径仍不适用自然语言案，通用提案只在隔离副本验证。
- 暂无新增专用依赖机制的实测依据。没有开发产品功能、修订历史实验或处理 H5 已知的历史说明矛盾。没有后续实验授权。

## 离线复现

从包含 H5 与 H6 的同一仓库副本开始，使用 Node.js 26.8.2 和 shasum。以下命令不联网，不创建子进程，不调用模型。在仓库根目录执行。

```sh
set -e
cd experiments/H6
shasum -a 256 -c SHA256SUMS
shasum -a 256 -c inputs/LOCK.sha256
node --permission --allow-fs-read='*' protocol.mjs | cmp - inputs/preflight.json
node --permission --allow-fs-read='*' replay.mjs | cmp - results/replay.json
node --permission --allow-fs-read='*' score.mjs | cmp - results/scores.json
```

三个 cmp 均应无输出并正常退出。protocol 重新组装四份请求并去重。replay 校验启动锁、原始事件和请求关联，重放补丁，生成修订全文和差异，并复算实际用量。score 检查逐项评语覆盖面，汇总已有语义判断。复审时请对照 key、原文、回执和修订全文。机械复现不构成第二次独立语义评估。

## 资料与约束

- inputs/LOCK.sha256 在首个请求前生成，覆盖题目、答案键、预检结果、组装与调用脚本及复用的 H5 源文件。启动记录存有清单摘要。该本地锁用于校验，未使用外部时间戳认证。
- run.mjs 留存实际执行方法。默认仅离线校验。真实模式有独立显式开关、目录空检查与排他启动锁。保留 records 原貌，不删除锁或重新运行该批次。实际使用与 H5 一致的本机 Codex CLI 0.178.0-alpha.5 和 ChatGPT 登录状态，独立临时会话，禁止工具。研究目录未收录登录或配置文件。真实生成可能因模型和缓存变化而不同。
- 公开回执以线程标识的 SHA-256 代替原 ID。CLI 的输入、缓存、输出、推理用量和回答照录。请求正文见 inputs/preflight.json，按 name 和 sha256 关联。时间字段为 UTC。SHA256SUMS 覆盖 H6 下除自身外的全部资料。
