// 仅在用户选定的文件夹内查清单。完整群名唯一匹配或用户手选后才读取对应 CSV。
import {matchName,nameKey,validScope} from './query.mjs'
import {toBeijingIso,speakers} from './normalize.mjs'

const header='时间,发送者,消息类型,内容,原始内容,类型代码,数据库分片,记录ID,服务器ID'
const maxFile=16*1024*1024
const requireThat=(v,msg)=>{if(!v)throw Error(msg)}
const tooBig='文件夹过大，请只选择「微信导出结果」或其中一个群的目录。'
const damaged='导出内容未通过校验，请选择与清单配套的原始 CSV。'
const safeCSV=name=>/^[^\\/:*?"<>|\p{Cc}\p{Cf}]{1,230}\.csv$/iu.test(name)&&!name.startsWith('.')
const utf8=bytes=>new TextDecoder('utf-8',{fatal:true}).decode(bytes)

export async function folderEntries(root,signal){
  const result=[]
  let count=0,dirs=0
  async function visit(dir,depth){
    signal.throwIfAborted()
    requireThat(++dirs<=400,tooBig)
    const children=[],files=new Map()
    for await(const item of dir.values()){
      signal.throwIfAborted()
      requireThat(++count<=5000,tooBig)
      if(item.kind==='file'&&(item.name==='manifest.json'||safeCSV(item.name)))files.set(item.name,item)
      if(item.kind==='directory'&&depth<2&&!item.name.startsWith('.'))children.push(item)
    }
    if(files.has('manifest.json')){
      result.push({manifest:()=>files.get('manifest.json').getFile(),csv:name=>files.get(name)?.getFile()})
    }else for(const child of children)await visit(child,depth+1)
  }
  await visit(root,0)
  return result
}
export function fileEntries(files){
  requireThat(files.length<=5000,tooBig)
  const groups=new Map()
  for(const file of files){
    const path=file.webkitRelativePath.split('/')
    if(path.length<2||path.length>4||path.some(p=>p.startsWith('.')||!p))continue
    if(path.pop()!==file.name||file.name!=='manifest.json'&&!safeCSV(file.name))continue
    const dir=path.join('/')
    if(!groups.has(dir))groups.set(dir,new Map())
    groups.get(dir).set(file.name,file)
  }
  return [...groups.values()].filter(v=>v.has('manifest.json'))
    .map(v=>({manifest:async()=>v.get('manifest.json'),csv:async name=>v.get(name)}))
}

const label=s=>typeof s==='string'&&s.trim().length>0&&s.length<=128&&!/[\p{Cc}\p{Cf}]/u.test(s)
async function manifest(entry,signal){
  const file=await entry.manifest()
  requireThat(file&&file.size<32768,damaged)
  const info=JSON.parse(utf8(await file.arrayBuffer()))
  signal.throwIfAborted()
  requireThat(label(info.group)&&label(info.chatroom_id)&&typeof info.sender_filter==='string'&&
    Number.isSafeInteger(info.rows)&&info.rows>=0&&info.rows<=120000,damaged)
  const files=Object.entries(info.files).filter(([name])=>safeCSV(name))
  requireThat(files.length===1,damaged)
  const [[name,{bytes,sha256}]]=files
  requireThat(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=maxFile&&/^[0-9a-f]{64}$/i.test(sha256),damaged)
  const first=info.rows?toBeijingIso(info.first):'',last=info.rows?toBeijingIso(info.last):''
  requireThat(first<=last,damaged)
  return {entry,group:info.group.trim(),id:info.chatroom_id,filtered:!!info.sender_filter,name,bytes,
    sha256:sha256.toLowerCase(),count:info.rows,first,last}
}
// 名称建议只提供显示文字。不能据此读取文件，点击后须重新匹配并确认群。
function oneCharacterOff(name,query){
  const a=Array.from(nameKey(name)),b=Array.from(nameKey(query))
  if(a.length<4||a.length!==b.length||a[0]!==b[0]||a[1]!==b[1]||name.length>100)return false
  let changed=false
  for(let i=2;i<a.length;i++){
    if(a[i]===b[i])continue
    if(changed||!/^\p{Script=Han}{2}$/u.test(a[i]+b[i])||/[〇零一二三四五六七八九十百千万两]/u.test(a[i]+b[i]))return false
    changed=true
  }
  return changed
}
export async function archiveIndex(entries,wanted,signal){
  const scope=validScope(wanted)
  requireThat(entries.length<=400,tooBig)
  let invalid=0,outside=0
  const groups=new Map()
  const older=new Map()
  const hints=new Set()
  for(const item of entries){
    signal.throwIfAborted()
    let meta
    try{meta=await manifest(item,signal)}catch{signal.throwIfAborted();invalid++;continue}
    const score=matchName(meta.group,scope.group)
    if(!score){
      if(hints.size<3&&meta.count&&meta.last.slice(0,10)>=scope.start&&meta.first.slice(0,10)<=scope.end&&
         oneCharacterOff(meta.group,scope.group))hints.add(meta.group)
      continue
    }
    const key=JSON.stringify([meta.group,meta.id])
    if(!meta.count||meta.last.slice(0,10)<scope.start||meta.first.slice(0,10)>scope.end){
      older.set(key,(older.get(key)||0)+1)
      continue
    }
    if(!groups.has(key))groups.set(key,{name:meta.group,score,scope,parts:[],first:meta.first,last:meta.last,filtered:false})
    const g=groups.get(key)
    g.parts.push(meta)
    g.filtered||=meta.filtered
    if(meta.first<g.first)g.first=meta.first
    if(meta.last>g.last)g.last=meta.last
  }
  // 同一群的历史批次无须再确认。仅在其他群的清单可能造成歧义时转手选。
  for(const [key,count] of older)if(!groups.has(key))outside+=count
  const matches=[...groups.values()].sort((a,b)=>b.score-a.score||b.last.localeCompare(a.last))
  return {matches,invalid,outside,...(!matches.length&&!outside&&hints.size?{suggestions:[...hints]}:{})}
}

// 解析器可以为检索去掉口语前后缀。只有原样输入或明确引用的群名才允许自动读取。
export function automaticMatch({matches,invalid,outside},scope,request){
  if(invalid||outside||matches.length!==1)return null
  const g=matches[0]
  if(g.score!==2||g.name!==scope.group||g.scope.group!==scope.group||
     g.scope.start!==scope.start||g.scope.end!==scope.end)return null
  const literal=request.trim()
  const quoted=[...literal.matchAll(/[「“《"]([^」”》"]{1,100})[」”》"]/gu)]
  return literal===g.name||quoted.length===1&&quoted[0][1]===g.name?g:null
}

// 含跨行、逗号或双引号的正文必须按 CSV 单元格解析。上限在追加行前检查。
export function readCSV(text,onRow){
  const fault='CSV 引号或字段格式无效。'
  const result=[]
  let line=[],start=0,quoted=false,inside=false,closed=false,count=0
  function take(end){
    requireThat(line.length<9&&end-start<=1048576,fault)
    line.push(quoted?text.slice(start+1,end-1).replaceAll('""','"'):text.slice(start,end))
    quoted=inside=closed=false
  }
  function push(){
    requireThat(++count<=120001,tooBig)
    if(onRow)onRow(line)
    else result.push(line)
    line=[]
  }
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(inside){
      if(c!=='"')continue
      if(text[i+1]==='"'){i++;continue}
      inside=false
      closed=true
    }else if(c===','||c==='\r'||c==='\n'){
      take(i)
      if(c!==','){
        push()
        if(c==='\r'&&text[i+1]==='\n')i++
      }
      start=i+1
    }else{
      requireThat(!closed,fault)
      if(c==='"'){
        requireThat(i===start,fault)
        quoted=inside=true
      }
    }
  }
  requireThat(!inside,fault)
  if(start<text.length||line.length){take(text.length);push()}
  return result
}
export async function readGroup(candidate,wanted,signal){
  const scope=validScope(wanted)
  requireThat(JSON.stringify(scope)===JSON.stringify(candidate.scope),'已更改群名或日期，请重新查找。')
  requireThat(candidate.parts.reduce((n,p)=>n+p.bytes,0)<=maxFile*2,tooBig)
  const seen=new Map()
  let skipped=0,duplicates=0,chars=0
  for(const part of candidate.parts){
    signal.throwIfAborted()
    requireThat(part.id===candidate.parts[0].id&&part.group===candidate.name&&safeCSV(part.name),damaged)
    const file=await part.entry.csv(part.name)
    requireThat(file&&file.name===part.name&&file.size===part.bytes,damaged)
    const bytes=await file.arrayBuffer()
    signal.throwIfAborted()
    const digest=await crypto.subtle.digest('SHA-256',bytes)
    signal.throwIfAborted()
    requireThat(Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')===part.sha256,damaged)
    let n=-1,prev=''
    readCSV(utf8(bytes),cells=>{
      if(++n===0){requireThat(cells.length===9&&cells.join(',')===header,damaged);return}
      requireThat(cells.length===9,damaged)
      const [time,sender,type,body,,code,shard,id,server]=cells
      const at=toBeijingIso(time)
      requireThat(at>=prev&&(n>1||at===part.first)&&at<=part.last,damaged)
      prev=at
      const date=at.slice(0,10)
      if(date<scope.start||date>scope.end)return
      if(code!=='1'||!body.trim()||/图片|语音|视频|文件|系统/.test(type)){skipped++;return}
      requireThat(label(sender),damaged)
      const key=/^-?[1-9]\d{0,25}$/.test(server)?'s'+server:label(shard)&&label(id)?JSON.stringify([shard,id]):null
      requireThat(key,damaged)
      const text=body.replace(/\r\n?/g,'\n')
      const old=seen.get(key)
      if(old){
        requireThat(old.at===at&&old.sender===sender&&old.text===text,'同一消息在多份导出中冲突，请只选择其中一个批次。')
        duplicates++
        return
      }
      chars+=text.length
      requireThat(seen.size<5000&&chars<=1048576,'已超过 5000 条或 1 MB 正文，请缩小日期范围。')
      seen.set(key,{sender,text,at})
    })
    requireThat(n===part.count&&prev===part.last,'请核对清单行数和时间，导出文件可能有缺失。')
  }
  signal.throwIfAborted()
  const rows=[...seen.values()].sort((a,b)=>a.at.localeCompare(b.at)).map((row,i)=>({...row,id:i+1}))
  requireThat(rows.length,'所选时段没有文字消息。请检查日期或换一批记录。')
  speakers(rows)
  return {rows,skipped,duplicates}
}
