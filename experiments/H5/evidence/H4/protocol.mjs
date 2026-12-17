import {readFileSync} from 'node:fs'
import {randomUUID,createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createProject,change,current,options,plan} from './engine/src/workspace.js'
import {block,init,render,head} from './engine/src/delta.js'
import {begin,reduce,processReview,formal,validate} from './engine/src/v05.js'
import {semanticInput} from './engine/src/semantic.js'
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
export async function lifecycle(call,progress=()=>{}){
 let a=fresh('A'),b=fresh('B'),c
 const states=[],answers={}
 const route=async(arm,round,kind,snapshot)=>{
  const ctx=snapshot.sections,labelID=label(arm,round,kind)
  assert.equal(snapshot.omitted??0,0)
  if(kind==='normal'){
   const input=ctx.at(-1)
   assert.equal(input.content,cfg.users[round-1])
   const spec=cfg.specs[round-1]+extra(arm,round)
   if(spec) ctx.splice(-1,0,{type:'application',role:'system',content:spec})
   if(arm==='A')assert.equal(ctx.filter(x=>x.type==='history').length,2*(round-1))
  }
  const payload=wire(cfg,ctx)
  const text=await call({arm,round,kind,label:labelID,context_snapshot:snapshot,payload,sha256:sha(payload)})
  if(kind==='review')return JSON.parse(text).events
  const part=unpack(arm,round,text)
  answers[labelID]=part.answer
  return part
 }
 for(const [i,order] of cfg.order.entries()){
  const r=i+1,input=cfg.users[i]
  for(const arm of order){
   if(arm==='C'&&r>=2&&r<=4)c=reduce(c,{type:'create',parent:c.main,name:['海报打样','费率讨论','门槛评审'][r-2]})
   if(arm==='C'&&r===5)c=reduce(c,{type:'select',id:c.main})
   const p=arm==='A'?a:arm==='B'?b:r===1?fresh('C'):c.p
   const snap=arm==='C'&&r>=5?formal(c,input):plan(p,{input},options({}))
   const out=await route(arm,r,'normal',snap)
   if(arm==='C'){
    if(r===1)c=seed(out.blocks,out.answer)
    else c=reduce(c,{type:'chat',input,reply:out.answer})
    if(cfg.maintenanceRounds.includes(r)){
     const {sections}=semanticInput(c)
     const events=await route(arm,r,'review',{sections})
     c=processReview(c,events)
     assert.equal(c.issues.length,0,'语义歧义，禁止继续交付')
    }
   }else{
    append(p,input,out.answer)
    if(arm==='B'&&[1,4].includes(r)){
     change(b,{type:'edit',base:b.versions.length,content:out.document})
     change(b,{type:'create',name:r===1?'讨论与调整':'对账交付'})
    }
   }
   const item={arm,round:r,...projectView(arm,arm==='C'?c:p)}
   states.push(item)
   await progress(item)
  }
 }
 return {states,answers}
}
