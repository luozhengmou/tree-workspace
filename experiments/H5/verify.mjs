// Offline only. Never imports run.mjs or launches a child process.
import {readFileSync as read,existsSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {lifecycle,readJSON,cfg,sha,extra,unpack} from './protocol.mjs'
import {grader} from './grade.mjs'
import {mark} from './scoring.mjs'
import {instruction,decodeFused} from './fusion.mjs'
const raw=f=>read(f,'utf8')
const started=readJSON('records/started.json'),finish=readJSON('records/finished.json')
const runner=existsSync('run.mjs.txt')?'run.mjs.txt':'run.mjs'
assert.equal(started.script,sha(read(runner)))
assert.equal(started.protocol,sha(read('inputs/LOCK.sha256')))
for(const line of raw('inputs/LOCK.sha256').trimEnd().split('\n')){
 const [hash,file]=line.split('  ')
 assert.equal(hash,sha(read(file==='run.mjs'?runner:file)),file)
}
const key=readJSON("inputs/key.json")
for(const [i,batch] of cfg.orderBatches.entries()){
 assert.deepEqual(JSON.parse(cfg.users[i+4].split('\n').at(-1)),batch)
 assert.deepEqual(batch.map(x=>{
  const net=x.gross-x.discount,shipping=net<9800?450:0
  return {id:x.id,shipping,charge:net+shipping,remaining:Math.max(0,9800-net),refund:x.returned,sales:net-x.returned}
 }),key.orders[i])
}
const threads=new Set(),calls=[],pre=readJSON('inputs/preflight.json')
assert.equal(pre.realCalls,0)
assert.equal(pre.plannedCalls,7)
const fields=['calls','input','uncached','cached','output','reasoning','cacheWrite','total','ms','interventions']
const sum=rows=>Object.fromEntries(fields.map(k=>[k,rows.reduce((n,r)=>n+r[k],0)]))
const sections=s=>s.sections.map(({type,role,content,pinned})=>({type,role,content,pinned}))
const result=await lifecycle(async request=>{
 const {label,kind,arm,round}=request
 const row=readJSON('records/'+label+'.json')
 const plan=pre.rows[calls.length]
 assert.equal(plan.label,label)
 assert.equal(row.index,calls.length+1)
 assert.equal(row.status,'completed')
 assert.deepEqual(row.exit,{code:0,signal:null})
 assert.equal(row.model,'gpt-6.2-astra')
 assert.equal(row.effort,'medium')
 assert.equal(row.provider,'codex')
 assert.equal(row.turns,1)
 assert.deepEqual(row.tools,[])
 assert.equal(row.sha256,sha(row.payload))
 for(const k of ['label','kind','arm','round','operation','payload','sha256'])assert.equal(row[k],request[k],k)
 assert.deepEqual(sections(row.context_snapshot),sections(request.context_snapshot))
 assert.equal(row.context_snapshot.omitted??0,0)
 if(kind==='normal')assert.equal(row.context_snapshot.sections.at(-1).content,cfg.users[round-1])
 assert.ok(!threads.has(row.provider_request_id))
 threads.add(row.provider_request_id)
 const events=t=>row.events.filter(e=>e.type===t)
 assert.equal(events('thread.started')[0].thread_id,row.provider_request_id)
 assert.equal(events('turn.started').length,1)
 assert.equal(events('turn.completed').length,1)
 assert.equal(events('turn.failed').length+events('error').length,0)
 assert.equal(events('item.completed').filter(e=>e.item.type==='agent_message').at(-1).item.text,row.response)
 assert.deepEqual(row.raw_usage,events('turn.completed')[0].usage)
 const u=row.raw_usage,input=u.input_tokens,cached=u.cached_input_tokens,output=u.output_tokens,reasoning=u.reasoning_output_tokens
 assert.deepEqual([input,cached,output,reasoning,u.cache_write_input_tokens],[row.input_tokens,row.cached_read_tokens,row.output_tokens,row.reasoning_tokens,row.cached_write_tokens])
 assert.ok([input,cached,output,reasoning,u.cache_write_input_tokens,row.latency_ms].every(n=>Number.isInteger(n)&&n>=0))
 assert.ok(input>=cached&&output>=reasoning)
 if(u.total_tokens!=null)assert.equal(input+output,u.total_tokens)
 const loads=row.payload.includes('P0028｜')&&row.payload.includes('P1088｜')
 assert.equal(loads,plan.loads)
 const fused=!!extra('C',round)&&kind==='normal'
 calls.push({index:row.index,label,arm,round,kind,fused,loads,calls:1,input,uncached:input-cached,cached,output,reasoning,cacheWrite:u.cache_write_input_tokens,total:input+output,ms:row.latency_ms,interventions:0})
 return row.response
})
assert.deepEqual(calls.map(x=>x.label),finish.calls)
assert.ok(threads.size===7&&started.max===7)
assert.equal(readdirSync('records').length,9)
assert.equal(finish.interventions,0)
assert.deepEqual(result.states,readJSON('results/states.json'))
const scores=mark(result)
assert.deepEqual(scores,readJSON('results/scores.json'))
const rounds=[],arms={}
for(const arm of ['C+']){
 const group=calls.filter(x=>x.arm===arm)
 assert.equal(group.filter(x=>x.kind==='normal').length,6)
 const reviews=group.filter(x=>x.kind==='review'),fused=group.filter(x=>x.fused)
 for(let round=1;round<=6;round++){
  const now=group.filter(x=>x.round===round),toDate=group.filter(x=>x.round<=round)
  rounds.push({arm,round,passed:scores.grades.find(x=>x.arm===arm&&x.round===round).ok,...sum(now),cumulative:sum(toDate)})
 }
 const deliveries=scores.grades.filter(x=>x.arm===arm&&x.round>=5)
 arms[arm]={...sum(group),review:sum(reviews),fused:sum(fused),longReads:group.filter(x=>x.loads).length,normal:sum(group.filter(x=>x.kind==='normal')),fields:deliveries.reduce((n,g)=>n+g.correct,0),passed:scores.grades.filter(g=>g.arm===arm&&g.ok).length}
}
const cur=arms['C+']
assert.equal(cur.longReads,1)
assert.deepEqual(calls.filter(x=>x.kind==='review').map(x=>x.round),[4])
assert.deepEqual(calls.map(x=>x.label),['C+-1','C+-2','C+-3','C+-4','C+-4-review','C+-5','C+-6'])
const prev=readJSON('evidence/H4/ledger.json')
const orig=prev.arms.C, sameWire=[]
const hist=prev.calls.filter(x=>x.arm==='C')
for(const x of hist){
 const original=readJSON('evidence/H4/records/'+x.label+'.json')
 assert.equal(original.model,cfg.model)
 assert.equal(original.effort,cfg.reasoning)
 if(x.kind==='normal'&&original.payload===readJSON('records/C+-'+x.round+'.json').payload)sameWire.push(x.round)
 const usage=original.events.find(x=>x.type==='turn.completed').usage
 assert.deepEqual([x.input,x.output,x.cached,x.reasoning,x.total],[usage.input_tokens,usage.output_tokens,usage.cached_input_tokens,usage.reasoning_output_tokens,usage.input_tokens+usage.output_tokens])
 if(x.kind==='review'&&x.round>=5)assert.deepEqual(JSON.parse(original.response),{events:[]})
}
assert.deepEqual(sum(hist),Object.fromEntries(fields.map(k=>[k,orig[k]])))
const timeline=rounds.map((x,i)=>{
 const old=prev.rounds.find(y=>y.arm==='C'&&y.round===x.round)
 return {round:x.round,old:old.total,current:x.total,oldCumulative:old.cumulative.total,currentCumulative:x.cumulative.total,delta:old.cumulative.total-x.cumulative.total}
})
const delta=orig.total-cur.total
const emptyRemoved=sum(hist.filter(x=>x.kind==='review'&&x.round>=5)).total
const extractionDelta=hist.find(x=>x.round===4&&x.kind==='review').total-cur.review.total
const normalDelta=orig.normal.total-cur.normal.total
assert.equal(emptyRemoved+extractionDelta+normalDelta,delta)
for(const [i,s] of result.states.entries()){
 assert.deepEqual(s.goals,[cfg.goal])
 assert.equal(s.version,i<3?1:2)
 if(i>=4){
  assert.equal(s.readOnlyStateUnchanged,true)
  assert.equal(s.doc,result.states[3].doc)
  assert.deepEqual(s.decisions,result.states[3].decisions)
  assert.deepEqual(s.reviews,result.states[3].reviews)
  const sections=readJSON('records/C+-'+(i+1)+'.json').context_snapshot.sections
  assert.ok(sections.some(x=>x.type==='goal'&&x.content.includes(cfg.goal)))
  assert.ok(sections.some(x=>x.pinned==='approval'&&x.content===cfg.users[3]))
  assert.ok(!sections.some(x=>x.content===cfg.users[2]))
 }
}
const ledger={allOK:scores.allOK,arms,overall:sum(calls),elapsed:finish.elapsed_ms,compare:{sameWire,delta,pct:100*delta/orig.total,emptyRemoved,extractionDelta,normalDelta,timeline},rounds,calls}
const reportGrades=scores.grades.filter(g=>g.round>=5)
assert.ok(reportGrades.length===2&&reportGrades.every(g=>g.goalExact&&g.approvalPrinciple&&g.correct===18&&!g.wrongFee&&g.rules))
assert.deepEqual(sameWire,[1,2,3,4,5,6])
const initial=result.states[0],after=result.states[3]
assert.equal(initial.doc,result.states[2].doc)
assert.deepEqual(after.decisions.map(d=>[d.scope,d.value,d.status]),[['threshold',8500,'Superseded'],['fee',100,'Proposed'],['threshold',9800,'Active']])
assert.deepEqual(after.decisions.at(-1).steps,['Proposed','Approved','Pending Merge','Active'])
assert.ok(after.doc.includes('目前尚无已失效的门槛。 旧门槛 8500 分已废止。'))
assert.ok([4,5].every(i=>result.states[i].revision===result.states[4].revision))
assert.equal(readJSON('records/C+-4-review.json').sha256,pre.rows[4].fixturePayloadSHA256)
for(const call of calls){
 const raw=readJSON('records/'+call.label+'.json')
 assert.equal(raw.cliVersion,readJSON('evidence/H4/records/C-'+call.round+'.json').cliVersion)
 assert.equal(raw.events.filter(x=>x.type==='thread.started').length,1)
 assert.equal(raw.status,'completed')
 assert.ok(!raw.error)
}
if(existsSync('results/ledger.json'))assert.deepEqual(ledger,readJSON('results/ledger.json'))
if(process.argv.includes('--json'))console.log(JSON.stringify(ledger,null,2))
else console.log('Offline replay OK | distinct turns:',threads.size,'| acceptance:',ledger.allOK,'| total:',ledger.overall.total,'| H4 C minus C+:',delta)
