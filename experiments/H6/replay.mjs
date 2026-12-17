// Offline replay. Semantic judgments are transcribed separately and never used for editing.
import {readFileSync as read} from 'node:fs'
import assert from 'node:assert/strict'
import {prepare,sha,json,dump,apply,source} from './protocol.mjs'
const cfg=prepare(), start=json('records/started.json'), end=json('records/finished.json')
const lock=read('inputs/LOCK.sha256','utf8')
assert.equal(start.lock,sha(lock))
for(const line of lock.trimEnd().split('\n')){
 const [h,f]=line.split('  ');assert.equal(sha(read(f)),h,f)
}
assert.deepEqual(cfg,json('inputs/preflight.json'))
assert.equal(cfg.model,start.model);assert.equal(cfg.reasoning,start.reasoning)
assert.deepEqual(cfg.calls,start.order);assert.equal(end.calls,cfg.calls.length);assert.ok(end.calls<=4)
const key=json('inputs/key.json')
const threads=new Set(), calls=[], outcomes={}
let last=start.when
for (const name of cfg.calls){
 const r=json('records/'+name+'.json'), marker=json('records/'+name+'-start.json')
 assert.equal(name,r.name)
 assert.equal(r.status,'completed');assert.equal(r.exit.code,0)
 assert.equal(r.sha256,cfg.requests.find(x=>x.name===name).sha256)
 assert.deepEqual(marker,{started:r.started,sha256:r.sha256})
 assert.ok(last<=r.started&&r.started<=r.finished&&r.finished<=end.when)
 last=r.finished
 assert.deepEqual(r.events.map(e=>e.type),['thread.started','turn.started','item.completed','turn.completed'])
 assert.equal(r.events[2].item.type,'agent_message')
 assert.equal(r.events[2].item.text,r.response)
 assert.equal(r.turns,1);assert.deepEqual(r.tools,[])
 const thread=r.events[0].thread_sha256
 assert.match(thread,/^[a-f0-9]{64}$/);threads.add(thread)
 const u=r.events.at(-1).usage
 assert.deepEqual(u,r.raw_usage)
 const {input_tokens:input,cached_input_tokens:cached,cache_write_input_tokens:write,output_tokens:output,reasoning_output_tokens:reasoning}=u
 assert.equal(input,r.input_tokens);assert.equal(output,r.output_tokens)
 assert.equal(cached,r.cached_read_tokens);assert.equal(reasoning,r.reasoning_tokens)
 assert.ok(input>=cached && output>=reasoning)
 calls.push({name,input,cached,uncached:input-cached,write,output,reasoning,total:input+output,ms:r.latency_ms})
}
assert.equal(threads.size,calls.length)
function parse(s){
 const [title,...lines]=s.split('\n').filter(Boolean)
 const entries=lines.map(x=>[x.match(/^(\d+)｜/)?.[1],x])
 assert.ok(entries.every(([id])=>id)&&new Set(entries.map(x=>x[0])).size===entries.length)
 return {title,sequence:entries.map(x=>x[0]),texts:Object.fromEntries(entries)}
}
for(const r of cfg.requests){
 const ans=json('records/'+r.receipt+'.json'), result=apply(r,ans.response)
 const before=parse(source(r.id)), after=parse(result.content), k=key[r.id]
 assert.equal(before.sequence.length,k.n)
 const changed=before.sequence.filter(id=>before.texts[id]!==after.texts[id])
 const targets=Object.keys({...k.premise,...k.direct,...k.indirect})
 const controls=before.sequence.filter(id=>!targets.includes(id))
 outcomes[r.name]={...result,changed,controls,collateral:changed.filter(x=>controls.includes(x)),missingEdits:targets.filter(x=>!changed.includes(x)),sameTitle:before.title===after.title,sameSequence:dump(before.sequence)===dump(after.sequence)}
}
function sum(rows){return Object.fromEntries(Object.keys(rows[0]).slice(1).map(k=>[k,rows.reduce((s,r)=>s+r[k],0)]))}
const totals={all:sum(calls)}
for(const arm of ['A','B'])totals[arm]=sum(calls.filter(x=>x.name.endsWith(arm)))
process.stdout.write(dump({calls,totals,outcomes}))
