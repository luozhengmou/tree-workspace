import {messagesForModel, check} from './context.js'

export function endpoint(base){
  const u=new URL(base)
  check((u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)))&&!u.username&&!u.password&&!u.search&&!u.hash,'Base URL 必须是 HTTPS 或本机 HTTP，且不能含凭证、查询或锚点')
  return u.href.replace(/\/+$/,'')+'/chat/completions'
}
export function openAI({base,key,transport=fetch}){
  const url=endpoint(base)
  return async (r,config,signal,emit,usage)=>{
    const body={model:r.model,messages:messagesForModel(r.context_snapshot),stream:true}
    if(config.include_usage)body.stream_options={include_usage:true}
    if(config.temperature!=null)body.temperature=config.temperature
    if(config.max_tokens!=null)body.max_completion_tokens=config.max_tokens
    const headers={'Content-Type':'application/json',Accept:'text/event-stream'}
    if(key)headers.Authorization='Bearer '+key
    const response=await transport(url,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',
      signal:AbortSignal.any([signal,AbortSignal.timeout(180000)])})
    r.provider_request_id=response.headers.get('x-request-id')
    check(response.ok,'模型 HTTP '+response.status+'，请核对服务地址、凭据、配额与参数')
    check(response.body,'模型未返回响应流')
    let rest='',finished=false,done=false
    const consume=line=>{
      if(!line.startsWith('data:'))return
      const value=line.slice(5).trim()
      if(!value)return
      if(value==='[DONE]'){done=true;return}
      let item
      try{item=JSON.parse(value)}catch{throw Error('无法解析供应商流式响应')}
      check(!item.error,'供应商返回错误事件')
      if(item.usage)usage(item.usage)
      const choice=item.choices?.[0]
      if(choice?.delta?.content)emit(choice.delta.content)
      if(choice?.finish_reason==='length')throw Error('输出达到长度限制，请调整参数')
      if(choice?.finish_reason==='content_filter')throw Error('供应商中止了输出')
      if(choice?.finish_reason)finished=true
    }
    for await(const chunk of response.body.pipeThrough(new TextDecoderStream())){
      const lines=(rest+chunk).split('\n')
      rest=lines.pop()
      for(const line of lines)consume(line)
      if(done)break
    }
    if(!done)consume(rest)
    check(done||finished,'响应流提前断开，结果未确认')
  }
}
