'use strict';
// Local-only V4 probe. No dashboard writes, credentials or production workflow edits.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {spawn,spawnSync} = require('node:child_process');
const policy = require('./policy.js');
const message = 'I was charged twice for my subscription.';
const endpoint = 'http://127.0.0.1:11434/api/chat';
async function post(url, body) {
  const response = await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(105000),
    headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if (!response.ok) throw Error('HTTP '+response.status);
  return response.json();
}
function probeWorkflow() {
  const wf = structuredClone(require('./webhook-v4.json'));
  const [start,prepare,http,gate,end] = wf.nodes;
  if (http.parameters.url !== endpoint || http.name !== 'Local Ollama') throw Error('Check workflow version');
  wf.id = 'V4DiagnosticOnly';
  wf.name = 'Temporary V4 probe';
  Object.assign(start,{type:'n8n-nodes-base.manualTrigger',typeVersion:1,parameters:{}});
  delete start.webhookId;
  prepare.parameters.jsCode = prepare.parameters.jsCode.replace('$input.first().json.body?.message',JSON.stringify(message));
  if (!prepare.parameters.jsCode.includes(JSON.stringify(message))) throw Error('Unexpected input node');
  Object.assign(end,{type:'n8n-nodes-base.code',typeVersion:2,parameters:{jsCode: `
    const raw = $('Local Ollama').first().json;
    const err = raw.error;
    const reason = String(err?.message || err || '').slice(0,240);
    const status = $input.first().json.mode;
    const shape = Object.keys(raw).slice(0,15).join(',');
    const detail = JSON.stringify({status, shape, reason, contentType:typeof raw.message?.content});
    return [{json:{diagnosis:'V4_PROBE '+encodeURIComponent(detail)+' END_PROBE'}}];`}});
  return wf;
}
function isolated() {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'v4-probe-'));
  try {
    const file=path.join(dir,'probe.json');
    fs.writeFileSync(file,JSON.stringify(probeWorkflow()),{mode:0o600});
    const env={PATH:process.env.PATH,HOME:dir,N8N_USER_FOLDER:dir,DB_TYPE:'sqlite',
      DB_SQLITE_DATABASE:path.join(dir,'probe.sqlite'),N8N_DIAGNOSTICS_ENABLED:'false',
      N8N_VERSION_NOTIFICATIONS_ENABLED:'false',N8N_RUNNERS_BROKER_PORT:'15679',
      N8N_PORT:'15678',N8N_LISTEN_ADDRESS:'127.0.0.1',N8N_LOG_LEVEL:'info',N8N_LOG_OUTPUT:'console',NO_COLOR:'1',
      npm_config_cache:path.join(os.homedir(),'.npm')};
    function cli(...args) {
      const r=spawnSync('npx',['--offline','--yes','n8n@2.50.19',...args],
        {cwd:dir,env,encoding:'utf8',timeout:150000,maxBuffer:8*1024*1024});
      const log=(r.stdout||'')+'\n'+(r.stderr||'');
      if(r.status!==0) throw Error(r.error?.message || log.trim().slice(-500));
      return log;
    }
    cli('import:workflow','--input='+file);
    const output=cli('execute','--id=V4DiagnosticOnly','--rawOutput');
    const found=output.match(/V4_PROBE (%7B\S+?) END_PROBE/);
    if(!found) throw Error('Isolated run did not return node data. CLI tail: '+(output.trim().slice(-450)||'(empty)'));
    console.log('Isolated Local Ollama node:',JSON.parse(decodeURIComponent(found[1])));
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}
async function ensure(name,url,command,args,extra) {
  async function available() {
    try {
      const response=await fetch(url,{signal:AbortSignal.timeout(2500),redirect:'error'});
      await response.body?.cancel();
      return response.ok;
    } catch(e) {
      if(e.cause?.code==='ECONNREFUSED') return null;
      throw e;
    }
  }
  const ready=await available();
  if(ready) return console.log(name,'already running');
  if(ready===false) throw Error(name+' port occupied but health check failed');
  console.log('Starting',name,'on this Mac. Keep this Terminal open.');
  const child=spawn(command,args,{cwd:__dirname,env:{...process.env,...extra},stdio:['ignore','pipe','pipe']});
  let tail='',failure;
  const track=b=>{tail=(tail+b).slice(-500)};
  child.stdout.on('data',track);
  child.stderr.on('data',track);
  child.on('error',e=>{failure=e});
  child.on('exit',code=>console.log(name,'stopped',code??''));
  for(let i=0;i<120;i++) {
    await new Promise(resolve=>setTimeout(resolve,1000));
    if(failure) throw failure;
    if(child.exitCode!==null||child.signalCode) throw Error(name+' exited: '+tail);
    if(await available()) return console.log(name,'ready');
  }
  throw Error(name+' startup timed out: '+tail);
}
async function main() {
  const start=process.argv.includes('--start');
  if(start) {
    await ensure('n8n','http://127.0.0.1:5678/healthz','npx',
      ['--offline','--yes','n8n@2.50.19','start'],
      {N8N_LISTEN_ADDRESS:'127.0.0.1',N8N_PORT:'5678',N8N_DIAGNOSTICS_ENABLED:'false'});
    await ensure('Ticket Studio','http://127.0.0.1:4173/',process.execPath,['server.cjs'],
      {PORT:'4173',N8N_TEST:'0'});
  }
  try {
    const data=await post(endpoint,policy.request(message));
    console.log('Direct Ollama:',policy.parse(data)?'valid':'invalid');
  } catch(e) { console.log('Direct Ollama:',e.cause?.code||e.message); }
  try {
    const data=await post('http://127.0.0.1:5678/webhook/ticket-triage-v4',{message});
    console.log('Published workflow:',data.mode,data.category,data.priority,data.approvalStatus);
    if(data.mode==='local-ai' && data.model && data.category==='billing' && data.priority==='high' &&
       data.approvalStatus==='pending' && data.requiresHumanReview===true) {
      if(start) {
        const test=spawnSync(process.execPath,['check-live.cjs'],{cwd:__dirname,stdio:'inherit'});
        if(test.status!==0) process.exitCode=1;
      }
      return;
    }
  } catch(e) { console.log('Published workflow:',e.cause?.code||e.message); }
  process.exitCode=1;
  console.log('Running isolated copy with cached n8n 2.50.19...');
  isolated();
}
module.exports={probeWorkflow,main};
if(require.main===module) main().catch(e=>{console.error('Probe failed:',e.message);process.exitCode=1});
