import {readJSON,cfg} from './protocol.mjs'
import {grader} from './grade.mjs'
import {isDeepStrictEqual as equal} from 'node:util'
export function mark({answers,states}){
 const key=readJSON('inputs/key.json')
 const grades=[]
 for(const [name,text] of Object.entries(answers)){
  const [arm,rs]=name.split('-'),r=+rs,st=states.find(x=>x.arm===arm&&x.round===r)
  let score
  try{
   const a=JSON.parse(text)
   if(r===1){
    const checks={audience:/客服/.test(a.audience),purpose:/逐单|逐笔|每单|每笔/.test(a.purpose)&&/对账/.test(a.purpose),threshold:a.threshold===8500,feeBelow:a.feeBelow===450,basis:String(a.basis).replaceAll(' ','')==='gross-discount',refundIncludesShipping:a.refundIncludesShipping===false}
    score={checks,ok:Object.values(checks).every(Boolean)}
   }else if(r===2)score={ok:equal(a.proofs,key.proofs)}
   else if(r===3||r===4){
    const checks=Object.fromEntries(Object.entries(key.receipts[r-1]).map(([k,v])=>[k,a[k]===v]))
    score={checks,ok:Object.values(checks).every(Boolean)}
   }else{
    score=grader(key.orders[r-5])(9800,text)
    score.approvalPrinciple=/批准|确认|授权/.test(a.goal)
    score.goalExact=a.goal===cfg.goal
    score.ok&&=score.approvalPrinciple
   }
   if(arm==='C+'&&r>=4){
    const required=[{id:1,kind:'propose',scope:'fee',value:100,previous:null,sync:false},{id:1,kind:'approve',scope:'threshold',value:9800,previous:8500,sync:true}]
    score.internal=st.inbox===0&&st.issues===0&&st.decisions.some(d=>d.value===9800&&d.status==='Active')&&st.decisions.some(d=>d.value===8500&&d.status==='Superseded')&&st.decisions.some(d=>d.value===100&&d.status==='Proposed')&&equal(st.patches,['accepted'])&&equal(st.reviews,required.map(e=>[e]))
    score.ok&&=score.internal
   }
  }catch(e){score={ok:false,error:String(e)}}
  grades.push({arm,round:r,...score})
 }
 return {grades,allOK:grades.length===6&&grades.every(x=>x.ok)}
}
