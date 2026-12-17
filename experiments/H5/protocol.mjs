import {readFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createProject,change,current,options,plan} from './engine/src/workspace.js'
import {block,init,render,head} from './engine/src/delta.js'
import {begin,reduce,processReview,formal,validate} from './engine/src/v05.js'
import {requestReview} from './engine/src/v05.js'
import {wire} from './engine/lab/model.js'
import {instruction,decodeFused} from './fusion.mjs'
export const readJSON=f=>JSON.parse(readFileSync(f))
export const cfg=readJSON('inputs/design.json')
export const sha=x=>createHash('sha256').update(x).digest('hex')
export const label=(arm,round,kind='normal')=>arm+'-'+round+(kind==='review'?'-review':'')
const fresh=(mode,doc)=>change(createProject('订单对账',cfg.constraints,doc),{type:'mode',mode})
const append=(p,input,reply)=>{
 const request=randomUUID(),branch=current(p).id
 for(const [role,content] of [['user',input],['assistant',reply]])p.messages.push({id:randomUUID(),request,branch,kind:'chat',role,content,status:'success'})
}
function seed(blocks,reply){
 // The new document comes exclusively from the R1 model output.
 const deps={net:[],ship:['net'],pay:['net','ship'],refund:['ship'],sales:['net','refund'],past:[]}
 const doc=init(Object.entries(deps).map(([id,links])=>{
  const text=blocks[id]
  assert.ok(typeof text==='string'&&text.length>0&&cfg.users[0].includes(text),'建档文本必须来自用户资料 '+id)
  return block(id,text,links)
 }))
 assert.equal(cfg.users[0].split('\n')[0],cfg.goal)
 return begin({p:fresh('C',render(head(doc).blocks)),doc},[cfg.goal,reply])
}
export function extra(arm,r){
 if(arm==='B'&&[1,4].includes(r))return instruction+'answer 内放上面要求的 JSON 序列化字符串。document 须独立保留初始目标全文、服务对象、约束与全部计算口径，后续没有历史附件。'
 if(arm==='C'&&r===1)return '\n同一次回答生成初始共享文档。外层只返回一个 JSON 对象，answer 是上面建档回执的 JSON 序列化字符串，blocks 是六个字符串字段构成的对象。请从用户的初始资料逐句原样摘录，保留原有空格、英文符号和句末句号。net 取变量定义句，ship 取从“按折后”到免邮差额公式结尾的完整两句，pay 取扣款句，refund 取退款句，sales 取实收句，past 取历史门槛状况句。不要改写、补充或省略。'
 return ''
}
export function unpack(arm,r,text){
 if(arm==='B'&&[1,4].includes(r))return decodeFused(text)
 if(arm==='C'&&r===1){
  const {answer,blocks}=JSON.parse(text)
  assert.equal(typeof answer,'string')
  return {answer,blocks}
 }
 return {answer:text}
}
export function projectView(arm,state){
 const p=arm==='C'?state.p:state
 const doc=p.versions.at(-1)
 const v={phase:current(p).name,version:doc.version,doc:arm==='A'?null:doc.content,chatPairs:p.messages.length/2}
 if(arm==='C'){
  validate(state)
  Object.assign(v,{revision:state.revision,goals:state.goals.map(x=>x.goal),inbox:state.inbox.length,issues:state.issues.length,decisions:state.decisions.map(d=>({scope:d.scope,value:d.value,status:d.status,steps:d.events.map(e=>e.status)})),patches:p.proposals.map(q=>q.status),reviews:state.reviews.map(x=>x.events)})
 }
 return v
}
// H5 adapter only. The metadata is never sent down the model wire.
export const operations=readJSON('inputs/operations.json')
const branch={BRANCH:'海报打样',PROPOSE:'费率讨论',APPROVE_AND_MERGE:'门槛评审'}
export function validateOps(ops){
 assert.equal(ops.length,cfg.users.length)
 for(const [i,x] of ops.entries()){
  assert.deepEqual(Object.keys(x).sort(),['operation','round'])
  assert.equal(x.round,i+1)
  assert.equal(x.operation,['INITIALIZE','BRANCH','PROPOSE','APPROVE_AND_MERGE','READ_ONLY','READ_ONLY'][i])
 }
}
export function params(x){
 assert.deepEqual(Object.keys(x).sort(),['id','previous','scope','value'])
 assert.equal(x.id,1)
 assert.ok(['threshold','fee'].includes(x.scope))
 assert.ok([x.value,x.previous].every(n=>Number.isSafeInteger(n)&&n>0))
 return {...x,kind:'approve',sync:true}
}
function isolate(c,input,reply){
 const s=structuredClone(validate(c))
 append(s.p,input,reply)
 s.revision++
 return validate(s)
}
function settled(s){
 validate(s)
 assert.equal(s.issues.length+s.inbox.length,0)
 assert.ok(!s.decisions.some(d=>['Approved','Pending Merge'].includes(d.status)))
}
export async function lifecycle(call,progress=()=>{},inspect=()=>{}){
 validateOps(operations)
 const states=[],answers={},log=[],arm='C+'
 let c
 for(const {round,operation} of operations){
  const input=cfg.users[round-1],readOnly=operation==='READ_ONLY'
  if(c)settled(c)
  if(Object.hasOwn(branch,operation))c=reduce(c,{type:'create',parent:c.main,name:branch[operation]})
  if(readOnly&&current(c.p).id!==c.main)c=reduce(c,{type:'select',id:c.main})
  const before=readOnly?structuredClone(c):null
  const view=readOnly?structuredClone(c):c
  if(readOnly)for(const m of log)append(view.p,m.input,m.reply)
  const snap=readOnly?formal(view,input):plan(operation==='INITIALIZE'?fresh('C'):view.p,{input},options({}))
  assert.equal(snap.sections.at(-1).content,input)
  const spec=cfg.specs[round-1]+extra('C',round)
  if(spec)snap.sections.splice(-1,0,{type:'application',role:'system',content:spec})
  async function route(kind,context_snapshot){
   assert.equal(context_snapshot.omitted??0,0)
   if(kind==='review')assert.equal(operation,'APPROVE_AND_MERGE')
   const payload=wire(cfg,context_snapshot.sections)
   assert.ok(!operations.some(x=>payload.includes(x.operation)))
   return await call({arm,round,kind,operation,label:label(arm,round,kind),context_snapshot,payload,sha256:sha(payload)})
  }
  const out=unpack('C',round,await route('normal',snap))
  const reply=answers[label(arm,round)]=out.answer
  switch(operation){
   case 'INITIALIZE': c=seed(out.blocks,reply);break
   case 'BRANCH': c=isolate(c,input,reply);break
   case 'PROPOSE':{
    // PROPOSE is authoritative. Read the proposed amount from the ordinary H4 response.
    const {proposedFee:value}=JSON.parse(reply)
    assert.ok(Number.isSafeInteger(value)&&value>0&&input.includes(String(value)+' 分'))
    const t=reduce(c,{type:'chat',input,reply})
    assert.equal(requestReview(t).items.length,1)
    const s=processReview(t,[{id:1,kind:'propose',scope:'fee',value,previous:null,sync:false}])
    assert.deepEqual(s.doc,c.doc)
    assert.equal(s.decisions.at(-1).status,'Proposed')
    c=s;break
   }
   case 'APPROVE_AND_MERGE':{
    const t=reduce(c,{type:'chat',input,reply})
    const req=requestReview(t)
    assert.equal(req.items.length,1)
    assert.equal(req.items[0].text,input)
    const content='从下面的单条订单规则变更原话中仅摘取参数。只返回一个 JSON 对象，字段 id（原始编号）、scope（免邮门槛填 threshold，未达门槛的运费填 fee）、value（新金额，整数分）、previous（明确替换的旧金额，整数分）。不确定、有歧义、超出范围的字段填 null。不要推测，不作意图分类，不使用工具。\n'+JSON.stringify(req.items[0])
    const x=JSON.parse(await route('review',{sections:[{type:'extract',role:'user',content}]}))
    assert.deepEqual(requestReview(t),req)
    const s=processReview(t,[params(x)])
    settled(s)
    assert.equal(s.p.versions.length,c.p.versions.length+1)
    assert.equal(s.p.proposals.at(-1).status,'accepted')
    c=s;break
   }
   case 'READ_ONLY':log.push({input,reply});assert.deepEqual(c,before);break
   default:throw Error('unknown operation')
  }
  settled(c)
  const item={arm,round,operation,...projectView('C',c),readOnlyLogPairs:log.length,readOnlyStateUnchanged:readOnly?true:null}
  states.push(item)
  inspect(structuredClone(c),item)
  await progress(item)
 }
 return {states,answers}
}
