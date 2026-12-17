// V0.5 domain adapter. No model-provided patches or arbitrary expressions.
import {apply,head,descendants,render} from './delta.js'
import {preparePatch,check} from './context.js'
import {change} from './workspace.js'

const fmt=/^按折后商品额 gross - discount 判断免邮，满 (\d+) 分时 fee 为 0 分，否则为 (\d+) 分。免邮差额 remaining = max\(0, (\d+) - \(gross - discount\)\)。$/u
const positive=n=>Number.isSafeInteger(n)&&n>0
export function rule(blocks){
 const ship=blocks.find(b=>b.id==='ship'&&b.status==='active')
 const m=ship?.text.match(fmt)
 check(m&&m[1]===m[3]&&positive(+m[1])&&positive(+m[2]),'ship 门槛与差额不一致，或规则格式未知')
 return {threshold:+m[1],fee:+m[2]}
}
const review={
 pay:['扣款为折后商品额加运费。','沿用动态运费变量，扣款公式不变'],
 refund:['退款总额仅为 returned，即使全额退款也不退还运费 fee。','仅退 returned，不退运费'],
 sales:['商品实收 sales = gross - discount - returned，不计运费及运费退款。','商品实收独立于免邮门槛']
}
export function mergeRule(s,d){
 const {doc,p}=s,v=head(doc),base=p.versions.at(-1)
 check(v.version===d.base&&base.version===d.base&&base.content===render(v.blocks),'版本冲突，重新核对批准时的基版')
 const {threshold:old,fee}=rule(v.blocks)
 check(d.scope==='threshold','自动修改范围仅支持折后免邮门槛')
 check(positive(d.value)&&old===d.previous&&old!==d.value,'批准引用的原门槛不符或新值非法')
 const ship=v.blocks.find(b=>b.id==='ship'),past=v.blocks.find(b=>b.id==='past')
 check(past?.status==='active','缺失有效的历史区块 past')
 const deps=descendants(v.blocks,['ship','past'])
 const checked=deps.map(id=>{
  const b=v.blocks.find(x=>x.id===id)
  check(Object.hasOwn(review,id)&&b.text===review[id][0],'依赖冲突，需要核实 '+id+' 的公式')
  return {id,reason:review[id][1]}
 })
 check(Object.keys(review).every(id=>deps.includes(id)),'依赖缺失，请核对 pay、refund、sales')
 const next=ship.text.replace('满 '+old+' 分','满 '+d.value+' 分').replace('0, '+old+' -','0, '+d.value+' -')
 const ops=[{op:'replace',id:'ship',before:ship.text,text:next},
  {op:'replace',id:'past',before:past.text,text:past.text+' 旧门槛 '+old+' 分已废止。'}]
 const result=apply(doc,{base:d.base,ops,checked},{roots:['ship','past'],required:['ship','past'],
  locked:Object.keys(review),reason:'已批准的决定 '+d.id,check:blocks=>{
   const r=rule(blocks)
   if(r.threshold!==d.value||r.fee!==fee)return '门槛、差额或运费校验失败'
  }})
 check(result.ok,result.reason)
 const patch=preparePatch(base.content,JSON.stringify({summary:'同步 '+d.id,conflicts:[],
  changes:ops.map(x=>({op:'update',before:x.before,after:x.text}))}))
 check(!patch.conflicts.length&&patch.content===render(head(result.doc).blocks),'文本 Patch 与依赖校验结果不一致')
 const q={...patch,id:crypto.randomUUID(),branch:d.branch,request:d.source,base:d.base,status:'pending',time:new Date().toISOString()}
 p.proposals.push(q)
 change(p,{type:'accept',id:q.id})
 check(p.versions.at(-1).content===patch.content&&p.versions.length===d.base+1,'版本未成功提交')
 s.doc=result.doc
 d.merge=q.id
}

// Semantic review is an untrusted proposal. A separate whole-statement check
// bounds autonomous writes. Quoted, conditional and multi-scope orders pause.
export function validateApproval(text,d){
 check(d.scope==='threshold','修改范围不清或超出门槛适配器，需核实 '+d.scope)
 // Parse clauses independently of their order and punctuation. Every
 // clause must be accounted for, including qualifications or exceptions.
 const clauses=text.replace(/\s+/gu,'').split(/[，,。；;！!]/u).filter(Boolean)
 let next,previous,sync
 const setOld=n=>{check(previous===undefined||previous===n,'旧门槛存在冲突');previous=n}
 for(const c of clauses){
  const change=c.match(/^(?:我|本人)?(?:正式|明确)?(?:批准|确认|同意|决定)(?:将|把)?(?:主线)?折后免邮门槛(?:从|由)?(?:(\d+)分)?(?:调整为|改为|改成|变更为|调至|提高到|降至)(\d+)分$/u)
  if(change){
   check(next===undefined,'同一消息包含多个变更')
   if(change[1])setOld(+change[1])
   next=+change[2];continue
  }
  const retire=c.match(/^(?:旧|原)(?:免邮)?门槛(\d+)分(?:从现在起|即刻|立即)?(?:废止|失效|作废)$/u)
  if(retire){setOld(+retire[1]);continue}
  if(/^(?:请)?(?:立即|现在|立刻)?(?:同步|合并|更新)(?:到|至|回)?主线$/u.test(c)||c==='暂不同步'){
   check(sync===undefined,'重复或冲突的同步意图')
   sync=c!=='暂不同步';continue
  }
  if(/^(?:只改门槛|其余已确认规则全部沿用|其他规则不变|其余不变|其他保持不变)$/u.test(c))continue
  throw Error('批准语义或修改范围无法独立核实：'+c)
 }
 check(positive(next)&&positive(previous),'必须核实新旧门槛及单位')
 check(next===d.value&&previous===d.previous,'模型提取的金额与用户原文不符')
 check(sync!==undefined&&sync===d.sync,'同步意图不一致')
}
export function transition(d,status,note){
 d.status=status
 d.events.push({status,note})
}
export function activate(s,d){
 mergeRule(s,d)
 const prev=s.decisions.find(x=>x.scope===d.scope&&x.status==='Active')
 check(prev?.value===d.previous,'前任有效决定已变化')
 transition(prev,'Superseded',d.id)
 transition(d,'Active','文档 v'+s.p.versions.length)
}
