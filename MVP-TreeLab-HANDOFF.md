# Tree Workspace 0.2.1 交接与复现

**断点快照 · 2026-12-16 02:47 悉尼时间 · 在本次续跑之前编写。** 后续进展看同目录新增记录和最新报告。下文数字只对应初始 7 份 JSON。给接手 agent 的首条指令如下。

> 先核对当前目录、批次和用量，再接续 repository，最后做 returns。已成功的咖啡店和订单不重跑。保留失败证据，避免重复消耗。如果有新的续跑记录，先核对它的来源和最后成功步。输出真实调用的逐步上下文、组别累计、维护成本、缓存、质量和可视化回放。额度或环境受限时停止真实请求，完成离线复核，并明确缺失项。

## 1. 要回答的问题

用户希望修改一点后，系统能持续维护共享文档、检查依赖，研究分支不污染主线。本轮用相同任务比较三种上下文管理方式。关注全流程投入以及结果能否通过验收，单看最后一次输入会漏掉维护成本。

|组|机制|要核对的证据|
|---|---|---|
|A|重放本组成功历史，受 32,000 本地估算输入预算限制|主线保留旁题和旧决定|
|B|阶段末调用总结与合并，写入新文档版本，再起会话|两次模型用量、版本变化、同阶段讨论|
|C|在 B 的维护基础上把旁题放进独立分支|旁题用量照计，主线切回后不带旁支对话|

普通工作区、离线 Mock 与实验台数据隔离。所有真实组使用本机 ChatGPT 登录的 Codex CLI，每次独立临时轮次。具体模型 ID 未回报。v2 限纯文本，关闭命令工具。可核对应用输入和 CLI usage，无法复原隐藏提示、内部计费或随机推理。源码场景仅在内存副本中替换四个文件的许可条件和标签，并运行 20 项检查。

## 2. 找到正确现场

- 原机服务最初位于 ~/Documents/Codex/2026-12-15/new-chat-7/TreeWorkspace，地址 http://127.0.0.1:4173/lab 。用 `lsof -nP -iTCP:4173 -sTCP:LISTEN` 和 `lsof -a -p PID -d cwd` 复核。原目录保留，勿启动第二个进程共写同一份数据。
- 当前工作副本 ~/Documents/ChatGPT/mvp/TreeWorkspace，已复制源码和 data/lab 的 7 份实验记录。无个人 SQLite、登录令牌和 .env。异机从交接副本根目录进入 TreeWorkspace。不要用旧版 v0.2.zip 替代现场，旧版缺少后续修正和实测记录。
- 首看 package.json、lab/tasks.js（计划）、lab/experiment.js（上下文及状态机）、lab/model.js（验证、调用和落盘）、lab/repository.js（源码评分）、lab/totals.js、lab/results.js（核算）、lab/dashboard.js、lab/snapshot.js（回看）。src/context.js 组装消息。旧 PROJECT_STATE、TEST_RESULTS 中“无真实批次”已过期。原 outputs/TreeLab-Study.md 生成于源码实验中途。
- 初始记录按文件名前缀定位。若已有更多文件，先按 started 排序检查状态。不要覆盖或删除来源批次。每个 run 有 probeId、config、order、arms，各组有 plan、steps 和 quality。逐步检查 payload、context_snapshot.sections、raw_usage、tools 和 error。

## 3. 断点账本

|记录前缀|协议与顺序|已回报轮次|输入 + 输出|验收及异常|
|---|---|---:|---:|---|
|run-0a1e7cac · coffee|v1 A→B→C|3|54,572|各 3/3|
|run-09815f7c · checkout|v1 B→C→A|1|36,200|额外工具事件中止，单列|
|run-344a07b4 · checkout|v2 B→C→A|13|232,226|各 36/36|
|run-ac0fdf66 · repository|v2 A→C→B|8|141,829|A 20/20，C 未完成，B 未启动|
|probe-e138d911、4fe28de1、07418c6a|首次 EPERM，后两次通过|2|34,344|验证单列|

共 27 次有回报，输入 483,909，输出 15,262，合计 **499,171**。缓存读取 125,616，命中率 25.96%，推理 12,565。另有一次验证和一次源码调用缺计数，实际总消耗未知。只含实验台。完成对照合计 286,798，未完成批次已知 178,029。旧报告 445,939 漏掉 C 的 53,232。

订单组 A/B/C 全流程分别为 52,797、90,318、89,111，最终输入为 17,357、17,400、17,320。C 的总结与合并共 36,574。单批数据不能证明普遍节省。命中率用缓存读总和除以输入总和，缓存与推理已包含在输入与输出中。分支创建、切换和版本写入单列本地耗时。缺值保留未知，失败已知量单列，CLI 订阅不换算美元。

## 4. 无额度即可复核

在副本执行，建议 Node.js 26.8.2，最低版本见 package.json，无需 npm install。macOS 自带 git 与 Python 可能受 Xcode 许可影响，以下只用 Node 和常规 shell。npm test 会重建离线 HTML。results 和 snapshot 会覆盖副本内的同名派生文件。

```sh
cd ~/Documents/ChatGPT/mvp/TreeWorkspace
node -v
npm test
npm run results
npm run snapshot
```

用下面的独立命令只读核对断点，忽略后续新增记录。预期最后一行依次为 27、483909、15262、125616、499171。

```sh
node --input-type=module <<'JS'
import fs from 'node:fs'
const dir='data/lab/'
const files=fs.readdirSync(dir).filter(f=>/^(run-(0a1e7cac|09815f7c|344a07b4|ac0fdf66)|probe-(e138d911|4fe28de1|07418c6a))-.*\.json$/.test(f))
if(files.length!==7) throw Error('检查断点文件')
let n=0,i=0,o=0,c=0
for(const f of files){
 const b=JSON.parse(fs.readFileSync(dir+f))
 console.log(f,b.status)
 for(const r of b.row?[b.row]:Object.values(b.arms).flatMap(a=>a.steps)){
   if(!r.raw_usage)continue
   n++;i+=r.raw_usage.input_tokens;o+=r.raw_usage.output_tokens;c+=r.raw_usage.cached_input_tokens
 }
}
console.log(n,i,o,c,i+o)
JS
```

浏览器打开生成的 TreeLab-Review.html，在批次选择框切换记录，点组和步骤检查真实输入、历史与用量。该副本含完整任务及回答，仅供项目内部复核。通用分发包须排除 data、密钥、日志和含原始数据的回放。

## 5. 如何继续

1. 源码 run-ac0fdf66-b934-4b25-920d-14eb9d166a45 在悉尼时间 12 月 15 日 22:44 结束。A 完整 5 次，88,597 I/O。C 前 6 个步骤成功，含 3 次模型调用、写入 v2、两次建分支。第 7 步 discussion 退出码 1，无用量。用户报告额度用完，日志本身无法区分额度、登录或网络。B 尚未调用。售后 returns 尚无记录。
2. 0.2.1 的“运行”会重开整批。节省额度的接续方案是先用 createArm、remember、localStep 按顺序离线重建，逐项比对计划、可见输入、文档版本、分支名、评分。保留原文件，在新 ID 标明来源与复用步骤。仅在配置一致、验证有效、旧步可验证时从 C7 开始，剩余 C 6 次、B 9 次。复用请求只能入账一次。跨时段续跑标注时间差和缓存影响，不能声称连续的单批实验。
3. 复核本机登录和权限。已有同配置验证 24 小时内可复用，无效时才运行 npm run verify。真实验证、续跑及新批次均可能消耗额度。禁止自动循环重试或改用其他付费渠道。若无法接续，保留失败批次并单独标注新实验，完整重跑源码需 23 次。
4. 需要新服务时在独立副本用 `TREE_PORT=4174 npm start` 并打开 http://127.0.0.1:4174/lab 。售后顺序 C→A→B，9+5+9 次，验收每组 45 项，覆盖撤回旧门槛、折后规则、退款及干扰讨论。一次只启动一个场景。验证失败或额度未恢复时保留断点，不以模拟结果填空。
5. 交付前重新生成分组、步骤 CSV 和只读回放，按唯一请求核对累计用量，报告各组质量、最终输入、文档维护、总量、缓存和耗时。把最新批次、测试及剩余阻塞补充在续跑记录里。若以后做单调用维护或轮换顺序重复实验，单列为新实验设计。
