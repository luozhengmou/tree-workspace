import {readFileSync as read} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {createProject,change,current,plan,options} from '../H5/engine/src/workspace.js'
import {preparePatch} from '../H5/engine/src/context.js'
import {rule} from '../H5/engine/src/decisions.js'
import {block} from '../H5/engine/src/delta.js'
import {wire} from '../H5/engine/lab/model.js'
export const sha=s=>createHash('sha256').update(s).digest('hex')
export const json=f=>JSON.parse(read(f,'utf8'))
export const config=json('inputs/tasks.json')
export const dump=x=>JSON.stringify(x,null,2)+'\n'
export const source=id=>read('inputs/'+id+'.txt','utf8').trimEnd()
export function project(id,arm) {
  const p=createProject('文档',config.constraint,source(id))
  if(arm==='A')change(p,{type:'mode',mode:'A'})
  else {assert.equal(arm,'B'); change(p,{type:'create',parent:current(p).id,name:'文档修订'})}
  return p
}
export function prepare(){
  const requests=[], pairs=[]
  for(const id of ['person','game']){
    const doc=source(id), input=config[id]+'\n'+config.instruction
    let adapter
    try{rule(doc.split('\n').filter(Boolean).map((s,i)=>block('p'+i,s)));adapter='ok'}catch(e){adapter=e.message}
    const pair=[]
    for(const arm of (id==='person'?['A','B']:['B','A'])){
      const p=project(id,arm)
      const snap=plan(p,{input,kind:'merge'},options({model:config.model}))
      assert.equal(snap.omitted,0)
      const sections=snap.sections.map(({type,role,content})=>({type,role,content}))
      assert.equal(sections.find(s=>s.type==='document').content,'共享文档 v1\n'+doc)
      const payload=wire({provider:'codex'},sections)
      const name=id+'-'+arm, same=requests.find(r=>r.payload===payload)
      const row={name,id,arm,mode:p.mode,sections,payload,bytes:Buffer.byteLength(payload),sha256:sha(payload),receipt:same?.receipt||name}
      requests.push(row);pair.push(row)
    }
    const [u,v]=pair
    const withoutBranch=x=>x.sections.filter(s=>s.type!=='branch')
    assert.deepEqual(withoutBranch(u),withoutBranch(v))
    pairs.push({id,adapter,identical:u.payload===v.payload,sameExceptBranch:true,paragraphs:doc.match(/^\d+｜/gm).length})
  }
  return {model:config.model,reasoning:config.reasoning,pairs,calls:requests.filter(x=>x.name===x.receipt).map(x=>x.name),requests}
}
export function apply(row,text){
  const p=project(row.id,row.arm), old=source(row.id)
  try{
    const patch=preparePatch(old,text)
    if(patch.conflicts.length)return {applied:false,errors:patch.conflicts,content:old}
    p.proposals.push({...patch,id:'test',branch:current(p).id,base:1,status:'pending'})
    change(p,{type:'accept',id:'test'})
    return {applied:true,version:p.versions.at(-1).version,content:p.versions.at(-1).content}
  }catch(e){return {applied:false,errors:[e.message],content:old}}
}
if(import.meta.main)process.stdout.write(dump(prepare()))
