// Pure, bounded import of static records. No DOM, script execution, URL resolution or network.
import {Parser,decodeHTMLStrict} from './html-text.mjs'
import {parseChat,toBeijingIso,MAX_TEXT} from './normalize.mjs'
import {nameKey,validScope} from './query.mjs'
import {readCSV} from './archive.mjs'

export const isDocument=name=>/\.(?:html?|md|markdown)$/i.test(name)
export const isChatTable=name=>isDocument(name)||/\.csv$/i.test(name)
export const documentLimit=8*MAX_TEXT
const check=(ok,message='请检查聊天文件中的时间、发言人和内容。')=>{if(!ok)throw Error(message)}
const noMessages='没找到可识别的聊天。请选择包含消息表格或带时间和发言人的 HTML、Markdown。仅靠脚本显示的网页无法读取。'
const missingSpeaker='文件里缺少发言人。若全部消息来自同一人，请补填发言人全名，否则请提供带发言人列的文件。'
const maxRows='每个文件最多 5000 条记录，正文合计不超过 1 MB，请缩小范围。'
const tooComplex='文件结构过大或过于复杂，请缩小导出范围。'
const conflict='文件中的发言人不一致，不能替换或猜测发言人。'
const key=x=>typeof x==='string'&&x.trim()&&x.length<=128&&!/[\p{Cc}\p{Cf}]/u.test(x)
const clock=/^\d{1,2}:\d\d(?::\d\d(?:\.\d{1,3})?)?$/
const date=/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:\s*[(（]?星期[一二三四五六日天][)）]?)?$/
const formatDay=s=>{const d=date.exec(s.trim());return d?d.slice(1,4).join('-'):''}
const loose=s=>s.trim().replace(/^(?:\*\*|__)(.+?)(?:\*\*|__)$/,'$1').trim()
const keys={
  time:['时间','发送时间','消息时间','日期时间','time','timestamp','datetime','at'],
  day:['日期','date','day'],group:['群名','群聊','群聊名','群聊名称','群名称','group','groupname','chat'],
  sender:['发送者','发送人','发言人','发言者','姓名','昵称','用户名','成员','sender','speaker','author','name','from'],
  type:['消息类型','类型','type','kind'],text:['内容','正文','消息','消息内容','聊天内容','文本','text','content','message']
}
const alias=new Map(Object.entries(keys).flatMap(([field,names])=>names.map(n=>[n,field])))
function tableColumns(cells){
  const names=cells.map(s=>alias.get(loose(s).normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/\(北京时间\)$/,'')))
  if(!names.includes('time')||!names.includes('text'))return
  const fields=names.filter(Boolean)
  check(new Set(fields).size===fields.length,'表头有重复含义的列，请只保留一组时间、发言人和内容。')
  return names
}
function addTableRow(out,schema,cells){
  if(!cells.some(s=>s.trim()))return
  check(schema.length===cells.length,'表格列数不一致。正文里的竖线请写成 \\| 或 &#124;。')
  const row={day:out.day,headingDay:out.headingDay}
  schema.forEach((k,i)=>{if(k)row[k]=cells[i]})
  if(schema.includes('sender'))check(key(row.sender),'发言人列存在空值，请在原文件中补全。')
  if(schema.includes('group'))check(key(row.group),'群名列存在空值，请在原文件中补全。')
  if(schema.includes('type'))check(key(row.type),'消息类型列存在空值，请在原文件中补全。')
  out.add(row)
}
function metadata(out,line){
  const t=loose(line.replace(/^#{1,6}\s+/,'')),day=formatDay(t)
  if(day){out.headingDay=out.day=day;return true}
  if(out.rows.length||t.length>350)return false
  const sender=t.match(/^(?:按原导出文件的)?发送者名称[“「"]([^”」"]{1,128})[”」"]精确筛选/u)?.[1]||
    t.match(/^(?:发言人|发送者|讲师|仅看发言人)\s*[:：]\s*(.{1,128})$/u)?.[1]
  const group=t.match(/^(?:群名|群聊|群聊名称)\s*[:：]\s*(.{1,100})$/u)?.[1]
  if(sender){
    check(!out.speaker||out.speaker===sender.trim(),conflict)
    out.speaker=sender.trim()
  }
  if(group){
    check(!out.group||out.group===group.trim(),'文件中的群名不一致。')
    out.group=group.trim()
  }
  return !!(sender||group)
}
function plain(out,source){
  const lines=[]
  let day=out.defaultDay
  for(const raw of source.split('\n')){
    const line=raw.trim()
    const heading=line.replace(/^#{1,6}\s+/,'')
    const d=formatDay(loose(heading))
    if(d){day=d;continue}
    if(!lines.length&&metadata(out,heading))continue
    if(/^#{1,6}\s/.test(line)&&!/\d{1,2}:\d\d/.test(line))continue
    if(!line){if(lines.length)lines.push('');continue}
    // 仅移除消息头中的 Markdown 标记，保留正文内的符号。
    let header=heading.replace(/^[-*]\s+/,'').replace(/^(?:\*\*|__)(.{1,100}?)(?:\*\*|__)\s*/,'$1 ')
      .replace(/^\[((?:\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+)?\d{1,2}:\d\d(?::\d\d)?)\]\s*/,'$1 ')
      .replace(/^((?:\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+)?\d{1,2}:\d\d(?::\d\d)?\s+)(?:\*\*|__)(.{1,80}?)(?:\*\*|__)(?=\s*[：:])/,'$1$2')
      .replace(/^([^:：\n]{1,80}?\s+)(?:\*\*|__)(\d{1,2}:\d\d(?::\d\d)?)(?:\*\*|__)/,'$1$2')
    if(/^\d{1,2}:\d\d(?::\d\d)?\s/.test(header)&&day)header=day+' '+header
    else if(day)header=header.replace(/^([^:：\n]{1,80}?)\s+(\d{1,2}:\d\d(?::\d\d)?)(?=\s*[:：]|$)/,'$1 '+day+' $2')
    const isHead=/^(?:[^:：\n]{1,80}\s+)?(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}\s+)?\d{1,2}:\d{2}/.test(header)
    if(!lines.length&&!isHead)throw Error(noMessages)
    lines.push(isHead?header:raw)
  }
  check(lines.length,noMessages)
  for(const r of parseChat(lines.join('\n'),out.defaultDay))out.add(r)
}
function mdCells(line){
  let s=line.trim()
  if(s.startsWith('|'))s=s.slice(1)
  const cells=[]
  let start=0
  for(let i=0;i<s.length;i++){
    if(s[i]==='\\'){i++;continue}
    if(s[i]!=='|')continue
    cells.push(s.slice(start,i));start=i+1
    check(cells.length<=64,tooComplex)
  }
  if(start<s.length)cells.push(s.slice(start))
  return cells.map(v=>decodeHTMLStrict(v.trim().replace(/\\([|\\])/g,'$1').replace(/<br\s*\/?>/gi,'\n')))
}
function markdown(out,raw){
  const lines=raw.split('\n')
  check(lines.length<=80000,tooComplex)
  const text=[]
  let table=false,fence=''
  for(let i=0;i<lines.length;i++){
    const line=lines[i].trim()
    if(/^(?:~~~|\x60\x60\x60)/.test(line)){
      if(!fence)fence=line.slice(0,3)
      else if(line.startsWith(fence))fence=''
      continue
    }
    if(fence)continue
    if(line.includes('|')&&lines[i+1]?.includes('|')){
      const div=mdCells(lines[i+1])
      if(div.length&&div.every(v=>/^:?-{2,}:?$/.test(v))){
        const cols=tableColumns(mdCells(line))
        i++
        if(cols){
          check(div.length===cols.length,'Markdown 表格分隔行与表头不一致。')
          table=true
          while(i+1<lines.length&&lines[i+1].includes('|'))addTableRow(out,cols,mdCells(lines[++i]))
          if(lines[i+1]?.trim()&&!/^#{1,6}\s+/.test(lines[i+1].trim())&&lines[i+2]?.includes('|'))
            throw Error('表格中有断行，请用 <br> 表示正文换行。')
        }
        continue
      }
    }
    if(/^#{1,6}\s/.test(line)||!out.rows.length&&!line.includes('|'))metadata(out,line)
    if(!table)text.push(lines[i])
  }
  if(!table)plain(out,text.join('\n'))
}

const ignored=new Set('head script style template noscript iframe object svg math canvas textarea select form nav aside footer button audio video'.split(' '))
const blocks=new Set('article h1 h2 h3 h4 h5 h6 pre div section p li header main'.split(' '))
function html(out,raw){
  const stack=[],plainText=[]
  let skip=0,events=0,card,table,tr,cell,field,meta,hasTable=false,hasCards=false
  const add=text=>{
    if(skip)return
    if(cell)cell.parts.push(text)
    else if(field)field.parts.push(text)
    else if(meta)meta.parts.push(text)
    if(!table&&!card&&!hasTable&&!hasCards)plainText.push(text)
  }
  // 只遍历静态标记。外部资源、脚本、样式与事件属性均不会交给浏览器渲染。
  const parser=new Parser({
    onopentag(tag,a){
      check(++events<=150000&&stack.length<100,tooComplex)
      stack.push(tag)
      if(skip||ignored.has(tag)||'hidden' in a||a['aria-hidden']==='true'){skip++;return}
      if(tag==='br'||blocks.has(tag)&&!field&&!cell)add('\n')
      else if(['p','div','li'].includes(tag)&&(field||cell)){
        const lines=(field||cell).parts
        if(lines.length&&!lines.at(-1).endsWith('\n'))add('\n')
      }
      if(/^h[1-6]$/.test(tag)&&!table&&!card)plainText.push('## ')
      if(tag==='table'){
        check(!table&&!card,'暂不支持嵌套消息表格。')
        table={};return
      }
      if(table){
        if(tag==='tr')tr=[]
        if(tr&&(tag==='th'||tag==='td')){
          check(tr.length<64&&(!table.cols||!a.colspan||a.colspan==='1'),'消息表格请不要合并单元格。')
          cell={tag,parts:[]}
        }
        return
      }
      const names=(a.class||'').toLowerCase().split(/\s+/)
      if((tag==='article'||tag==='div')&&(a['data-g']||a['data-time']||a['data-sender']||
          tag==='article'&&a['data-day']||names.includes('message')||names.includes('chat-message'))&&!card){
        check(!card,'消息卡片存在嵌套。')
        hasCards=true
        card={depth:stack.length,group:a['data-g']||a['data-group'],day:a['data-day']||out.day,headingDay:out.headingDay,
          sender:a['data-sender'],type:a['data-kind']||a['data-type'],time:a['data-time']}
        return
      }
      if(card&&!field){
        const key=tag==='time'||names.some(n=>/^(?:time|timestamp|message-time)$/.test(n))?'time':
          names.some(n=>/^(?:sender|nickname|author|message-sender)$/.test(n))?'sender':
          tag==='div'&&!a.class||names.some(n=>/^(?:content|text|message-text|message-content)$/.test(n))?'text':null
        if(key)field={depth:stack.length,key,parts:[],value:tag==='time'?a.datetime:null}
      }
      if(!card&&!meta&&(/^h[1-6]$/.test(tag)||tag==='p'&&!hasTable&&!hasCards))
        meta={depth:stack.length,parts:[],day:a['data-day']}
    },
    ontext:add,
    onclosetag(tag){
      if(skip){skip--;stack.pop();return}
      if(cell?.tag===tag){tr.push(cell.parts.join('').trim());cell=null}
      if(tag==='tr'&&tr&&table){
        const cols=tableColumns(tr)
        if(cols){table.cols=cols;hasTable=true}
        else if(table.cols)addTableRow(out,table.cols,tr)
        tr=null
      }
      if(tag==='table')table=null
      if(field?.depth===stack.length){
        const value=(field.value||field.parts.join('')).trim()
        if(card[field.key]!=null&&card[field.key]!==value)throw Error('消息卡片有冲突的时间或正文，请核对文件。')
        card[field.key]=value;field=null
      }
      if(card?.depth===stack.length){
        check(card.text!=null,'消息卡片缺少正文。')
        out.add(card);card=null
      }
      if(meta?.depth===stack.length){
        metadata(out,meta.day||meta.parts.join('').trim());meta=null
      }
      if(blocks.has(tag)&&!field&&!cell)add('\n')
      stack.pop()
    }
  },{decodeEntities:true})
  parser.end(raw)
  if(!hasTable&&!hasCards)plain(out,plainText.join(''))
}

export async function readDocument(file,signal,{day='',speaker=''}={}){
  signal.throwIfAborted()
  check(isChatTable(file?.name),'请选择 HTML、Markdown 或 CSV 聊天记录。')
  check(file.size>0&&file.size<=documentLimit,'请选择非空、8 MB 以内的聊天文件。')
  check(!speaker||key(speaker),missingSpeaker)
  const buffer=await file.arrayBuffer()
  signal.throwIfAborted()
  let raw
  try{raw=new TextDecoder('utf-8',{fatal:true}).decode(buffer)}catch{throw Error('请把聊天文件另存为 UTF-8 编码。')}
  check(!raw.includes('\0'),'请使用 UTF-8 文字记录。')
  raw=raw.replace(/\r\n?/g,'\n')
  const rows=[],groups=new Set(),authors=new Set()
  const inferred=file.name.replace(/\.[^.]+$/,'').trim()
  let chars=0,inferredGroup=false,hasGroup=false
  const out={rows,defaultDay:day,day,group:'',speaker:speaker.trim(),add(r){
    const date=(r.day||out.day||'').trim(),when=r.time?.trim()||''
    if(clock.test(when))check(date,'记录缺少日期，请补填同一天的日期，或使用带日期标题的聊天记录。')
    const at=toBeijingIso(clock.test(when)?(formatDay(date)||date)+' '+when:when)
    for(const d of [r.day,r.headingDay])if(d&&(d!==out.defaultDay||r.headingDay))
      check(toBeijingIso((formatDay(d)||d)+' 12:00').slice(0,10)===at.slice(0,10),'日期标题和消息时间不一致，请核对原文件。')
    const sender=r.sender?.trim()||out.speaker
    check(key(sender),missingSpeaker)
    check(!out.speaker||out.speaker===sender,conflict)
    const explicit=r.group?.trim()||out.group
    if(explicit)hasGroup=true
    else inferredGroup=true
    check(!(inferredGroup&&hasGroup),'部分消息没有群名，请先核对原文件。')
    const group=explicit||inferred,text=r.text?.trim()||''
    const attachment=text.match(/^\[(图片|视频|语音|文件|链接|表情|动画表情|引用|引用回复)\](?:\s|$)/)?.[1]
    const type=r.type?.trim()||attachment||'文本'
    check(key(group)&&group.length<=100&&key(type),'群名或消息类型缺失或过长。')
    const usable=/^(?:文本|文本消息|文字|文字消息|text|1)$/i.test(type)
    check(text||!usable,'有文字消息缺少正文，请检查该行内容。')
    chars+=text.length
    check(rows.length<5000&&text.length<=16000&&chars<=MAX_TEXT,maxRows)
    groups.add(group);authors.add(sender)
    check(groups.size<=100&&authors.size<=500,'群聊或发言人过多，请缩小范围。')
    rows.push({id:rows.length+1,group,sender,at,type,text,usable})
  }}
  if(/\.csv$/i.test(file.name)){
    let schema
    readCSV(raw,cells=>{
      if(!schema){
        schema=tableColumns(cells)
        check(schema,'CSV 表头至少需要时间和内容两列。')
      }else addTableRow(out,schema,cells)
    })
  }else if(/\.html?$/i.test(file.name))html(out,raw)
  else markdown(out,raw)
  signal.throwIfAborted()
  check(rows.length,noMessages)
  rows.sort((a,b)=>a.at.localeCompare(b.at)||a.id-b.id)
  return {kind:'loaded',collection:true,groups:[...groups],rows,inferredGroup}
}

export function selectDocument(doc,{group='',sender='',start='',end=''}={},explicitNames){
  if(start||end)validScope({group:'文件',start:start||'1970-01-01',end:end||'2099-12-31'})
  const full=group.trim()
  const names=explicitNames??(!full?[]:doc.groups.some(g=>nameKey(g)===nameKey(full))?[full]:full.split(/[,，、]/u).map(x=>x.trim()))
  const groups=names.length?[]:doc.groups
  for(const name of names){
    const matches=doc.groups.filter(g=>nameKey(g)===nameKey(name))
    if(matches.length>1)return {kind:'ambiguous'}
    if(matches.length&&!groups.includes(matches[0]))groups.push(matches[0])
  }
  if(!groups.length)return {kind:'missing'}
  if(names.length&&groups.length!==names.length)return {kind:'incomplete'}
  const set=new Set(groups),who=sender.trim()
  const dated=doc.rows.filter(r=>set.has(r.group)&&(!start||r.at.slice(0,10)>=start)&&(!end||r.at.slice(0,10)<=end))
  if(!dated.length)return {kind:'outside'}
  const rows=who?dated.filter(r=>r.sender===who):dated
  if(!rows.length)return {kind:'speaker'}
  return {...doc,groups,rows,name:groups.join('、')}
}
