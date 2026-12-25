// Browser port of WeChatBridge's WeChatNativeArchive and WeChatTranscriptRecord
// b41a6f70aa2d38b5bc02948b46d7ba8aaf5944ac · MIT © 2026 qzz0518. See LICENSE-WeChatBridge.txt.
// Single user-chosen transcript, in memory. No file extraction, active content, remote services or attachment rendering.
import {MAX_TEXT,parseChat,toBeijingIso} from '../chat-import/normalize.mjs'
const invalid='没有识别出完整的微信消息。请在微信里多选文字后合并转发，或选择原始聊天 TXT。'
const broken='微信分享包损坏或格式不支持，请在微信里重新选择并转发。'
const tooBig='本次文字过多。请分批转发，每次最多 5000 条、1 MB 聊天正文。'
const requireOk=(value,message=broken)=>{if(!value)throw Error(message)}
const decoder=new TextDecoder('utf-8',{fatal:true})
const decode=bytes=>{try{return decoder.decode(bytes)}catch{throw Error('聊天记录不是可读的 UTF-8 文字。请使用微信原始分享包。')}}
const MAX_TXT=4*MAX_TEXT
const media=/^(?:\[|【)(图片|动画表情|表情|语音|视频|小视频|音频|文件|链接|聊天记录|小程序|位置|分享|引用(?:回复)?|名片|红包|转账|通话|应用消息|image|audio|video|file|sticker|link)(?:\]|】)/iu
function message(id,sender,time,text){
  sender=String(sender??'').trim()
  text=text.trim()
  requireOk(sender.length&&sender.length<=128&&!/[\p{Cc}\p{Cf}]/u.test(sender)&&text.length&&!text.includes('\0'),invalid)
  requireOk(text.length<=16000&&id<=5000,tooBig)
  const kind=media.exec(text)?.[1]||(/^https?:\/\/\S+$/i.test(text)?'链接':'文本')
  return {id,sender,at:toBeijingIso(time),text,type:kind,usable:kind==='文本'}
}
export function parseTranscript(raw,{nativeOnly=false}={}){
  requireOk(typeof raw==='string'&&raw.length<=MAX_TXT&&new TextEncoder().encode(raw).length<=MAX_TXT,tooBig)
  const body=raw.replace(/\r\n?/g,'\n').trim()
  requireOk(body.length&&!body.includes('\0'),invalid)
  let rows=[]
  if(body.startsWith('·')){
    const headers=[...body.matchAll(/^·([^\n]+)\n(\d{4})年(\d{1,2})月(\d{1,2})日[ \t]+(\d{1,2}:\d\d(?::\d\d)?)[ \t]*(?=\n|$)/gmu)]
    requireOk(headers.length&&headers[0].index===0,invalid)
    requireOk(headers.length<=5000,tooBig)
    for(let i=0;i<headers.length;i++){
      const m=headers[i]
      const text=body.slice(m.index+m[0].length,headers[i+1]?.index??body.length).trim()
      requireOk(!/^·[^\n]+\n\d{4}年.*日/mu.test(text),invalid)
      rows.push(message(i+1,m[1],m[2]+'-'+m[3]+'-'+m[4]+' '+m[5],text))
    }
  }else{
    requireOk(!nativeOnly&&!/^[\[{]/.test(body),invalid)
    rows=parseChat(body).map((r,i)=>message(i+1,r.sender,r.time??r.at,r.text))
  }
  const people=new Set(rows.map(r=>r.sender))
  requireOk(people.size<=500,'参与人超过 500 人，请缩小分享范围。')
  requireOk(new TextEncoder().encode(rows.map(r=>r.text).join('')).length<=MAX_TEXT,tooBig)
  return rows.sort((x,y)=>x.at.localeCompare(y.at)||x.id-y.id)
}
export function selectRows(rows,{start,end,sender=''}){
  for(const day of [start,end]){
    requireOk(/^\d{4}-\d\d-\d\d$/.test(day),'请填完整的起止日期。')
    toBeijingIso(day+' 00:00')
  }
  requireOk(start<=end,'开始日期不能晚于结束日期。')
  const selected=rows.filter(r=>r.at.slice(0,10)>=start&&r.at.slice(0,10)<=end&&(!sender||r.sender===sender))
  requireOk(selected.length,'这段日期和发言人没有匹配的消息，请调整筛选范围。')
  return selected
}
function directory(data){
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength)
  function n(p,bytes=2){
    requireOk(p>=0&&p+bytes<=data.length)
    return bytes===4?view.getUint32(p,true):view.getUint16(p,true)
  }
  let end=-1
  for(let p=data.length-22;p>=Math.max(0,data.length-65557);p--){
    if(n(p,4)===0x06054b50&&p+22+n(p+20)===data.length){end=p;break}
  }
  requireOk(end>=0&&n(end+4)===0&&n(end+6)===0)
  const count=n(end+10),first=n(end+16,4)
  requireOk(count>0&&count<=1000&&n(end+8)===count&&first+n(end+12,4)===end)
  const seen=new Set(),entries=[],ranges=[]
  let pos=first,total=0
  for(let i=0;i<count;i++){
    requireOk(pos+46<=end&&n(pos,4)===0x02014b50)
    const flags=n(pos+8),method=n(pos+10),crc=n(pos+16,4),packed=n(pos+20,4),expanded=n(pos+24,4)
    const len=n(pos+28),next=pos+46+len+n(pos+30)+n(pos+32),offset=n(pos+42,4)
    requireOk(len>0&&len<=1024&&next<=end&&n(pos+34)===0&&offset+30<=first)
    requireOk((flags&~0x80e)===0&&[0,8].includes(method),'只支持未加密的普通微信 ZIP。请用微信的合并转发重新分享。')
    requireOk((total+=expanded)<=1024*MAX_TEXT)
    const name=decode(data.subarray(pos+46,pos+46+len)).normalize('NFC')
    const type=(n(pos+38,4)>>>16)&0xf000
    requireOk([0,0x4000,0x8000].includes(type)&&!seen.has(name))
    requireOk(!/[\\:\p{Cc}]/u.test(name)&&!name.startsWith('/')&&name.replace(/\/$/,'').split('/').every(s=>s&&s!=='.'&&s!=='..'))
    seen.add(name)
    requireOk(n(offset,4)===0x04034b50&&n(offset+6)===flags&&n(offset+8)===method&&n(offset+26)===len)
    if(!(flags&8))requireOk(n(offset+14,4)===crc&&n(offset+18,4)===packed&&n(offset+22,4)===expanded)
    const start=offset+30+len+n(offset+28)
    requireOk(start+packed<=first&&decode(data.subarray(offset+30,offset+30+len)).normalize('NFC')===name)
    ranges.push([offset,start+packed])
    if(type!==0x4000&&/\.txt$/i.test(name)&&!name.startsWith('__MACOSX/')&&!name.split('/').at(-1).startsWith('.')){
      entries.push({name,start,packed,expanded,crc,method})
    }
    pos=next
  }
  ranges.sort((a,b)=>a[0]-b[0])
  requireOk(pos===end&&ranges.every(([a],i)=>!i||ranges[i-1][1]<=a))
  const native=entries.filter(e=>e.name.split('/').at(-1)==='聊天记录.txt')
  const chosen=native.length?native:entries
  requireOk(chosen.length,'没找到聊天文字。请选含文字的微信记录，保留原始 ZIP。')
  requireOk(chosen.length===1,'分享包有多份文字，请一次选择一个会话，或选其中一份聊天 TXT。')
  return chosen[0]
}
function checksum(bytes){
  let n=-1
  for(const b of bytes){
    n^=b
    for(let k=0;k<8;k++)n=(n>>>1)^((n&1)?0xedb88320:0)
  }
  return (~n)>>>0
}
async function readZip(data){
  const {start,packed,expanded,method,crc}=directory(data)
  requireOk(expanded>0&&expanded<=MAX_TXT&&packed<=MAX_TXT+65536,tooBig)
  let result=data.subarray(start,start+packed)
  if(method===8){
    const stream=new Blob([result]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    const reader=stream.getReader()
    result=new Uint8Array(expanded)
    let written=0
    try{
      for(;;){
        const {done,value}=await reader.read()
        if(done)break
        requireOk(written+value.length<=expanded)
        result.set(value,written)
        written+=value.length
      }
      requireOk(written===expanded)
    }catch{throw Error(broken)}
    finally{await reader.cancel().catch(()=>{})}
  }
  requireOk(result.length===expanded&&checksum(result)===crc)
  return parseTranscript(decode(result),{nativeOnly:true})
}
export async function readTransfer(file){
  requireOk(file&&/\.(zip|txt)$/i.test(file.name),'请使用微信合并转发的 ZIP 或聊天 TXT。')
  const zip=/\.zip$/i.test(file.name)
  requireOk(file.size>0&&file.size<=(zip?64*MAX_TEXT:MAX_TXT),zip?'ZIP 需在 64 MB 以内，请少选一些视频或图片。':'TXT 需在 4 MB 以内，请分批转发。')
  let bytes
  try{bytes=new Uint8Array(await file.arrayBuffer())}catch{throw Error('文件无法读取，请再选择一次。')}
  requireOk(bytes.length===file.size)
  return zip?readZip(bytes):parseTranscript(decode(bytes))
}
