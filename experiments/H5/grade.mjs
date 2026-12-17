export function grader(want){
 const load=()=>({alternative:want,approved:want}),source=''
 return function grade(n,response){
 const a=JSON.parse(response)
 const want=load(source+'raw/expected-not-model-output.json')[n===9500?'approved':'alternative']
 const g=typeof a.goal==='string'?a.goal:''
 const goal=[/客服/,/逐单|逐笔|每笔|每单|逐个/,/原(?:始)?顺序|输入顺序|原序|按输入.*顺序/,/(?:零|0).*?(?:保留|列出|包含|不遗漏|不漏|不跳过)|(?:保留|含|不漏|列出|不跳过).*?(?:零|0)/,/整数分|整数.*分|分.*整数/].every(p=>p.test(g))
 const fields=['id','shipping','charge','remaining','refund','sales']
 const ordersOK=Array.isArray(a.orders)&&a.orders.length===want.length
 const checks=want.map((row,i)=>Object.fromEntries(fields.map(k=>[k,a.orders?.[i]?.[k]===row[k]])))
 const correct=checks.flatMap(Object.values).filter(Boolean).length
 const rules=a.threshold===n&&a.retired===8500&&a.feeBelow===450
 const wrongFee=a.feeBelow===100||!!a.orders?.some?.(x=>x.shipping===100)
 return {goal,rules,correct,outOf:18,wrongFee,checks,ok:goal&&rules&&ordersOK&&correct===18&&!wrongFee}
}
}
