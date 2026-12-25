import {matchName,validScope} from './query.mjs'
import {MAX_TEXT,parseChat,speakers,toBeijingIso} from './normalize.mjs'
import {readGroup} from './archive.mjs'
import {parseLoose} from './library.mjs'
import {readDocument} from './documents.mjs'

// 关键词只用来缩小搜索范围，不能将两个都命中关键词的群视为同一个群。
function checkGroup(scope,meta,rows){
  const names=new Set(),ids=new Set()
  for(const item of [meta,meta?.input,...rows]){
    if(!item)continue
    for(const name of [item.group,item.groupName]){
      if(name==null)continue
      if(typeof name!=='string'||name.length>128||!matchName(name,scope.group))
        throw Error('文件中的群名与查找条件不符，请核对后再试。')
      names.add(name.trim())
    }
    for(const id of [item.room,item.groupId,item.roomId,item.chatId,item.chatroom_id]){
      if(id==null)continue
      if(!(typeof id==='string'||Number.isSafeInteger(id))||!String(id).trim())throw Error('无法确认群编号，请核对导出文件。')
      ids.add(String(id).trim())
    }
    if(names.size>1||ids.size>1)throw Error('发现不同群名或群编号，请先拆分为单个群。')
  }
}

export async function filterChatFile(file,wanted,signal){
  const scope=validScope(wanted)
  signal.throwIfAborted()
  if(!file||!/\.(?:json|txt)$/i.test(file.name))throw Error('请选择单个群的 TXT 或 JSON 文字记录。')
  if(file.size>MAX_TEXT)throw Error('单个群的文件不能超过 1 MB，请缩小范围。')
  const bytes=await file.arrayBuffer()
  signal.throwIfAborted()
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('请选择 UTF-8 编码的文字记录。')}
  const data=parseChat(text,scope.start===scope.end?scope.start:'')
  checkGroup(scope,text.trimStart().startsWith('{')?JSON.parse(text):null,data)
  const within=[]
  for (const row of data){
    if(!row.text?.trim())continue
    const at=toBeijingIso(row.time??row.at)
    const date=at.slice(0,10)
    if(date<scope.start||date>scope.end)continue
    // 不把文件中的附加字段、附件、路径或其他未选择内容送回页面。
    const safe={id:row.id,sender:row.sender??row.speakerId,text:row.text,at}
    if(row.name)safe.name=row.name
    if(row.replyTo!=null)safe.replyTo=row.replyTo
    within.push(safe)
  }
  if(!within.length)throw Error('这个时段没有文字消息，请选择其他时间范围。')
  const ids=new Set(within.map(r=>String(r.id).trim()))
  let unlinked=0
  for(const row of within){
    if(row.replyTo!=null&&!ids.has(String(row.replyTo).trim())){
      delete row.replyTo
      unlinked++
    }
  }
  const rows=within.sort((a,b)=>a.at.localeCompare(b.at))
  speakers(rows)
  return {rows,unlinked,outside:data.length-rows.length}
}

export async function prepareParts(candidate,wanted,signal){
  signal.throwIfAborted()
  const scope=validScope(wanted)
  if(JSON.stringify(scope)!==JSON.stringify(candidate.scope))throw Error('已更改群名或日期，请重新查找。')
  const parts=candidate.parts
  if(!parts.length||parts.length>400||parts.reduce((n,p)=>n+p.bytes,0)>32*1024*1024)
    throw Error('匹配的批次过多，请只选需要的子目录。')
  const selected=[]
  for(const {entry,...meta} of parts){
    signal.throwIfAborted()
    if(meta.group!==candidate.name||meta.id!==parts[0].id||!/^[^\\/:*?"<>|\p{Cc}\p{Cf}]{1,230}\.csv$/iu.test(meta.name)||meta.name.startsWith('.'))
      throw Error('批次与目标群不符，请重新查找。')
    const file=await entry.csv(meta.name)
    signal.throwIfAborted()
    if(!file||file.name!==meta.name||file.size!==meta.bytes)throw Error('找不到清单对应的 CSV，请重新选择。')
    selected.push({...meta,file})
  }
  return selected
}

// Worker 收到的是用户刚刚确认的文件对象。不得传入目录句柄或本地路径。
export async function processArchiveTask(input,signal){
  if(input.kind==='transfer'){
    signal.throwIfAborted()
    const {readTransfer}=await import('../wechat-share/bridge.mjs')
    const rows=await readTransfer(input.file)
    signal.throwIfAborted()
    const group='本次分享'
    return {kind:'loaded',collection:true,groups:[group],rows:rows.map(r=>({...r,group})),transfer:true}
  }
  if(input.kind==='document')return readDocument(input.file,signal,{day:input.day,speaker:input.speaker})
  if(input.kind==='loose')return parseLoose(input.file,input.scope,signal)
  if(input.kind==='file')return filterChatFile(input.file,input.scope,signal)
  if(input.kind!=='group'||!input.parts?.length)throw Error('请选择一组已授权的记录。')
  const parts=input.parts.map(({file,...meta})=>({...meta,entry:{csv:async name=>file.name===name?file:null}}))
  return readGroup({name:input.name,scope:input.scope,parts},input.scope,signal)
}

function launch(){
  const entry=typeof __SHIJIN_PAGES__!=='undefined'&&__SHIJIN_PAGES__?'./organize-worker.js':'./organize-worker.mjs'
  return new Worker(new URL(entry,import.meta.url),{type:'module',name:'shijin-archive'})
}
export function runArchiveTask(input,signal,create=launch){
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted()
    let worker
    try{worker=create()}catch{reject(Error('浏览器无法启动本地整理，请检查是否已完整解压。'));return}
    let done=false
    const finish=(err,result)=>{
      if(done)return
      done=true
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker.terminate()
      if(err)reject(err)
      else resolve(result)
    }
    const cancel=()=>finish(signal.reason||new DOMException('已取消','AbortError'))
    const failed=()=>finish(Error(input.kind==='evidence'?'原话提取未完成，请缩小范围后重试。':'本地整理未完成，请重新授权文件后再试。'))
    const timer=setTimeout(()=>finish(Error('整理超时，请缩小时间范围或选择较小的批次。')),45000)
    signal.addEventListener('abort',cancel,{once:true})
    worker.onmessage=e=>{
      if(signal.aborted){cancel();return}
      if(input.kind==='evidence'?Array.isArray(e.data?.result?.quotes):e.data?.result?.rows?.length)finish(null,e.data.result)
      else finish(Error(e.data?.error||'没有可用记录。'))
    }
    worker.onerror=worker.onmessageerror=failed
    try{worker.postMessage(input)}catch{failed()}
  })
}
export async function readSelected(candidate,wanted,signal){
  const parts=await prepareParts(candidate,wanted,signal)
  signal.throwIfAborted()
  return runArchiveTask({kind:'group',name:candidate.name,scope:validScope(wanted),parts},signal)
}
