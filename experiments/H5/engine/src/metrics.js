const fields=['input_tokens','output_tokens','total_tokens','cached_read_tokens','cached_write_tokens','reasoning_tokens']
export function usageOf(raw) {
  const values=[raw?.prompt_tokens,raw?.completion_tokens,raw?.total_tokens,
    raw?.prompt_tokens_details?.cached_tokens,raw?.prompt_tokens_details?.cache_write_tokens,
    raw?.completion_tokens_details?.reasoning_tokens]
  return Object.fromEntries(fields.map((f,i)=>[f,Number.isSafeInteger(values[i])&&values[i]>=0?values[i]:null]))
}
export function costOf(r,pricing) {
  const {input_tokens:i,output_tokens:o,cached_read_tokens:c,cached_write_tokens:w}=r
  if(i==null||o==null||pricing.input==null||pricing.output==null)return null
  const read=pricing.read??pricing.input,write=pricing.write??pricing.input
  if((read!==pricing.input&&c==null)||(write!==pricing.input&&w==null)||(c??0)+(w??0)>i)return null
  return (pricing.input*i+pricing.output*o+(read-pricing.input)*(c??0)+(write-pricing.input)*(w??0))/1e6
}
export function stats(rows) {
  const sum=(key,items=rows)=>items.length&&items.every(r=>r[key]!=null)?items.reduce((n,r)=>n+r[key],0):null
  const real=rows.filter(r=>r.provider!=='mock')
  const input=sum('input_tokens',real),cached=sum('cached_read_tokens',real)
  const start=Math.min(...rows.map(r=>Date.parse(r.timestamp)))
  const end=Math.max(...rows.map(r=>Date.parse(r.timestamp)+(r.latency_ms??0)))
  return {count:rows.length,real:real.length,input,output:sum('output_tokens',real),
    uncached:input!=null&&cached!=null?input-cached:null,hit:input&&cached!=null?cached/input:null,
    cost:sum('estimated_cost',real),latency:sum('latency_ms'),elapsed:rows.length?end-start:null}
}
export function csv(rows){
  const escapeCell=v=>{
    let s=v==null?'':typeof v==='object'?JSON.stringify(v):String(v)
    if(/^\s*[=+@\-\t\r]/.test(s))s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }
  const keys=[...new Set(rows.flatMap(Object.keys))]
  return '\uFEFF'+[keys,...rows.map(row=>keys.map(k=>row[k]))].map(r=>r.map(escapeCell).join(',')).join('\r\n')
}
