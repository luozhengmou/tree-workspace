import assert from 'node:assert/strict'
import {readFileSync as read} from 'node:fs'
import {cfg,lifecycle,operations,validateOps,params,sha,readJSON} from './protocol.mjs'
import {formal,reduce,processReview} from './engine/src/v05.js'
import {mark} from './scoring.mjs'
const root='evidence/H4/'
const manifests=read(root+'SHA256SUMS','utf8').trim().split('\n')
let checked=0
for(const line of manifests){
 const [h,n]=line.split('  ./')
 let path
 if(/^(engine\/|inputs\/(design|key).json|grade.mjs|fusion.mjs)/.test(n))path=n
 else if(/^(records\/C-|scoring.mjs|protocol.mjs|PROJECT_STATE.md|H4-Report.md|results\/ledger.json)/.test(n))path=root+n.replace('results/','')
 if(path){assert.equal(sha(read(path)),h,path);checked++}
}
assert.ok(checked>=20)
const rows=[],snapshots=[]
const fixture=tag=>readJSON(root+'records/C-'+tag+'.json')
const prev=JSON.parse(fixture('4-review').response).events.find(e=>e.kind==='approve')
const fixtureParams={id:1,scope:prev.scope,value:prev.value,previous:prev.previous}
const replay=await lifecycle(async req=>{
 const {label,round,operation,payload,sha256,kind}=req
 const loads=payload.includes('P0028｜')&&payload.includes('P1088｜')
 const normal=kind==='normal'
 const old=normal?fixture(round):null
 if(normal)assert.equal(payload,old.payload)
 else{
  assert.equal(round,4)
  assert.ok(payload.includes(cfg.users[3])&&!payload.includes(cfg.users[2]))
 }
 assert.equal(loads,round===2)
 rows.push({label,round,operation,kind,loads,fixturePayloadSHA256:sha256,identicalToH4Normal:normal?true:null})
 return normal?old.response:JSON.stringify(fixtureParams)
},undefined,s=>snapshots.push(s))
assert.deepEqual(rows.map(x=>x.label),['C+-1','C+-2','C+-3','C+-4','C+-4-review','C+-5','C+-6'])
assert.deepEqual(rows.filter(r=>r.kind==='review').map(r=>r.round),[4])
assert.ok(mark(replay).allOK)
assert.deepEqual(snapshots[4],snapshots[5])
assert.deepEqual(snapshots[0].goals,snapshots[5].goals)
assert.equal(snapshots[1].reviews.length,0)
assert.equal(snapshots[2].decisions.at(-1).status,'Proposed')
const unknown=structuredClone(operations);unknown[4].operation='UNSPECIFIED'
assert.throws(()=>validateOps(unknown))
const pending=reduce(snapshots[4],{type:'chat',input:cfg.users[3],reply:'pending'})
assert.throws(()=>formal(pending,cfg.users[5]))
assert.throws(()=>formal({...snapshots[4],goals:[]},cfg.users[5]))
assert.throws(()=>params({...fixtureParams,kind:'approve'}))
const old=reduce(snapshots[2],{type:'chat',input:cfg.users[3],reply:'review'})
assert.throws(()=>processReview(old,[params({...fixtureParams,previous:prev.previous+1})]))
assert.throws(()=>processReview(old,[params({...fixtureParams,value:prev.value+1})]))
const corrupted=structuredClone(old)
corrupted.doc.versions.at(-1).blocks.find(b=>b.id==='pay').text+='?'
assert.throws(()=>processReview(corrupted,[params(fixtureParams)]))
console.log(JSON.stringify({realCalls:0,modelTokens:0,plannedCalls:rows.length,rows,checkedH4Files:checked,source:'H4 C fixtures only, R4 projected parameters for offline replay only',guards:['unknown op','pending inbox','missing anchor','extra intent','wrong old amount','wrong new amount','corrupted document'],readOnlyExtraRequests:0,isolatedR4:true},null,2))
