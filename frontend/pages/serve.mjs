import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join,extname} from 'node:path'
import {audit,allow} from './audit.mjs'

export async function serve(port=0){
  const dir=fileURLToPath(new URL('../../dist/',import.meta.url))
  audit(dir)
  const headers=Object.fromEntries(readFileSync(join(dir,'_headers'),'utf8').trim().split(/\r?\n/).slice(1)
    .map(line=>[line.slice(0,line.indexOf(':')).trim(),line.slice(line.indexOf(':')+1).trim()]))
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
    '.webp':'image/webp','.svg':'image/svg+xml','.zip':'application/zip','.json':'application/json; charset=utf-8','.txt':'text/plain; charset=utf-8'}
  const server=createServer((req,res)=>{
    const name=req.url.slice(1).split('?')[0]||'index.html'
    const ok=['HEAD','GET'].includes(req.method)&&allow.includes(name)&&name!=='_headers'
    const file=ok?name:'404.html'
    res.writeHead(ok?200:404,{...headers,'Content-Type':types[extname(file)]})
    res.end(req.method==='HEAD'?null:readFileSync(join(dir,file)))
  })
  await new Promise((resolve,reject)=>server.on('error',reject).listen(port,'127.0.0.1',resolve))
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>server.close()}
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log((await serve(Number(process.argv[2]||0))).url)
