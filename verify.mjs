// 只核对构建产物，不启动服务、不调用模型，也不读取用户的聊天记录。
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import {audit} from './frontend/pages/audit.mjs'

const expected=JSON.parse(readFileSync(new URL('./docs/build-manifest.json',import.meta.url),'utf8'))
const actual=audit(fileURLToPath(new URL('./dist/',import.meta.url)))
const byName=new Map(expected.seen.map(f=>[f.path,f]))
const bad=actual.seen.filter(f=>byName.get(f.path)?.sha256!==f.sha256).map(f=>f.path)
if(bad.length||actual.count!==expected.count||actual.id!==expected.id){
  throw new Error('与评审版文件清单不符，请检查依赖版本或源码变更。差异文件 '+bad.join(', '))
}
console.log('评审版构建文件核对通过，共 '+actual.count+' 项。')
console.log('SHA-256',actual.id)
