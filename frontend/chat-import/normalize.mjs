// 导入可读聊天文本并转换为匿名消息。
// 保留转换接口与匿名编号。仅转换用户提供的行，移除进程调用、路径和写文件逻辑。
import {check,checkInput} from '../../shared/contract.mjs'

export const MAX_TEXT=1024*1024
export const MAX_DB=8*1024*1024
const limit=5000
const datePart='\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}'
const timePart='\\d{1,2}:\\d{2}(?::\\d{2})?'
const calendar=/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})?$/
const clock='(?:('+datePart+')\\s+)?('+timePart+')'
const bySender=new RegExp('^([^：:\\n]{1,80}?)\\s+'+clock+'(?:\\s*[：:]\\s*(.*))?$','u')
const byTime=new RegExp('^'+clock+'\\s+([^：:\\n]{1,80}?)\\s*[：:]\\s*(.*)$','u')
const invalidTime='时间或日期无效，请保留完整年月日、小时和分钟。'

export function toBeijingIso(value) {
  const raw=typeof value==='number'?String(value):typeof value==='string'?value.trim():''
  let ms
  if(/^(?:\d{10}|\d{13})$/.test(raw)){
    ms=Number(raw)*(raw.length===10?1000:1)
  }else{
    const match=calendar.exec(raw)
    check(match,invalidTime)
    const [,year,month,day,hour,minute,second='00',fraction='0',zone='+08:00']=match
    const date=new Date(Date.UTC(+year,+month-1,+day,+hour,+minute,+second,Number(fraction.padEnd(3,'0'))))
    check(date.getUTCFullYear()===+year && date.getUTCMonth()===month-1 && date.getUTCDate()===+day &&
      +hour<24 && +minute<60 && +second<60,invalidTime)
    if(zone==='Z')ms=date.getTime()
    else {
      const h=Number(zone.slice(1,3)),m=Number(zone.slice(4))
      check(h<=14 && m<60 && (h<14||!m),invalidTime)
      ms=date.getTime()-(zone[0]==='-'?-1:1)*(h*60+m)*60000
    }
  }
  check(ms>0 && ms<=Date.UTC(2100,0,1),invalidTime)
  return new Date(ms+8*3600000).toISOString().replace('Z','+08:00')
}

function key(value,msg) {
  check(typeof value==='string'||Number.isSafeInteger(value),msg)
  const v=String(value).trim()
  check(v && v.length<=128 && !/[\p{Cc}\p{Cf}]/u.test(v),msg)
  return v
}

function field(row,names,msg) {
  const keys=names.filter(k=>row[k]!=null).map(k=>key(row[k],msg))
  check(new Set(keys).size<=1,msg)
  return keys[0]
}

function inspect(rows){
  check(Array.isArray(rows) && rows.length>0 && rows.length<=limit,'请提供 1 至 5000 条消息。')
  const ids=new Set(),groups=new Set(),people=new Map(),list=[]
  let chars=0
  for(const row of rows){
    check(row && typeof row==='object'&&!Array.isArray(row),'需要消息对象。')
    check(row.text==null||typeof row.text==='string','消息正文需要是文本。')
    const text=row.text?.trim()??''
    if(!text)continue
    chars+=text.length
    check(chars<=MAX_TEXT && text.length<=16000,'消息过长，请缩小导出范围。')
    const sender=field(row,['sender','speakerId'],'发言人编号缺失或冲突。')
    check(sender,'缺少发言人编号。')
    const id=key(row.id,'缺少有效的消息编号。')
    check(!ids.has(id),'消息编号重复，请重新导出。')
    ids.add(id)
    groups.add(field(row,['room','groupId','roomId','chatId'],'群编号不一致。')??'')
    check(groups.size===1,'一次只导入一个群，请先按群拆分记录。')
    const at=toBeijingIso(row.time??row.at)
    if(row.time!=null && row.at!=null)check(at===toBeijingIso(row.at),'同一行时间冲突。')
    const name=row.name==null?'':key(row.name,'请检查发言人称呼。')
    if(!people.has(sender))people.set(sender,{sender,name,count:0})
    const person=people.get(sender)
    person.count++
    check(people.size<=500,'发言人超过 500 人，请缩小范围。')
    const reply=row.replyTo==null?'':key(row.replyTo,'回复编号无效。')
    list.push({id,sender,text,at,name,reply})
  }
  check(list.length,'记录中没有文本消息。')
  for(const row of list)check(!row.reply||row.id!==row.reply&&ids.has(row.reply),'回复的原消息缺失或指向自身，请检查导出范围。')
  return {list:list.sort((a,b)=>a.at.localeCompare(b.at)),people}
}

export function speakers(rows){
  return [...inspect(rows).people.values()]
}

function transcript(raw,day){
  const rows=[]
  let current
  function finish(){
    if(!current)return
    current.text=current.lines.join('\n').trim()
    delete current.lines
    check(current.text,'有消息头缺少正文，请检查换行。')
    rows.push(current)
  }
  for(const line of raw.split(/\r\n?|\n/)){
    const clean=line.trim()
    const front=byTime.exec(clean),back=front?null:bySender.exec(clean)
    if(front||back){
      finish()
      const [,date,time,sender,initial]=front??[null,back[2],back[3],back[1],back[4]]
      check(date||day,'消息缺少日期，请补填同一天的日期，跨日请逐条注明。')
      current={id:rows.length+1,sender:sender.trim(),time:toBeijingIso((date||day)+' '+time),
        lines:initial?[initial]:[]}
    }else if(clean||current){
      check(current && !/^\S.{0,70}\s+\d{1,2}:\d{1,2}(?::\d+)?(?:\s|$)/.test(clean),
        '无法识别消息头，请按示例保留发言人、日期和时间。')
      current.lines.push(line)
    }
  }
  finish()
  return rows
}

export function parseChat(raw,day=''){
  check(typeof raw==='string'&&raw.length<=MAX_TEXT && new TextEncoder().encode(raw).length<=MAX_TEXT,
    '请将文本或 JSON 控制在 1 MB 以内。')
  const s=raw.trim()
  check(s && !s.includes('\0'),'请输入 UTF-8 聊天文本。')
  let rows
  if(/^[\[{]/.test(s)){
    let data
    try{data=JSON.parse(s)}catch{throw Error('JSON 无法解析，请检查文件。')}
    rows=Array.isArray(data)?data:data?.input?.messages??data?.messages
  }else rows=transcript(s,day)
  inspect(rows)
  return rows
}

// 只折叠全角字母和数字供匹配，没命中的原话保留原标点、拼写与换行。
function maskFor(rows){
  const identities=new Set()
  for(const {sender,name} of rows){
    for(const v of [sender,name])if(v && !/^(?:老师|讲师|学员|导师|同学|学生|用户|助教)$/.test(v))identities.add(v)
  }
  const fold=t=>t.replace(/[\uFF01-\uFF5E]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
  const escape=t=>fold(t).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const literals=[...identities].sort((a,b)=>b.length-a.length).map(escape)
  const ids=literals.filter(v=>v.length>=3||/[\u3400-\u9fff]/.test(v))
  const short=literals.filter(v=>!ids.includes(v))
  const tokens=[
    'https?://[^\\s，。；！？、<>“”]+',
    '[a-z0-9_.+%-]{1,80}@[a-z0-9.-]+\\.[a-z]{2,24}',
    'wxid_[a-z0-9_-]*',
    '(?:\\+?86[- ]?)?1[3-9](?:[- ]?\\d){9}(?!\\d)',
    '(?:微信号|手机号|电话|联系方式|QQ号)\\s*[:是]?\\s*[a-z0-9_-]{5,}',
    ...(ids.length?['(?:'+ids.join('|')+')']:[]),
    ...(short.length?['(?<![a-z0-9])(?:'+short.join('|')+')(?![a-z0-9])']:[])
  ]
  const pattern=new RegExp(tokens.join('|'),'gi')
  return text=>{
    const cleaned=text.replace(/[\p{Cf}\u0000-\u0008\u000b-\u001f]/gu,'')
    check(!/(?:\b(?:sk|ghp|github_pat)[_-][A-Za-z0-9_-]{12,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:password|api[_-]?key|bearer|密码|密钥)\s*[:= ]\s*\S+)/i.test(fold(cleaned)),
      '疑似存在凭据，请先从导出记录中移除。')
    let result='',last=0
    for(const match of fold(cleaned).matchAll(pattern)){
      result+=cleaned.slice(last,match.index)+'【已隐藏】'
      last=match.index+match[0].length
    }
    result+=cleaned.slice(last)
    check(result.trim()&&!/wxid_/i.test(fold(result).normalize('NFKC')),'检测到未识别的账号或空消息，请先手工脱敏。')
    return result
  }
}

// 只生成供本机核对的副本。非文字不参与原话提取，链接不做自动跳转。
export function reviewCollection(rows,groups,maskNames=[]){
  const mask=maskFor([...rows,...[...groups,...maskNames].map(name=>({name}))])
  return rows.map(({id,group,type,text,at,usable})=>{
    let body=''
    if(text.trim()){
      try{body=mask(text)}catch{body='【内容需先脱敏】'}
    }
    return {id,group,type,at,usable,text:body||'【未附文字】'}
  })
}

export function anonymizeRowsToShijinInput(rows,targetRawSenderId,options={}){
  const rawTarget=key(targetRawSenderId,'请先选择讲师。')
  const teacherId='teacher-01',idPrefix='wx'
  check((options.teacherId??teacherId)===teacherId && (options.idPrefix??idPrefix)===idPrefix,
    '请使用标准匿名编号，避免角色冲突。')
  const {list,people}=inspect(rows)
  check(people.has(rawTarget),'讲师未在本批消息中发言。')
  const senderMap=new Map()
  const anonymizeSender=sender=>{
    if(sender===rawTarget)return teacherId
    if(!senderMap.has(sender))senderMap.set(sender,'student-'+String(senderMap.size+1).padStart(4,'0'))
    return senderMap.get(sender)
  }
  const groups=options.sourceGroups
  const mask=maskFor(groups?[...list,...[...groups,...(options.maskNames??[])].map(name=>({name}))]:list)
  const source=new Map()
  if(groups)for(const row of rows){
    const n=groups.indexOf(row.group)+1
    check(n>0&&Number.isSafeInteger(row.id)&&row.id>0,'合并表来源缺失，请重新导入。')
    source.set(String(row.id),idPrefix+'-g'+n+'-'+row.id)
  }
  const refs=new Map(list.map(({id},i)=>[id,source.get(id)??idPrefix+'-'+(i+1)]))
  let maskedMessages=0
  const messages=list.map(row=>{
    const text=mask(row.text)
    if(text!==row.text)maskedMessages++
    return {id:refs.get(row.id),speakerId:anonymizeSender(row.sender),text,at:row.at,
      ...(row.reply?{replyTo:refs.get(row.reply)}:{})}
  })
  const input={teacherId,messages}
  checkInput(input)
  return {input,stats:{rawRowCount:rows.length,keptMessages:messages.length,skippedEmpty:rows.length-messages.length,
    uniqueSpeakers:people.size,maskedMessages}}
}
