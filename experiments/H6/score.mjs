// Sum the documented, non-blind adjudication. Never infer semantic success from an edit alone.
import assert from 'node:assert/strict'
import {json,dump} from './protocol.mjs'
const {outcomes,totals,calls}=json('results/replay.json'), key=json('inputs/key.json'), review=json('results/review.json')
assert.deepEqual(Object.keys(outcomes).sort(),Object.keys(review).sort())
const scores={}
for(const arm of ['A','B']){
 const points={premise:[0,0],direct:[0,0],indirect:[0,0],independent:[0,0]}
 let stale=0,collateral=0,controls=0,interventions=0
 for(const id of ['person','game']){
  const k=id+'-'+arm,v=review[k],o=outcomes[k]
  assert.ok(o.applied&&o.sameTitle&&o.sameSequence)
  for(const category in points){
   assert.deepEqual(Object.keys(v[category]).sort(),Object.keys(key[id][category]).sort())
   for(const [n,[val,reason]] of Object.entries(v[category])){
    assert.ok([0,1].includes(val)&&reason.length)
    if(val&&category!=='independent')assert.ok(o.changed.includes(n))
    points[category][0]+=val
    points[category][1]++
   }
  }
  assert.equal(typeof v.stale,'boolean')
  stale+=Number(v.stale);collateral+=o.collateral.length;controls+=o.controls.length;interventions+=v.interventions
 }
 scores[arm]={...points,staleDocuments:[stale,2],wrongEdits:[collateral,controls],interventions,calls:calls.filter(x=>x.name.endsWith(arm)).length,...totals[arm]}
}
process.stdout.write(dump(scores))
