// 浏览器只持有用户明确选择的目录。初筛只看名称和标准清单，唯一匹配或点选后才取正文。
import {archiveIndex,readCSV} from './archive.mjs'
import {matchName,validScope} from './query.mjs'
import {readChatFile} from './files.mjs'
import {isDocument,readDocument,selectDocument} from './documents.mjs'
import {MAX_TEXT,MAX_DB,parseChat,speakers,toBeijingIso} from './normalize.mjs'

const requireThat=(ok,message)=>{if(!ok)throw Error(message)}
export const protectedName=name=>/^(?:xwechat_files|weixin files|wechat files|db_storage|wxid_[a-z\d_-]+|msgattach|msgattachfile)$/i.test(name||'')
const supported=name=>isDocument(name)||/\.(?:json|txt|csv|db|sqlite3?)$/i.test(name)
const safe=name=>typeof name==='string'&&!!name&&!name.startsWith('.')&&name.length<=245&&!/[\\/\p{Cc}\p{Cf}]/u.test(name)
const tooMany='文件太多，请只选存放记录的文件夹。'
const reserve='目录内有受保护的微信数据。本页只能检索已获准的可读记录，不能从微信加密库读取消息。'
export const protectedNotice=reserve
const reselect='群名、文件或日期已变化，请重新查找。'
function fresh(){return {manifests:[],loose:[],protected:false}}
function collect(lib,dir,files){
  if(files.has('manifest.json')){
    lib.manifests.push({manifest:files.get('manifest.json'),csv:name=>files.get(name)?.()})
    return
  }
  const csvNames=new Set([...files.keys()].filter(f=>/\.csv$/i.test(f)).map(f=>f.slice(0,-4).toLowerCase()))
  for(const [filename,get] of files){
    if(isDocument(filename)&&csvNames.has(filename.replace(/\.[^.]+$/,'').toLowerCase()))continue
    const stem=filename.replace(/\.[^.]+$/,'').trim()
    const group=/^(?:messages?|chat|聊天记录|消息记录|聊天消息|记录)$/i.test(stem)&&dir?dir:stem
    if(!safe(group)||group.length>100||protectedName(group))continue
    lib.loose.push({filename,get,group,folder:dir})
  }
}
export async function handleLibrary(root,signal){
  const lib=fresh()
  let count=0,folders=0
  async function visit(dir,level){
    signal.throwIfAborted()
    if(protectedName(dir.name)){lib.protected=true;return}
    requireThat(++folders<=400,tooMany)
    const files=new Map(),children=[]
    for await(const item of dir.values()){
      signal.throwIfAborted()
      requireThat(++count<=5000,tooMany)
      if(!safe(item.name))continue
      if(item.kind==='file'&&supported(item.name))files.set(item.name,head=>head?item.getFile(true):item.getFile())
      if(item.kind==='directory'&&level<3)children.push(item)
    }
    collect(lib,dir.name||'',files)
    if(!files.has('manifest.json'))for(const child of children)await visit(child,level+1)
  }
  await visit(root,0)
  signal.throwIfAborted()
  return lib
}
export function fileLibrary(files){
  const lib=fresh(),folders=new Map()
  requireThat(files.length<=5000,tooMany)
  for(const file of files){
    const parts=(file.webkitRelativePath||'').split('/')
    if(parts.some(protectedName)){lib.protected=true;continue}
    if(parts.length<2||parts.length>5||!parts.every(safe)||parts.pop()!==file.name||!supported(file.name))continue
    const path=parts.join('/')
    if(!folders.has(path))folders.set(path,new Map())
    requireThat(folders.size<=400,tooMany)
    const folder=folders.get(path)
    requireThat(!folder.has(file.name),'同一目录出现同名文件，请重新选择。')
    folder.set(file.name,async()=>file)
  }
  for(const [path,folder] of folders){
    const parts=path.split('/')
    if(parts.slice(0,-1).some((_,i)=>folders.get(parts.slice(0,i+1).join('/'))?.has('manifest.json')))continue
    collect(lib,parts.at(-1),folder)
  }
  return lib
}
export async function indexLibrary(lib,wanted,signal){
  signal.throwIfAborted()
  const scope=validScope(wanted)
  const old=await archiveIndex(lib.manifests,scope,signal)
  const matches=old.matches.slice()
  for(const item of lib.loose){
    const score=matchName(item.group,scope.group)
    if(score)matches.push({name:item.group,score,scope,loose:item,parts:[]})
  }
  requireThat(matches.length<=400,'匹配文件太多，请输入完整群名或选择更小的目录。')
  matches.sort((a,b)=>b.score-a.score)
  return {...old,protected:lib.protected,empty:!lib.manifests.length&&!lib.loose.length,matches}
}
export async function readLoose(candidate,wanted,signal,task){
  signal.throwIfAborted()
  const scope=validScope(wanted)
  requireThat(JSON.stringify(scope)===JSON.stringify(candidate.scope)&&candidate.loose.group===candidate.name&&matchName(candidate.name,scope.group),reselect)
  const file=await candidate.loose.get()
  signal.throwIfAborted()
  requireThat(file&&file.name===candidate.loose.filename&&supported(file.name),reselect)
  return task({kind:'loose',file,scope:{...scope,group:candidate.name}},signal)
}

function csvRows(raw){
  let indices,columns
  const rows=[]
  readCSV(raw,cells=>{
    if(!indices){
      const keys=cells.map(s=>s.replace(/^\uFEFF/,'').trim().toLowerCase())
      columns=keys.length
      const find=(...names)=>keys.findIndex(x=>names.includes(x))
      indices={sender:find('发送者','发言人','sender','speakerid'),time:find('时间','发送时间','time','at'),text:find('内容','正文','text','消息内容'),
        type:find('消息类型','类型','type'),code:find('类型代码'),group:find('群名','群聊','群聊名称','group','groupname'),id:find('消息编号','id'),room:find('群编号','room','groupid','chatroom_id')}
      requireThat(new Set(keys).size===keys.length&&[indices.sender,indices.time,indices.text].every(n=>n>=0),'CSV 需要时间、发送者、内容三列。')
      return
    }
    requireThat(cells.length===columns&&rows.length<120000,'请检查 CSV 列数，单次最多读取 12 万行。')
    const row=Object.fromEntries(Object.entries(indices).filter(([,n])=>n>=0).map(([key,n])=>[key,cells[n]]))
    if(!row.id)row.id=rows.length+1
    rows.push(row)
  })
  return rows
}
export async function parseLoose(file,wanted,signal,readTable=readChatFile){
  const scope=validScope(wanted)
  signal.throwIfAborted()
  requireThat(supported(file.name),'不支持此记录格式。')
  if(isDocument(file.name)){
    const doc=await readDocument(file,signal,{day:scope.start===scope.end?scope.start:''})
    const part=selectDocument(doc,scope)
    requireThat(part.kind!=='outside','这段时间没有文字消息，请调整日期。')
    requireThat(part.kind==='loaded','文件中的群名和所选群不一致，请用首页的文件入口直接核对。')
    return {...part,skipped:0,outside:doc.rows.length-part.rows.length,unlinked:0,duplicates:0}
  }
  const db=/\.(?:db|sqlite3?)$/i.test(file.name)
  let data,meta
  if(db){
    requireThat(file.size<=MAX_DB,'普通 SQLite 支持 8 MB 以内的消息表，加密库无法读取。')
    data=await readTable(file,'',signal)
  }else{
    const csv=/\.csv$/i.test(file.name)
    requireThat(file.size<=(csv?16*MAX_TEXT:MAX_TEXT),'CSV 上限 16 MB，TXT 和 JSON 上限 1 MB。请选择较小的记录文件。')
    const bytes=await file.arrayBuffer()
    signal.throwIfAborted()
    let raw
    try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('记录需为可读的 UTF-8 文本。')}
    if(csv)data=csvRows(raw)
    else{
      data=parseChat(raw)
      if(raw.trimStart().startsWith('{'))meta=JSON.parse(raw)
    }
  }
  signal.throwIfAborted()
  const ids=new Set(),names=new Set(),groupIds=new Set()
  const rows=[]
  let skipped=0,outside=0
  for(const item of [meta,meta?.input,...data]){
    if(!item)continue
    for(const field of ['group','groupName'])if(item[field]!=null){
      requireThat(typeof item[field]==='string'&&item[field].trim()===scope.group,'文件中的群名和所选群不一致，请核对记录。')
      names.add(item[field].trim())
    }
    for(const key of ['room','groupId','roomId','chatId','chatroom_id'])if(item[key]!=null){
      requireThat((typeof item[key]==='string'||Number.isSafeInteger(item[key]))&&String(item[key]).trim(),'群编号无效。')
      groupIds.add(String(item[key]).trim())
    }
    requireThat(names.size<=1&&groupIds.size<=1,'记录包含多个群，请选择单个群的文件。')
    if(item===meta||item===meta?.input)continue
    const at=toBeijingIso(item.time??item.at)
    if(at.slice(0,10)<scope.start||at.slice(0,10)>scope.end){outside++;continue}
    if(!item.text?.trim()||item.code&&item.code!=='1'||item.type&&!/^(?:文本消息|文字消息|文本|文字|text|1)$/i.test(item.type)){skipped++;continue}
    const row={id:item.id,at,sender:item.sender??item.speakerId,text:item.text}
    if(item.name)row.name=item.name
    if(item.replyTo!=null)row.replyTo=item.replyTo
    rows.push(row)
    requireThat(rows.length<=5000,'此范围超过 5000 条文字，请缩短日期范围。')
    ids.add(String(row.id).trim())
  }
  requireThat(rows.length,'找到了群文件，这段时间没有文字消息。请修改起止日期。')
  let unlinked=0
  for(const row of rows)if(row.replyTo!=null&&!ids.has(String(row.replyTo).trim())){delete row.replyTo;unlinked++}
  rows.sort((a,b)=>a.at.localeCompare(b.at))
  speakers(rows)
  return {rows,skipped,outside,unlinked,duplicates:0}
}
