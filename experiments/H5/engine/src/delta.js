// Pure transaction builder. A rejected edit returns the original document.
// The caller persists the candidate only after every check succeeds.
const copy=x=>structuredClone(x)
const eq=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
const requireOk=(x,reason)=>{if(!x)throw Error(reason)}
const valid=id=>typeof id==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,47}$/.test(id)&&!Object.hasOwn(Object.prototype,id)
const nonempty=x=>typeof x==='string'&&x.trim().length>0
export function block(id,text,deps=[]){return {id,text,deps:[...deps],status:'active'}}
function validate(blocks){
 const ids=new Set()
 for(const b of blocks){
  requireOk(valid(b.id)&&!ids.has(b.id),'非法或重复 ID '+b.id)
  ids.add(b.id)
  requireOk(nonempty(b.text)&&Array.isArray(b.deps)&&new Set(b.deps).size===b.deps.length,'无效区块 '+b.id)
  requireOk(['active','invalid'].includes(b.status),'状态错误')
 }
 const map=new Map(blocks.map(b=>[b.id,b]))
 const visiting=new Set(),done=new Set()
 function visit(id){
  requireOk(!visiting.has(id),'循环依赖 '+id)
  if(done.has(id))return
  visiting.add(id)
  for(const d of map.get(id).deps){
   requireOk(ids.has(d),'引用不存在 '+d)
   requireOk(map.get(id).status==='invalid'||map.get(d).status==='active','仍依赖失效区块 '+d)
   visit(d)
  }
  done.add(id);visiting.delete(id)
 }
 for(const id of ids)visit(id)
}
export function init(blocks){
 validate(blocks)
 return {versions:[{version:1,blocks:copy(blocks),reason:'创建',diff:[]}],used:blocks.map(b=>b.id)}
}
export const head=d=>d.versions.at(-1)
export function descendants(blocks,roots){
 const seen=new Set(roots)
 for(const key of seen)for(const b of blocks)if(b.status==='active'&&b.deps.includes(key))seen.add(b.id)
 return [...seen].filter(k=>!roots.includes(k))
}
export function diff(a,b){
 const before=new Map(a.map(x=>[x.id,x])),after=new Map(b.map(x=>[x.id,x]))
 return [...new Set([...before.keys(),...after.keys()])].filter(id=>!eq(before.get(id),after.get(id))).map(id=>({id,before:before.get(id)??null,after:after.get(id)??null}))
}
export function render(blocks){
 return blocks.map(b=>b.id+(b.status==='invalid'?' [已失效]':'')+(b.deps.length?' ← '+b.deps.join(','):'')+' | '+b.text).join('\n')
}
function append(doc,blocks,reason,extra={}){
 validate(blocks)
 const prev=head(doc),changes=diff(prev.blocks,blocks)
 if(!changes.length&&eq(prev.blocks,blocks))return {ok:true,doc,changes:[],pending:[]}
 const next={version:prev.version+1,blocks:copy(blocks),reason,diff:copy(changes),...copy(extra)}
 return {ok:true,changes,pending:[],doc:{versions:[...doc.versions,next],used:[...new Set([...doc.used,...blocks.map(b=>b.id)])]}}
}
export function restore(doc,base,target=head(doc).version-1){
 requireOk(base===head(doc).version,'版本冲突')
 const v=doc.versions.find(x=>x.version===target)
 requireOk(v,'目标版本不存在')
 return append(doc,v.blocks,'恢复到 v'+target,{restoredFrom:target})
}
export function apply(doc,request,policy={}){
 const {version,blocks}=head(doc),roots=policy.roots??[]
 const downstream=descendants(blocks,roots),scope=new Set([...roots,...downstream])
 const pending=new Set(scope)
 const reject=(reason,options=[])=>({ok:false,doc,changes:[],reason,pending:[...pending],options,downstream})
 try{
  requireOk(request.base===version,'版本冲突')
  requireOk(roots.every(id=>blocks.some(b=>b.id===id)||policy.insert?.includes(id)),'范围包含未知目标')
  const {ops,conflicts=[],links=[],checked=[],uncertain=[]}=request
  requireOk([ops,conflicts,links,checked,uncertain].every(Array.isArray),'修改协议错误')
  requireOk(ops.length>0&&ops.length<=128,'修改数量错误')
  // An inferred link is a claim to review, never an automatic grant of write access.
  for(const link of links){
   requireOk(valid(link.id)&&blocks.some(b=>b.id===link.id)&&nonempty(link.reason),'缺失语义依据')
   pending.add(link.id)
   if(!scope.has(link.id))return reject('新增语义影响需要确认 · '+link.reason)
  }
  if(uncertain.length||conflicts.length){
   for(const id of uncertain)pending.add(id)
   for(const c of conflicts)for(const id of c.ids||[])pending.add(id)
   return reject(conflicts.map(c=>c.reason).join(' / ')||'影响范围待验证',conflicts.flatMap(c=>c.options||[]))
  }
  const draft=copy(blocks),seen=new Set(),reviewed=new Map()
  for(const item of checked){
    requireOk(scope.has(item.id)&&nonempty(item.reason),'保留原文须说明依据')
    reviewed.set(item.id,item.reason)
  }
  for(const o of ops){
   const {op,id,text}=o
   if(op==='no-op'){requireOk(ops.length===1,'No-op 不得与修改混用');continue}
   requireOk(valid(id)&&!seen.has(id),'非法或重复操作 '+id);seen.add(id)
   const i=draft.findIndex(b=>b.id===id),b=draft[i]
   if(op==='insert'){
    requireOk(policy.insert?.includes(id)&&!doc.used.includes(id),'插入 ID 无权限或已使用 '+id)
    const pos=o.after==null?draft.length:draft.findIndex(x=>x.id===o.after)+1
    requireOk(o.after==null||pos>0,'插入位置无效')
    draft.splice(pos,0,block(id,text,o.deps??[]))
    continue
   }
   requireOk(b&&b.status==='active','目标缺失或已失效 '+id)
   requireOk(scope.has(id)&&!policy.locked?.includes(id),'越界修改 '+id)
   if(op==='replace'){
    requireOk(nonempty(text),'替换文字为空')
    if(o.before!==undefined)requireOk(o.before===b.text,'原文不一致 '+id)
    b.text=text
    if(o.deps!==undefined)b.deps=copy(o.deps)
   }else if(op==='delete')draft.splice(i,1)
   else if(op==='invalidate'){requireOk(nonempty(o.reason),'须说明失效原因');b.status='invalid';b.reason=o.reason}
   else throw Error('未知操作 '+op)
  }
  const changes=diff(blocks,draft),touched=changes.map(x=>x.id)
  const affected=descendants(blocks,touched)
  for(const id of affected)if(!touched.includes(id)&&!reviewed.has(id))return reject('下游未处理 '+id)
  for(const id of policy.required??[])requireOk(touched.includes(id),'目标未修改 '+id)
  for(const link of links)requireOk(touched.includes(link.id)||reviewed.has(link.id),'语义影响未处理 '+link.id)
  for(const b of blocks)if(!scope.has(b.id))requireOk(eq(b,draft.find(x=>x.id===b.id)),'无关区块变化 '+b.id)
  validate(draft)
  const problem=policy.check?.(draft,blocks,changes)
  if(problem)return reject(problem)
  return {...append(doc,draft,policy.reason||'增量修改',{ops,checked,links}),downstream}
 }catch(e){return reject(e.message)}
}
// Only an explicit local migration can structurally replace a document.
export function migrate(doc,base,blocks,{major,reason}={}){
 requireOk(base===head(doc).version,'版本冲突')
 requireOk(major===true&&nonempty(reason),'必须记录重大结构迁移原因')
 const live=head(doc).blocks.map(b=>b.id)
 requireOk(live.some(id=>!blocks.some(b=>b.id===id))&&blocks.some(b=>!doc.used.includes(b.id)),'普通文本修改请使用增量指令')
 requireOk(blocks.every(b=>live.includes(b.id)||!doc.used.includes(b.id)),'ID 重用')
 return append(doc,blocks,'结构迁移 · '+reason,{migration:true})
}
