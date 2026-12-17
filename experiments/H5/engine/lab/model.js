import {spawn} from 'node:child_process'
import {existsSync, mkdirSync, mkdtempSync, rmdirSync, writeFileSync, renameSync, readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID,randomInt,createHash} from 'node:crypto'
import {openAI,endpoint} from '../src/openai.js'
import {costOf,usageOf} from '../src/metrics.js'

export const root=fileURLToPath(new URL('../',import.meta.url))
export const dir=join(root,'data','lab')
export const iso=()=>new Date().toISOString()
export const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const bundled='/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'
const executable=existsSync(bundled)?bundled:'codex'
export function configure(){
  process.umask(0o077)
  if(existsSync(root+'.env'))process.loadEnvFile(root+'.env')
  mkdirSync(dir,{recursive:true,mode:0o700})
  const e=process.env
  const provider=e.TREE_LAB_PROVIDER||'codex'
  if(!['codex','api'].includes(provider))throw Error('TREE_LAB_PROVIDER 仅支持 codex 或 api')
  const price=k=>{
    if(!e[k]?.trim())return null
    const x=Number(e[k]); if(!Number.isFinite(x)||x<0)throw Error(k+' 价格无效')
    return x
  }
  const config={provider,protocol:'text-only-v2',model:provider==='api'?(e.TREE_MODEL||'gpt-4.1-mini'):(e.TREE_CODEX_MODEL||null),
    base:provider==='api'?(e.TREE_BASE_URL||'https://api.openai.com/v1'):null,
    pricing:provider==='api'?{input:price('TREE_PRICE_IN'),output:price('TREE_PRICE_OUT'),read:price('TREE_PRICE_READ'),write:price('TREE_PRICE_WRITE')}:{},
    scope:provider==='api'?'请求':'CLI 轮次'}
  if(config.base)endpoint(config.base)
  return config
}
export function save(obj){
  const name=join(dir,obj.id+'.json')
  const tmp=name+'.'+randomUUID()+'.tmp'
  writeFileSync(tmp,JSON.stringify(obj))
  renameSync(tmp,name)
}
export function load(id){
  if(!/^(probe|run)-[a-f0-9-]{36}$/.test(id))throw Error('实验编号无效')
  return JSON.parse(readFileSync(join(dir,id+'.json'),'utf8'))
}
export function wire(config,sections){
  const messages=sections.map(({role,content})=>({role,content}))
  return config.provider==='api'?messages:messages.map(m=>'【'+m.role+'】\n'+m.content).join('\n\n')
}
function cli(args,input,cwd,abort,onEvent){
  return new Promise((resolve,reject)=>{
    if(abort.aborted)return reject(Error('已停止'))
    const env={...process.env}
    delete env.TREE_API_KEY
    const proc=spawn(executable,args,{cwd,env,stdio:['pipe','pipe','pipe']})
    let buf='',diagnostic='',out='',ended=false
    const stop=()=>{proc.kill('SIGTERM');setTimeout(()=>{if(!ended)proc.kill('SIGKILL')},3000).unref()}
    abort.addEventListener('abort',stop,{once:true})
    proc.on('error',()=>reject(Error('无法启动 Codex CLI，请检查本机安装')))
    proc.stdin.on('error',()=>{})
    proc.stderr.setEncoding('utf8')
    proc.stdout.setEncoding('utf8')
    proc.stderr.on('data',s=>{diagnostic=(diagnostic+s).slice(-3000)})
    const parse=line=>{
      if(!onEvent)return
      try{onEvent(JSON.parse(line))}catch{}
    }
    proc.stdout.on('data',part=>{
      if(!onEvent)out=(out+part).slice(-500)
      else {
        const lines=(buf+part).split('\n');buf=lines.pop()
        for(const line of lines)parse(line)
      }
    })
    proc.on('close',code=>{
      ended=true;abort.removeEventListener('abort',stop)
      parse(buf)
      if(abort.aborted)return reject(Error('已停止或超时'))
      if(code!==0){
        const reason=/Operation not permitted/i.test(diagnostic)?'操作系统拒绝初始化（EPERM）':/not logged|authenticat/i.test(diagnostic)?'请检查 ChatGPT 登录':'退出码 '+code+'，请检查登录、额度与网络'
        return reject(Error('Codex CLI · '+reason))
      }
      resolve(onEvent?null:out+' '+diagnostic)
    })
    proc.stdin.end(input)
  })
}
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null
export function parseCodex(row,event){
  if(event.type==='thread.started')row.provider_request_id=event.thread_id??null
  if(event.type==='turn.started')row.turns++
  if(event.type==='turn.completed'){
    const u=event.usage||{}
    row.raw_usage=u
    Object.assign(row,{input_tokens:count(u.input_tokens),output_tokens:count(u.output_tokens),
      cached_read_tokens:count(u.cached_input_tokens),cached_write_tokens:count(u.cache_write_input_tokens??u.cached_write_tokens),
      total_tokens:count(u.total_tokens),reasoning_tokens:count(u.reasoning_output_tokens)})
  }
  if(event.type==='turn.failed')row.failed_turn=true
  if(event.type==='item.completed'){
    const x=event.item
    if(x?.type==='agent_message')row.response=x.text
    if(['command_execution','mcp_tool_call','web_search','file_change','collab_tool_call'].includes(x?.type))row.tools.push(x.type)
  }
}
export function modelRow(config,sections,label){
  return {id:randomUUID(),label,kind:'model',status:'running',timestamp:iso(),provider:config.provider,
    model:config.model,context_snapshot:{sections},payload:wire(config,sections),response:'',provider_request_id:null,
    ...usageOf(null),raw_usage:null,estimated_cost:null,latency_ms:null,tools:[],turns:0,error:null}
}
export async function invoke(config,row,signal,update=()=>{}){
  const start=Date.now()
  const abort=AbortSignal.any([signal,AbortSignal.timeout(180000)])
  try{
    if(config.provider==='codex'){
      const cwd=mkdtempSync(join(tmpdir(),'tree-lab-'))
      try{
        const login=await cli(['login','status'],'',cwd,abort)
        if(!/Logged in using ChatGPT/i.test(login))throw Error('请先通过 ChatGPT 登录本机 Codex')
        const args=['exec','--json','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--disable','shell_tool','--disable','unified_exec']
        if(config.model)args.push('--model',config.model)
        await cli([...args,'-'],row.payload,cwd,abort,e=>{parseCodex(row,e);if(e.type==='turn.completed')update()})
        if(row.failed_turn||row.turns>1||row.tools.length)throw Error('轮次异常或发生额外工具操作，保留用量并中止')
      }finally{try{rmdirSync(cwd)}catch{}}
    }else{
      const key=process.env.TREE_API_KEY
      if(!key&&!['127.0.0.1','localhost','[::1]'].includes(new URL(config.base).hostname))throw Error('未配置 API 凭据')
      const adapter=openAI({base:config.base,key})
      await adapter(row,{include_usage:true},abort,x=>{row.response+=x},u=>{
        row.raw_usage=u;Object.assign(row,usageOf(u));update()
      })
    }
    if(!row.response?.trim()||!(row.input_tokens>0&&row.output_tokens>0))throw Error('缺少有效回答或实际输入、输出计数')
    if(row.cached_read_tokens>row.input_tokens)throw Error('缓存计数超过输入量')
    row.status='completed'
  }catch(e){
    row.status=signal.aborted?'stopped':'failed'
    row.error=e.message
    throw e
  }finally{
    row.latency_ms=Date.now()-start
    row.estimated_cost=config.provider==='api'?costOf(row,config.pricing):null
    update()
  }
}
export function newProbe(config){
  const a=randomInt(20,120),b=randomInt(11,51),nonce=randomUUID().slice(0,8)
  const sections=[{type:'system',role:'system',content:'只返回一行 JSON，不用工具，不读写任何文件。'},
    {type:'input',role:'user',content:'咖啡店每杯 '+a+' 元，日销 '+b+' 杯，营业 30 天。返回 {"code":"'+nonce+'","revenue":月营业额整数}。'}]
  return {id:'probe-'+randomUUID(),type:'probe',config,started:iso(),status:'running',expected:{code:nonce,revenue:a*b*30},row:modelRow(config,sections,'用量校验')}
}
export function passed(probe,config){
  if(!probe||probe.type!=='probe'||probe.status!=='verified'||digest(config)!==digest(probe.config))return false
  const r=probe.row
  if(!r||!['codex','api'].includes(config.provider))return false
  try{
    const answer=JSON.parse(r.response)
    if(!probe.expected||answer.code!==probe.expected.code||answer.revenue!==probe.expected.revenue||r.provider!==config.provider)return false
  }catch{return false}
  if(config.provider==='codex'&&(r.raw_usage?.input_tokens!==r.input_tokens||r.raw_usage?.output_tokens!==r.output_tokens))return false
  if(config.provider==='api'&&(r.raw_usage?.prompt_tokens!==r.input_tokens||r.raw_usage?.completion_tokens!==r.output_tokens))return false
  return r.status==='completed'&&r.input_tokens>0&&r.output_tokens>0&&!!r.raw_usage&&Date.now()-Date.parse(probe.finished)<24*3600000
}
export async function verify(probe,signal){
  save(probe)
  try{
    await invoke(probe.config,probe.row,signal,()=>save(probe))
    const answer=JSON.parse(probe.row.response)
    if(answer.code!==probe.expected.code||answer.revenue!==probe.expected.revenue)throw Error('校验码或营业额不正确')
    probe.status='verified'
  }catch(e){probe.status='blocked';probe.error=e.message}
  finally{probe.finished=iso();save(probe)}
  return probe
}
if(import.meta.main){
 const probe=await verify(newProbe(configure()),new AbortController().signal)
 console.log(probe.status,probe.error||probe.row.raw_usage,probe.id)
 if(probe.status!=='verified')process.exitCode=1
}
