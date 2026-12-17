// Use shell redirection to save either table. No model access.
import {readFileSync as read} from 'node:fs'
const {calls,rounds,compare}=JSON.parse(read('results/ledger.json'))
const rows=process.argv[2]==='calls'?calls:rounds.map(({cumulative,...r},i)=>({...r,...Object.fromEntries(Object.entries(cumulative).map(([k,v])=>['cumulative_'+k,v])),H4_C:compare.timeline[i].old,H4_C_cumulative:compare.timeline[i].oldCumulative,H4_C_minus_H5_cumulative:compare.timeline[i].delta}))
console.log(Object.keys(rows[0]).join(','))
for(const row of rows)console.log(Object.values(row).join(','))
