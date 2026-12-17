// Reproduction only. The archived batch is sealed. Run from H6 in a fresh copy with an EMPTY records directory.
import {spawn,spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {join} from 'node:path'
import {tmpdir,homedir} from 'node:os'
import {readFileSync as read,writeFileSync as write,readdirSync,mkdtempSync,rmSync,existsSync,symlinkSync} from 'node:fs'
import assert from 'node:assert/strict'
import {parseCodex,iso} from '../H5/engine/lab/model.js'
import {prepare,sha,json,dump} from './protocol.mjs'
process.umask(0o077)
const cli=process.env.H6_CLI||'/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex'
const cfg=prepare()
assert.deepEqual(json('inputs/preflight.json'),cfg)
assert.equal(cfg.model,'gpt-6.2-astra')
assert.equal(cfg.reasoning,'medium')
assert.ok(cfg.calls.length<=4 && new Set(cfg.requests.map(r=>r.payload)).size===cfg.calls.length)
const file='inputs/LOCK.sha256'
for(const line of read(file,'utf8').trimEnd().split('\n')){
 const [hash,f]=line.split('  ');assert.equal(sha(read(f)),hash,f)
}
const live=process.argv[2]==='--live'
const check=process.argv[2]==='--check-login'
if(!live&&!check){console.log('Offline only',cfg.calls);process.exit(0)}
const args=['exec','--model',cfg.model,'-c','model_reasoning_effort="medium"','--json','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--disable','shell_tool','--disable','unified_exec']
function runtime(){
 const home=mkdtempSync(join(tmpdir(),'tw-h6-state-')), cwd=mkdtempSync(join(tmpdir(),'tw-h6-empty-'))
 const env={...process.env,CODEX_HOME:home,CODEX_SQLITE_HOME:home}
 delete env.TREE_API_KEY
 const clean=()=>{for(const dir of [home,cwd])rmSync(dir,{recursive:true,force:true})}
 try{
  for(const f of ['auth.json','config.toml']){
    const src=join(homedir(),'.codex',f)
    if(existsSync(src))symlinkSync(src,join(home,f))
  }
  const local=cmd=>spawnSync(cli,cmd,{env,cwd,encoding:'utf8',timeout:15000})
  const version=local(['--version']).stdout.trim(), login=local(['login','status'])
  assert.ok(login.status===0 && /Logged in using ChatGPT/.test(login.stdout+login.stderr),'ChatGPT login unavailable')
  return {home,cwd,env,version,clean}
 }catch(e){clean();throw e}
}
if(check){const t=runtime();console.log(t.version,'login OK, no model calls');t.clean();process.exit(0)}
assert.deepEqual(readdirSync('records'),[])
const put=(name,obj)=>write('records/'+name+'.json',dump(obj),{flag:'wx',flush:true})
put('started',{when:iso(),lock:sha(read(file)),model:cfg.model,reasoning:cfg.reasoning,limit:4,order:cfg.calls,args})
for(const name of cfg.calls){
 const {payload,sha256}=cfg.requests.find(r=>r.name===name)
 const t=runtime()
 const row={name,sha256,cli:t.version,events:[],turns:0,tools:[],response:'',status:'started',started:iso()}
 const start=Date.now()
 put(name+'-start',{started:row.started,sha256})
 console.log(name,row.started)
 try{
  const c=spawn(cli,[...args,'-c','log_dir='+JSON.stringify(t.home),'-'],{env:t.env,cwd:t.cwd,stdio:['pipe','pipe','pipe'],timeout:180000})
  let fault=false,diag=''
  function stop(){fault=true;c.kill('SIGTERM')}
  c.stderr.on('data',b=>{diag=(diag+b).slice(-3000);if(/reconnecting\.\.\.|retrying request/i.test(diag))stop()})
  c.stdin.on('error',()=>{})
  const exit=once(c,'close')
  const lines=createInterface({input:c.stdout})
  c.stdin.end(payload)
  for await(const line of lines){
   let e
   try{e=JSON.parse(line)}catch{stop();continue}
   parseCodex(row,e)
   if(e.thread_id){e.thread_sha256=sha(e.thread_id);delete e.thread_id}
   if(e.type==='error'||e.type==='turn.failed'||row.tools.length||row.turns>1||['command_execution','mcp_tool_call','web_search','file_change','collab_tool_call'].includes(e.item?.type))stop()
   row.events.push(e)
  }
  const [code,signal]=await exit
  row.exit={code,signal}
  if(code!==0||fault)console.error(diag.slice(-450))
  assert.ok(!fault&&code===0&&row.provider_request_id&&row.turns===1&&!row.tools.length&&row.response.trim()&&row.input_tokens>0&&row.output_tokens>0,'Incomplete CLI receipt')
  row.status='completed'
 }finally{
  row.latency_ms=Date.now()-start;row.finished=iso()
  if(row.status!=='completed')row.status='interrupted'
  delete row.provider_request_id
  put(name,row);t.clean()
  console.log(name,row.status,row.raw_usage)
 }
}
put('finished',{when:iso(),calls:cfg.calls.length})
