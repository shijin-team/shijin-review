import {createHash} from 'node:crypto'
import {lstatSync,readdirSync,readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {unpack} from './companion/archive.mjs'
import {endpoint,legacyEndpoint} from './companion/protocol.mjs'
export const helperName='shijin-gpt-windows.zip'

export const assets=['mark.svg','photo.svg','style.css','appearance/desk.css','appearance/dates.css',
  'appearance/import.css','appearance/river.webp','appearance/film.webp','appearance/prints.webp']
export const allow=[...assets,'index.html','404.html','_headers','studio.js','organize-worker.js','pages.css',
  'intake/poster.json','intake/sheet.json','intake/record.json','same-name.json','licenses.txt',helperName]
const rules=[
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
  /\b(?:github_pat_|gh[oprsu]_|sk-|xox[baprs]-|wxid_|AKIA|ASIA)[\w-]{12,}/i,
  /(?:mysql|mongodb(?:\+srv)?|postgres(?:ql)?|redis):\/\/[^\s"']+@/i,
  /\b(?:api_key|access_token|refresh_token|client_secret)\b["']?\s*[:=]\s*["'][^\s'"]{8,}["']/i,
  /(?:[a-z]:[\\\/]+Users[\\\/]|\/Users\/[a-z]|\/home\/[a-z]|xwechat_files|127\.0\.0\.1:\d|localhost:\d|sourceMappingURL=)/i
]
export function assertFile(name,bytes){
  if(!allow.includes(name)||!bytes.length||bytes.length>25*1024*1024)throw Error('发布范围或大小异常 '+name)
  if(!name.endsWith('.webp')){
    const raw=name===helperName?Object.values(unpack(bytes)).join('\n'):bytes.toString('utf8')
    // 只允许新版和兼容版的精确配对地址。其他本机地址及路径仍拒绝。
    const data=name==='studio.js'?[endpoint,legacyEndpoint].reduce((text,origin)=>
      text.replaceAll('"'+origin+'"','"paired-origin"').replaceAll('"'+origin+'/pair"','"paired-view"'),raw):raw
    for(const [i,rule] of rules.entries())if(rule.test(data))throw Error('需复核 '+name+'，命中本地信息检查 '+(i+1))
  }
}
export function audit(dir,{previous=false}={}){
  const seen=[]
  function visit(path){
    const target=resolve(dir,path)
    const info=lstatSync(target)
    if(info.isSymbolicLink())throw Error('不允许符号链接 '+path)
    if(info.isDirectory()){
      if(path&&!['intake','appearance'].includes(path))throw Error('未知目录 '+path)
      return readdirSync(target).sort().forEach(child=>visit(path?path+'/'+child:child))
    }
    if(!info.isFile()||info.nlink!==1)throw Error('不是普通独立文件 '+path)
    const bytes=readFileSync(target)
    assertFile(path,bytes)
    seen.push({path,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')})
  }
  visit('')
  const legacy=previous&&!seen.some(x=>x.path===helperName)
  if(seen.length!==allow.length-Number(legacy)||seen.length>20000)throw Error('缺少发布文件')
  const sum=seen.reduce((acc,x)=>acc+x.size,0)
  const largest=seen.reduce((a,b)=>a.size<b.size?b:a)
  const id=createHash('sha256').update(JSON.stringify(seen)).digest('hex')
  return {id,count:seen.length,sum,largest,seen}
}
