import {assemble, check, preparePatch} from './context.js'
import {usageOf,costOf} from './metrics.js'

const uid=()=>crypto.randomUUID()
const now=()=>new Date().toISOString()
const required=v=>{check(typeof v==='string'&&v.trim(),'请输入内容');return v.trim()}
const names={A:'线性会话',B:'阶段会话',C:'主分支'}
function node(project,mode,name,parent=null,goal='',inherit=[]){
  const b={id:uid(),name:required(name),mode,parent,goal,inherit,deleted:false}
  project.branches.push(b)
  project.active[mode]=b.id
  return b
}
export function createProject(name,constraints='',content=''){
  name=required(name)
  const p={id:uid(),name,constraints,mode:'C',active:{},branches:[],messages:[],requests:[],proposals:[],versions:[],experiment_id:uid()}
  for(const mode of ['A','B','C'])node(p,mode,names[mode])
  version(p,content||'# '+name+'\n\n',0,'initial',null)
  return p
}
export function example(){
  const p=createProject('咖啡店经营方案','按人民币计价，每月按 30 个营业日测算。',[
    '# 咖啡店经营方案',
    '> 社区精品咖啡店 · 试营业阶段',
    '## 01  项目定位',
    '在社区与办公区交界处开一家小型精品咖啡店，以稳定出品和快速取餐服务周边上班族与社区居民。',
    '## 02  经营目标',
    '| 关键指标 | 当前目标 | 测算依据 |\n| --- | --- | --- |\n| 日均销量 | 100 杯 | 试营业目标 |\n| 平均客单价 | 20 元 | 主力产品均价 |\n| 月营业额 | 60,000 元 | 日销量 × 客单价 × 30 天 |',
    '## 03  产品与定价',
    '- **常规咖啡**　美式 16 元，拿铁 20 元\n- **季节特调**　每季推出两款，单杯 26 元',
    '## 04  开业前待办',
    '- [x] 明确目标客群与价格带\n- [ ] 复核租金与人员成本\n- [ ] 完成首月营销计划'
  ].join('\n\n'))
  const root=p.active.C
  const a=node(p,'C','选址与客群',root)
  node(p,'C','商圈调研',a.id)
  node(p,'C','产品与定价',root)
  node(p,'C','营销策略',root)
  node(p,'C','成本与收益',root,'评估销量变化对收入和成本的影响。')
  return p
}
export function current(p){return p.branches.find(b=>b.id===p.active[p.mode]&&!b.deleted)}
function version(p,content,base,source,branch,link=null){
  check(p.versions.length===base,'版本冲突，文档已更新。请保留草稿并重新载入，或重新生成提案。')
  check(typeof content==='string','文档格式错误')
  if(content!==p.versions.at(-1)?.content)p.versions.push({version:base+1,content,source,branch,link,time:now()})
}
export function change(p,a){
  const b=current(p)
  const active=p.branches.filter(x=>x.mode===p.mode&&!x.deleted)
  const target=active.find(x=>x.id===a.id)
  const doc=p.versions.at(-1)
  switch(a.type){
    case 'mode': check(Object.hasOwn(names,a.mode),'无效模式'); p.mode=a.mode;break
    case 'select':check(target,'分支不存在');p.active[p.mode]=target.id;break
    case 'experiment':p.experiment_id=required(a.name);break
    case 'project':p.name=required(a.name);p.constraints=String(a.constraints||'');break
    case 'create':{
      const inherit=[...new Set(a.inherit||[])]
      check(!a.parent||(p.mode==='C'&&active.some(x=>x.id===a.parent)),'父分支无效')
      check(inherit.every(id=>a.parent&&p.messages.some(m=>m.id===id&&m.branch===a.parent&&m.status==='success'&&m.kind==='chat')),'只能继承所选父分支的有效消息')
      node(p,p.mode,a.name,a.parent||null,String(a.goal||''),inherit)
      break
    }
    case 'rename':check(target,'分支不存在');target.name=required(a.name);target.goal=String(a.goal||'');break
    case 'delete':{
      check(target,'分支不存在')
      const gone=new Set([a.id])
      for(const x of active)if(gone.has(x.parent))gone.add(x.id)
      const remaining=active.filter(x=>!gone.has(x.id))
      check(remaining.length,'请至少保留一个根节点或会话')
      for(const x of active)if(gone.has(x.id))x.deleted=true
      if(gone.has(b.id))p.active[p.mode]=target.parent||remaining[0].id
      for(const x of p.proposals)if(gone.has(x.branch)&&x.status==='pending'){x.status='rejected';x.decided=now()}
      break
    }
    case 'edit':version(p,a.content,a.base,'manual',b.id);break
    case 'restore':{
      const old=p.versions.find(v=>v.version===a.version)
      check(old,'版本不存在')
      version(p,old.content,a.base,'restore',b.id,old.version)
      break
    }
    case 'undo':
      check(doc.source==='merge','仅可直接撤销最近一次合并，其他版本请从历史恢复')
      version(p,p.versions.at(-2).content,a.base,'undo',b.id,doc.version);break
    case 'accept':
    case 'reject':{
      const q=p.proposals.find(x=>x.id===a.id)
      check(q?.status==='pending','提案已处理或不存在')
      if(a.type==='accept'){
        check(!q.conflicts.length,'提案有冲突，请手动修订或重新生成')
        version(p,q.content,q.base,'merge',q.branch,q.id)
        q.status='accepted'
      }else q.status='rejected'
      q.decided=now()
      break
    }
    default:throw Error('未知操作')
  }
  return p
}
export const defaults={provider:'mock',model:'gpt-4.1-mini',temperature:null,max_tokens:null,budget:32000,pricing:{input:null,output:null,read:null,write:null},include_usage:true}
export function options(raw){
  const c={...defaults,...raw}
  const range=(v,min,max,int=false)=>v===null||(Number.isFinite(v)&&v>=min&&v<=max&&(!int||Number.isInteger(v)))
  check(['mock','openai-compatible'].includes(c.provider),'供应商无效')
  check(c.budget&&range(c.budget,256,2000000,true)&&range(c.temperature,0,2)&&range(c.max_tokens,1,2000000,true),'模型参数无效')
  const pricing={}
  for(const k of Object.keys(defaults.pricing)){
    pricing[k]=c.pricing?.[k]??null
    check(range(pricing[k],0,1e9),'价格无效')
  }
  return {provider:c.provider,model:required(c.model),temperature:c.temperature,max_tokens:c.max_tokens,budget:c.budget,include_usage:!!c.include_usage,pricing}
}
export function plan(p,a,config){
  const branch=current(p)
  check(!a.branch||a.branch===branch.id,'会话已切换，请刷新')
  const input=required(a.input),kind=a.kind==='merge'?'merge':'chat'
  return assemble({project:p,branch,input,kind,refs:a.refs,budget:config.budget})
}
export async function generate(p,a,config,adapter,signal,send,persist){
  const b=current(p)
  const snapshot=plan(p,a,config), start=Date.now()
  const r={request_id:uid(),experiment_id:p.experiment_id,experiment_mode:p.mode,project_id:p.id,branch_id:b.id,
    branch_name:b.name,kind:a.kind==='merge'?'merge':'chat',model:config.provider==='mock'?'mock-v1':config.model,
    provider:config.provider,base_url:config.provider==='mock'?null:config.base,timestamp:now(),context_snapshot:snapshot,document_version:snapshot.document_version,
    parameters:{temperature:config.temperature,max_tokens:config.max_tokens,include_usage:config.include_usage,pricing:config.pricing},
    ...usageOf(null),latency_ms:null,estimated_cost:null,request_status:'running',error:null,response:'',provider_request_id:null}
  const user={id:uid(),role:'user',content:a.input.trim(),branch:b.id,kind:r.kind,request:r.request_id,status:'running',time:r.timestamp}
  p.requests.push(r)
  p.messages.push(user)
  persist(p)
  try {
    send({type:'start',request:r})
    await adapter(r,config,signal,chunk=>{
      r.response+=chunk
      send({type:'delta',chunk})
    },u=>Object.assign(r,usageOf(u)))
    signal.throwIfAborted()
    check(r.response.trim(),'模型没有返回文本')
    if(r.kind==='merge'){
      const patch=preparePatch(p.versions.at(-1).content,r.response)
      p.proposals.push({...patch,id:uid(),branch:b.id,request:r.request_id,base:r.document_version,status:'pending',time:now()})
    }
    r.request_status='success'
  }catch(error){
    r.request_status=signal.aborted?'stopped':'failed'
    r.error=signal.aborted?'已停止生成':error.message
  }finally{
    r.latency_ms=Date.now()-start
    r.estimated_cost=costOf(r,config.pricing)
    user.status=r.request_status
    p.messages.push({...user,id:uid(),role:'assistant',content:r.response,time:now()})
    persist(p)
  }
  send({type:'end',id:r.request_id,status:r.request_status})
  return r
}
export function recover(p){
  for(const r of p.requests)if(r.request_status==='running'){
    r.request_status='interrupted'
    r.error='进程中断，未收到完整结果'
    for(const m of p.messages)if(m.request===r.request_id)m.status='interrupted'
  }
  return p
}
