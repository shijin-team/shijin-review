// 只有显式启用的 Windows 本机包使用。浏览器不能提供命令、参数、路径或密钥。
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,rm,rmdir,stat} from 'node:fs/promises'
import {basename,join,isAbsolute} from 'node:path'
import {tmpdir} from 'node:os'
import {MODEL,failure} from './tasks.mjs'
import {ensureEffort,modelTimeout} from '../effort.mjs'
const run=promisify(execFile)
const toolFlags=['apps','plugins','hooks','shell_tool','shell_snapshot','unified_exec','browser_use','computer_use',
  'image_generation','multi_agent','multi_agent_v2','goals','code_mode_host','unbounded_connection_retries']

export function argumentsFor(count,referenceSheet=false,effort='persistent'){
  if(count!==0&&count!==(referenceSheet===true?1:3))throw failure('AI_RESULT')
  return ['exec','--model',MODEL,'--ephemeral','--ignore-user-config','--no-read-memories','--no-subagents',
    '--sandbox','read-only','--skip-git-repo-check','--web-search','disabled','--effort',ensureEffort(effort),
    ...toolFlags.flatMap(k=>['--disable',k]),'--json','--color','never','--output-schema','format.json',
    ...Array.from({length:count},(_,i)=>['--image','frame'+i+'.jpg']).flat(),'-']
}
export function privateEnv(input=process.env){
  const env=Object.fromEntries(Object.entries(input).filter(([k])=>
    /^(SystemRoot|windir|userprofile|homedrive|homepath|appdata|localappdata|temp|tmp|programfiles|programdata|systemdrive|comspec|pathext|CODEX_HOME|USERNAME|USERDOMAIN|PROCESSOR_ARCHITECTURE)$/i.test(k)))
  env.PATH=join(input.SystemRoot||'C:\\Windows','System32')
  return env
}
export function parseEvents(text){
  let events
  try{events=text.trim().split(/\r?\n/).map(s=>JSON.parse(s))}
  catch{throw failure('AI_REPLY_FORMAT')}
  let started=false,ended=false,answer
  for(const e of events){
    if(!e||typeof e.type!=='string')throw failure('AI_REPLY_FORMAT')
    if(ended)throw failure('AI_REPLY_COUNT')
    if(e.type==='turn.started'){
      if(started||answer!==undefined)throw failure('AI_REPLY_COUNT')
      started=true
    }
    if(!started && e.type==='item.completed' && e.item?.type==='error' && e.item.severity==='warning' &&
      e.item.message?.startsWith('Code Mode is unavailable because code-mode host is disabled. Code mode will fail closed;'))continue
    // 不执行重发。这里只识别客户端自身的进度，仍要求同一回合出现唯一的最终答复和成功结束事件。
    if(e.type==='error'&&started&&answer===undefined&&!e.item&&typeof e.message==='string'&&
      /^Reconnecting(?:\.\.\.|…) [1-9]\d?\/[1-9]\d?$/.test(e.message))continue
    if(['error','turn.failed','turn.aborted','turn.cancelled'].includes(e.type))throw failure('AI_REPLY_INTERRUPTED')
    if(e.item&&!['reasoning','agent_message'].includes(e.item.type))throw failure('AI_REPLY_EVENT')
    if(e.type==='item.completed'&&e.item?.type==='agent_message'){
      if(answer!==undefined)throw failure('AI_REPLY_COUNT')
      if(started&&e.item.phase==='commentary')continue
      if(e.item.phase!=null&&e.item.phase!=='final_answer')throw failure('AI_REPLY_EVENT')
      if(typeof e.item.text!=='string')throw failure('AI_REPLY_FORMAT')
      answer=e.item.text
    }
    if(e.type==='turn.completed')ended=true
  }
  if(!ended)throw failure('AI_REPLY_INTERRUPTED')
  if(answer===undefined)throw failure('AI_REPLY_COUNT')
  try{return JSON.parse(answer)}catch{throw failure('AI_REPLY_FORMAT')}
}
export function createLimit(each=Infinity,total=Infinity){
  let busy=null,used=0
  const counts=new WeakMap()
  return async(session,work,waitAfterCancel=false)=>{
    // 只等同一页已明确取消的上一稿收尾。新请求仍只执行一次，不排队重放。
    if(waitAfterCancel&&busy&&busy.session===session&&session.assisting?.signal?.aborted&&!busy.release){
      const previous=busy
      await new Promise(resolve=>{
        const timer=setTimeout(resolve,2500)
        previous.release=()=>{clearTimeout(timer);resolve()}
      })
      if(session.closed)throw failure('AI_CANCELLED',409)
    }
    if(busy)throw failure('AI_BUSY',409)
    if(used>=total||(counts.get(session)||0)>=each)throw failure('AI_LIMIT',429)
    const slot=busy={session}
    used++
    counts.set(session,(counts.get(session)||0)+1)
    try{return await work()}finally{busy=null;slot.release?.()}
  }
}

async function executable(){
  const env=privateEnv()
  let file=process.env.SHIJIN_CODEX_EXE
  if(!file){
    const shell=join(env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
    const cmd='[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'
    const {stdout}=await run(shell,['-NoProfile','-NonInteractive','-Command',cmd],
      {env,windowsHide:true,timeout:12000,maxBuffer:4096,cwd:tmpdir()})
    file=join(stdout.trim(),'app','resources','codex.exe')
  }
  if(!isAbsolute(file)||basename(file).toLowerCase()!=='codex.exe'||file.startsWith('\\\\')||!(await stat(file)).isFile())
    throw failure('AI_CLI',503)
  return file
}
async function localAccount(file){
  const options={env:privateEnv(),windowsHide:true,cwd:tmpdir(),timeout:12000,maxBuffer:16384}
  try{
    const account=await run(file,['login','status'],options)
    if(!/Logged in using ChatGPT/i.test(account.stderr+account.stdout))throw Error()
  }catch{throw failure('AI_LOGIN',503)}
}

export function createBridge(){
  let file
  async function status(){
    try{file??=await executable()}catch{throw failure('AI_CLI',503)}
    await localAccount(file)
    return {model:MODEL,account:'ChatGPT'}
  }
  async function ask(task,signal,images=[]){
    signal?.throwIfAborted()
    await status()
    const dir=await mkdtemp(join(tmpdir(),'shijin-codex-'))
    try{
      await writeFile(join(dir,'format.json'),JSON.stringify(task.schema),{flag:'wx'})
      for(const [i,image] of images.entries())await writeFile(join(dir,'frame'+i+'.jpg'),image,{flag:'wx'})
      signal?.throwIfAborted()
      const args=argumentsFor(images.length,task.referenceSheet,task.effort)
      const timeout=modelTimeout(task.effort,task.drawTimeout)
      const job=run(file,args,{cwd:dir,env:privateEnv(),signal,windowsHide:true,timeout,maxBuffer:1024*1024})
      job.child.stdin.on('error',()=>{})
      job.child.stdin.end(task.prompt,'utf8')
      const {stdout}=await job
      signal?.throwIfAborted()
      return task.read(parseEvents(stdout))
    }catch(error){
      if(signal?.aborted)throw failure('AI_CANCELLED',409)
      if(error.status)throw error
      if(error.killed)throw failure('AI_TIMEOUT',504)
      if(/(?:unsupported|not supported|invalid value|unexpected argument).{0,120}(?:--effort|reasoning|persistent)|(?:--effort|reasoning effort).{0,120}(?:not supported|invalid value)/i.test(error.stderr??''))throw failure('AI_EFFORT',422)
      throw failure('AI_CONNECTION',503)
    }finally{
      // 目录只包含本次创建的固定文件，删除时不遍历任何用户提供的路径。
      for(const name of ['format.json','frame0.jpg','frame1.jpg','frame2.jpg'])
        await rm(join(dir,name),{force:true}).catch(()=>{})
      await rmdir(dir).catch(()=>{})
    }
  }
  return {status,ask}
}
