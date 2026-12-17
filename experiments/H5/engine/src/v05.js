import {readFileSync,existsSync,openSync,closeSync,unlinkSync} from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {atomic} from './storage.js'
import {plan,change,current,options} from './workspace.js'
import {head,render} from './delta.js'
import {check,estimate} from './context.js'
import {rule,activate,validateApproval,transition} from './decisions.js'
const hash=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex')
const text=x=>typeof x==='string'&&x.trim().length>0
const latest=s=>s.goals?.at(-1)
function anchor(s,goal,constraints,source){
 check(text(goal)&&text(constraints),'目标或核心约束缺失')
 const value={version:s.goals.length+1,goal,constraints,source,prev:latest(s)?.digest??null}
 s.goals.push({...value,digest:hash(value)})
 s.goalVersion=value.version
}
export function validate(s){
 check(s?.format===5&&s.goals?.length,'目标缺失，停止交付')
 const {p,doc}=s
 for(const [i,g] of s.goals.entries()){
  const {digest,...v}=g
  check(v.version===i+1&&text(v.goal)&&text(v.constraints)&&v.prev===(s.goals[i-1]?.digest??null)&&digest===hash(v),'目标版本或约束损坏，停止交付')
 }
 check(s.goals.length===s.goalVersion,'目标版本未完整加载')
 check(current(p)?.mode==='C'&&p.versions.length===head(doc).version&&p.versions.at(-1).content===render(head(doc).blocks),'共享文档或分支版本不一致')
 const active=s.decisions.filter(x=>x.status==='Active')
 check(active.length===1&&active[0].value===rule(head(doc).blocks).threshold,'活动决定和文档不一致')
 check(s.decisions.every(d=>d.events.at(-1)?.status===d.status),'决定日志损坏')
 return s
}
function pair(s,input,reply){
 check(text(input)&&text(reply),'问答不能为空')
 const req=randomUUID(),branch=current(s.p).id
 const msgs=[input,reply].map((content,i)=>({id:randomUUID(),request:req,branch,kind:'chat',role:i?'assistant':'user',content,status:'success'}))
 s.p.messages.push(...msgs)
 return msgs[0]
}
// Explicit project creation captures the initial user instruction. A later
// discussion, assistant message or branch is never treated as a goal change.
export function begin({p,doc},[goal,reply]){
 const s={format:5,revision:0,main:current(p).id,p:structuredClone(p),doc:structuredClone(doc),goals:[],decisions:[],inbox:[],issues:[],reviews:[]}
 const m=pair(s,goal,reply)
 anchor(s,goal,p.constraints,m.id)
 const prior={id:'v'+p.versions.length,scope:'threshold',value:rule(head(doc).blocks).threshold,events:[]}
 transition(prior,'Active','从既有共享文档载入')
 s.decisions.push(prior)
 return validate(s)
}
function approvedByUser(s,a){
 check(a.actor==='user'&&a.confirmed===true&&current(s.p).id===s.main,'必须由主线用户明确批准')
}
function source(s,id){
 const m=s.p.messages.find(x=>x.id===id)
 check(m?.role==='user'&&m.kind==='chat'&&m.status==='success','缺失用户原话')
 return m
}
export function batch(s){
 return s.inbox.map((id,i)=>{
  const m=source(s,id)
  return {id:i+1,branch:s.p.branches.find(b=>b.id===m.branch).name,text:m.content}
 })
}
export function requestReview(s){
 const items=batch(s)
 check(items.length,'没有待识别的用户消息')
 return {revision:s.revision,hash:hash(items),items}
}
function intake(s,a){
 const request=requestReview(s)
 check(request.hash===a.hash&&request.revision===a.revision,'识别结果已过期，请重新核对原文')
 const seen=new Set()
 check(Array.isArray(a.events),'缺少结构化识别结果')
 for(const e of a.events){
  check(Number.isInteger(e.id)&&request.items[e.id-1]&&!seen.has(e.id),'来源消息不明或重复')
  seen.add(e.id)
  const m=source(s,s.inbox[e.id-1])
  if(e.kind==='unclear'){
   s.issues.push({source:m.id,reason:e.reason||'语义有歧义，请核对修改范围'})
   continue
  }
  check(['propose','reject','approve'].includes(e.kind)&&text(e.scope),'提案类别或范围不明')
  check(typeof e.sync==='boolean'&&Number.isSafeInteger(e.value)&&e.value>0,'缺失金额或同步状态')
  const prior=s.decisions.filter(x=>x.status==='Proposed'&&x.scope===e.scope&&x.value===e.value)
  check(prior.length<=1,'有多项同值提案，请指明来源')
  const d=prior[0]??{id:m.id,scope:e.scope,value:e.value,events:[],proposalSource:m.id}
  if(!prior.length){s.decisions.push(d);transition(d,'Proposed',m.id)}
  if(e.kind==='approve'){
   Object.assign(d,{previous:e.previous,sync:e.sync,source:m.id,branch:m.branch,base:s.p.versions.length,quote:m.content})
   validateApproval(m.content,d)
   transition(d,'Approved',m.id)
   if(d.sync)transition(d,'Pending Merge','已请求同步')
  }else{
   check(!e.sync&&m.content.includes(String(e.value)),'建议与原话不一致')
   if(e.kind==='reject')transition(d,'Rejected',m.id)
  }
 }
 // An extractor cannot silently discard a possible authorization. This
 // signal only blocks, never grants authority. Quoted text needs review.
 for(const item of request.items){
  const e=a.events.find(x=>x.id===item.id)
  if(/批准|同意|同步|执行新|生效|废止|变更目标|改为|改成/.test(item.text)&&!['approve','unclear'].includes(e?.kind)){
   const hold=e?.kind==='reject'&&/未批准|不批准|不得执行/.test(item.text)&&!/(?:正式批准|立即同步|我批准)/.test(item.text)
   const idea=e?.kind==='propose'&&!/批准|同意|同步|废止|生效/.test(item.text)
   if(!hold&&!idea)s.issues.push({source:s.inbox[item.id-1],reason:'可能的决定缺少可核实分类：'+item.text})
  }
 }
 s.reviews.push({hash:a.hash,ids:s.inbox,events:structuredClone(a.events)})
 s.inbox=[]
}
function flush(s){
 check(!s.inbox.length,'尚有用户消息未完成语义识别，禁止使用旧版交付')
 check(!s.issues.length,s.issues.map(x=>x.reason).join(' / '))
 const waiting=s.decisions.filter(x=>x.status==='Pending Merge'||x.status==='Approved')
 check(waiting.length<=1,'同一规则存在多个批准，暂停合并：'+waiting.map(d=>d.value).join('、'))
 for(const d of waiting){
  check(d.status!=='Approved','已批准但未授权同步，等待同步指令')
  const m=source(s,d.source)
  check(d.quote===m.content&&d.branch===m.branch,'批准来源已变化')
  validateApproval(m.content,d)
  activate(s,d)
 }
}
function mutate(s,a){
 switch(a.type){
  case 'create':case 'select': change(s.p,a);break
  case 'chat': {
   const m=pair(s,a.input,a.reply)
   s.inbox.push(m.id);break
  }
  case 'review':intake(s,a);break
  case 'sync':{
   const d=s.decisions.find(x=>x.id===a.id)
   check(d,'决定不存在')
   if(d.status==='Active'||d.status==='Superseded')return false
   check(d.status==='Approved','无可同步的已批准决定')
   approvedByUser(s,a)
   transition(d,'Pending Merge','用户另行授权同步')
   break
  }
  case 'reject':{
   approvedByUser(s,a)
   const d=s.decisions.find(x=>x.id===a.id)
   check(['Approved','Proposed','Pending Merge'].includes(d?.status),'无法拒绝已生效决定')
   transition(d,'Rejected','用户明确撤销')
   break
  }
  case 'dismiss':{
   approvedByUser(s,a)
   check(s.issues.some(x=>x.source===a.source)&&text(a.reason),'请定位并解释歧义')
   s.reviews.push({dismiss:a.source,reason:a.reason})
   s.issues=s.issues.filter(x=>x.source!==a.source);break
  }
  case 'goal':{
   approvedByUser(s,a)
   check(a.base===latest(s).version,'目标版本冲突')
   anchor(s,a.goal,a.constraints??latest(s).constraints,'user:'+randomUUID())
   break
  }
  case 'merge':flush(s);break
  default:throw Error('不支持的操作，禁止绕过校验')
 }
 return true
}
// Every action runs on a candidate copy. The caller publishes only a successful return.
export function reduce(state,action){
 const s=structuredClone(validate(state))
 if(mutate(s,action)===false)return state
 s.revision++
 return validate(s)
}
export function review(state,events){
 const {revision,hash}=requestReview(state)
 return reduce(state,{type:'review',revision,hash,events})
}
export function processReview(s,answer){
 const t=review(s,answer)
 if(t.issues.length||!t.decisions.some(d=>d.status==='Pending Merge'))return t
 return reduce(t,{type:'merge'})
}
// Fixed goal and current approval evidence are independent of the recent
// conversation window. Reserve their budget before calling the original plan.
export function formal(state,input,{refs=[],budget=32000}={}){
 const s=validate(state)
 check(!s.inbox.length&&!s.issues.length&&!s.decisions.some(d=>['Pending Merge','Approved'].includes(d.status)),
  s.issues.map(x=>x.reason).join(' / ')||'有未识别或待同步决定，需先完成校验及合并')
 const g=latest(s),d=s.decisions.find(x=>x.status==='Active')
 const obsolete=new Set(s.goals.slice(0,-1).map(x=>x.source))
 const retiredRequests=new Set(s.p.messages.filter(m=>obsolete.has(m.id)).map(m=>m.request))
 const p={...s.p,constraints:g.constraints,messages:s.p.messages.filter(m=>!retiredRequests.has(m.request))}
 const body='当前项目目标 v'+g.version+'（优先于聊天中的旧目标）\n'+g.goal
 const fixed=[{type:'goal',role:'system',content:body,estimate:estimate(body),version:g.version}]
 if(d.source){
  check(text(d.quote),'缺失决定凭据')
  fixed.push({type:'history',pinned:'approval',role:'user',content:d.quote,estimate:estimate(d.quote),id:d.source,branch:d.branch})
 }
 const reserve=fixed.reduce((n,f)=>n+f.estimate,0)
 check(Number.isSafeInteger(budget)&&budget>reserve,'目标与批准凭据超出预算')
 const snap=plan(p,{input,refs},options({budget:budget-reserve}))
 const delivered=fixed.filter(f=>!f.id||!snap.sections.some(x=>x.id===f.id&&x.content===f.content))
 snap.sections.splice(2,0,...delivered)
 snap.budget=budget
 snap.estimated_tokens+=delivered.reduce((n,f)=>n+f.estimate,0)
 check(snap.estimated_tokens<=budget,'正式任务超出输入预算')
 return snap
}
export function loadState(file){
 const record=JSON.parse(readFileSync(file,'utf8'))
 check(record.digest===hash(record.state),'状态摘要不符，停止加载')
 return validate(record.state)
}
export function transaction(file,revision,a,save=atomic){
 const lock=file+'.lock',fd=openSync(lock,'wx',0o600)
 try{
  const prev=existsSync(file)?loadState(file):null
  check((prev?.revision??-1)===revision,'磁盘版本冲突')
  const next=prev?reduce(prev,a):begin(a.seed,a.goal)
  if(prev!==next)save(file,{digest:hash(next),state:next})
  const committed=loadState(file)
  check(hash(committed)===hash(next),'写入未确认，停止交付')
  return committed
 }finally{closeSync(fd);unlinkSync(lock)}
}
export function deliver(file,input,opts={}){
 const s=loadState(file)
 const pending=s.decisions.some(x=>['Approved','Pending Merge'].includes(x.status))
 return formal(pending?transaction(file,s.revision,{type:'merge'}):s,input,opts)
}
// Persist authorization first. On I/O or validation failure at merge, the
// previous active document and the pending authorization remain on disk.
export function commitReview(file,request,events){
 const s=transaction(file,request.revision,{type:'review',revision:request.revision,hash:request.hash,events})
 if(s.issues.length)throw Error(s.issues.map(i=>i.reason).join(' / '))
 return s.decisions.some(d=>d.status==='Pending Merge')?transaction(file,s.revision,{type:'merge'}):s
}
