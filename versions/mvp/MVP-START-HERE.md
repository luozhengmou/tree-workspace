# Tree Lab 私人复现包

交接日期为 2026 年 12 月 16 日，时区 Australia/Sydney。只在项目内部交接。包含真实任务、输入、回答和用量，不含登录凭据、个人工作区数据库或 .env。请勿直接公开发布。

## 从这里开始

1. 先读 TreeWorkspace/TreeLab-Study.md，以及该目录内的 PROJECT_STATE.md，了解最新进度。TreeLab-HANDOFF.md 是续跑之前交付的快照，里面的“剩余任务”仅指当时的状态。
2. 直接在浏览器打开 TreeWorkspace/TreeLab-Review.html。总账可点击选择历史批次，点 A/B/C 组可查看每步输入、用量和验收。该文件不需要服务器，不会调用模型。
3. 需要独立核验时，在解压后的 TreeLab-Reproduction 目录中执行以下命令。已在 macOS、Node.js 26.8.2 下验证，无需安装依赖。

```sh
cd TreeWorkspace
node lab/verify-archive.js
npm test
npm run review
```

第一条 Node 命令检查源码、测试与实验记录的 SHA-256。测试使用隔离夹具。review 重新评分和核对请求，导出 CSV、报告与只读回放，最后在 Node VM 模拟点击每个已保存步骤，并以原始 usage 独立计算总量。以上过程会重写派生文件，不消耗模型额度。验收数字见同目录 TEST_RESULTS.md。

## 如何读账

- TreeLab-Ledger.csv 每条记录一行，known_io 列可直接相加。missing 是用量缺失次数。不要把缺值当成真实零值。
- TreeLab-Groups.csv 展示每个组的完整执行轨迹。含复用行的轨迹会重复出现，跨批加总只用 reported_unique_io。TreeLab-Steps.csv 按请求去重，包含本地动作、耗时和模型步骤。模型缺失值使组内累计保持未知。
- data/lab 只存本轮与交接时的实验记录。run-204d4149 是尝试从 C7 接续但本机初始化被拒的独立记录，其中 8 次成功回答复用自 run-ac0fdf66。组别详情保留原貌，总账只入账一次。独立新开的真实批次即使输入相同也确实有新请求，照常计入。
- 离线复算能复现保存的断言和统计。重新询问模型会受默认模型版本、缓存状态、时间和采样影响。无法保证逐字回复和用量完全相同。

## 如需恢复原始代码

本包的 TreeWorkspace 是用于校验、续跑和导出的工作副本。baseline 保留相对原始 0.2.1 有变动的同名文件。要重建旧执行环境，先复制 TreeWorkspace 到一个新目录，再用 baseline 内容覆盖这个新目录，移去新增的 lab/accounting.js、lab/resume.js、lab/check-report.js、lab/study.js、lab/verify-archive.js 和 test/resume.test.js。只保留 BASELINE.sha256 中列出的七条 data/lab 记录，其他批次保留在原复现包里。进入新目录执行 `shasum -a 256 -c ../BASELINE.sha256`。交接快照中提供的只读 Node 命令也可以直接在工作副本执行，无需还原旧代码。

## 再做实验时

请先确认需要新数据。使用另一份工作副本，避免和现有服务共写。新机器应重新完成本机连接验证，不要依赖别处的成功探针。用 `TREE_PORT=4174 npm start` 进入 http://127.0.0.1:4174/lab 。验证和运行均消耗真实额度，网页“运行”会从头启动所选场景。

如以后发生中断，先停止该副本服务，执行 `npm run resume -- run-完整批次编号` 仅检查能否重建。明确需要补跑时再追加 `--run`。命令会核对 v2 配置、计划、上下文、版本、分支与历史质量，只对未完成的步骤发起请求，写入新 ID 并标记 reusedFrom。失败步已有回复、工具事件或用量时会阻止自动接续。真实接续在当前受限环境遇到 EPERM，成功路径仅在独立协议夹具中验证。无需为验证工具再次提交本次旧批次。
