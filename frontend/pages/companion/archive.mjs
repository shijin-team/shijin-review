// 纯文本、无压缩、无隐藏条目。生成可复核的固定三文件 ZIP，扫描时按同一规则重建逐字节比对。
import {crc32} from 'node:zlib'
const names=['Start.cmd','assistant.cjs','README.txt']
const ints=(...numbers)=>Buffer.concat(numbers.map(x=>{
  const big=Array.isArray(x)
  const b=Buffer.alloc(big?4:2)
  b.writeUIntLE(big?x[0]:x,0,b.length)
  return b
}))
const check=x=>{if(!x)throw Error('本机助手包结构有误')}
export function archive(files){
  check(Object.keys(files).length===names.length)
  const records=[],dir=[]
  let position=0
  for(const path of names){
    check(typeof files[path]==='string'&&files[path].length>0&&!files[path].includes('\0'))
    const bytes=Buffer.from(files[path]),name=Buffer.from(path)
    check(bytes.length<1500000)
    const info=ints(20,0x800,0,0,0x5d99,[crc32(bytes)],[bytes.length],[bytes.length],name.length,0)
    const record=Buffer.concat([ints([0x04034b50]),info,name,bytes])
    records.push(record)
    dir.push(Buffer.concat([ints([0x02014b50],20),info,ints(0,0,0,[0],[position]),name]))
    position+=record.length
  }
  const central=Buffer.concat(dir)
  return Buffer.concat([...records,central,ints([0x06054b50],0,0,names.length,names.length,[central.length],[position],0)])
}
export function unpack(buf){
  let position=0
  const files={}
  for(const name of names){
    const n=buf.readUInt32LE(position+18)
    const start=position+30+name.length
    check(buf.subarray(position+30,start).toString()===name)
    files[name]=buf.subarray(start,start+n).toString('utf8')
    position=start+n
  }
  check(archive(files).equals(buf))
  return files
}
