import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {production,port as defaultPort,actions,validID,drawLimit,jobTag,allowsJob} from './protocol.mjs'
import {popup} from './popup.mjs'
import {ensureEffort} from '../../effort.mjs'

const reject=(code,status)=>{throw Object.assign(Error(code),{status})}
async function read(req){
  if(req.headers['content-type']!=='application/json'||req.headers['x-shijin-page']!=='1')reject('LINK_EXPIRED',403)
  let size=0
  const chunks=[]
  for await(const part of req){
    if((size+=part.length)>131072)reject('AI_SIZE',413)
    chunks.push(part)
  }
  try{
    const data=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if(data&&typeof data==='object'&&!Array.isArray(data))return data
  }catch{}
  reject('INVALID_INPUT',400)
}
export async function createLink({port=defaultPort,allowed=production,check,create}){
  if(allowed!==production&&!/^http:\/\/127\.0\.0\.1:\d+$/.test(allowed))throw Error('未列入授权范围的站点')
  let current,origin,checking=false
  const host='127.0.0.1'
  const discard=session=>{
    if(session?.file){clearTimeout(session.file.expiry);session.file=null}
  }
  function end(){
    const prev=current
    current=null
    discard(prev)
    if(prev)for(const task of prev.pending.values())task.controller.abort()
  }
  const server=createServer(async(req,res)=>{
    const answer=(status,obj)=>{
      if(res.destroyed||res.writableEnded)return
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
      res.end(JSON.stringify(obj))
    }
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    try{
      if(req.headers.host!==origin.slice(7)||req.socket.remoteAddress!==host)return answer(403,{error:'LINK_EXPIRED'})
      if(req.method==='GET'&&req.url==='/pair'){
        const nonce=randomUUID()
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8',
          'Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"})
        return res.end(popup(allowed,nonce))
      }
      if(req.method==='GET'&&req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
      if(req.method!=='POST'||!['/allow','/leave','/alive','/job','/stop','/movie','/effort'].includes(req.url))return answer(404,{error:'NOT_FOUND'})
      if(req.headers.origin!==origin||req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin')reject('LINK_EXPIRED',403)
      const body=await read(req)
      if(req.url==='/allow'){
        if(body.approved!==true||Object.keys(body).length!==1)reject('AI_CONSENT',403)
        if(current||checking)reject('AI_BUSY',409)
        checking=true
        try{
          const {model,account,localFilm=false,filmReason}=await check()
          if(res.destroyed)return
          const key=randomUUID()
          current={key,run:create(),recent:new Set(),pending:new Map(),last:Date.now(),localFilm:localFilm===true}
          return answer(200,{model,account,session:key,drawSlots:drawLimit,localFilm:current.localFilm,filmReason})
        }finally{checking=false}
      }
      const session=current
      if(!session||session.key!==req.headers['x-shijin-session'])reject('LINK_EXPIRED',403)
      session.last=Date.now()
      if(req.url==='/leave'){end();return answer(200,{ok:true})}
      if(req.url==='/alive')return answer(200,{ok:true})
      if(!validID(body.id))reject('INVALID_INPUT',400)
      if(req.url==='/movie'){
        const file=session.file
        if(!file||file.id!==body.id||Object.keys(body).length!==1)return answer(404,{error:'FILM_EXPIRED'})
        discard(session)
        res.writeHead(200,{'Content-Type':'video/mp4','Content-Length':file.bytes.length,
          'Cache-Control':'private, no-store','Content-Disposition':'attachment; filename="shijin.mp4"'})
        return res.end(file.bytes)
      }
      if(req.url==='/effort'){
        const task=session.pending.get(body.id)
        if(task?.action==='movie')task.effort=ensureEffort(body.value)
        return answer(200,{ok:true})
      }
      if(req.url==='/stop'){
        session.recent.add(body.id)
        if(session.file?.id===body.id)discard(session)
        session.pending.get(body.id)?.controller.abort()
        return answer(200,{ok:true})
      }
      if(!actions.includes(body.action)||!body.data||typeof body.data!=='object'||Array.isArray(body.data)||Object.keys(body).length!==3)reject('INVALID_INPUT',400)
      const movie=body.action==='movie'
      if(movie&&!session.localFilm)reject('FILM_MISSING',422)
      const tag=jobTag(body.action,body.data)
      if(session.recent.has(body.id)||!allowsJob(session.pending,tag,drawLimit))reject('AI_BUSY',409)
      session.recent.add(body.id)
      const controller=new AbortController()
      const task={controller,...tag,effort:body.data.effort}
      session.pending.set(body.id,task)
      res.once('close',()=>{if(!res.writableEnded)controller.abort()})
      try{
        if(movie){
          discard(session)
          res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8'})
          const progress=update=>{
            if(session!==current||controller.signal.aborted||res.destroyed)return
            res.write(JSON.stringify({progress:update})+'\n')
          }
          const {bytes,meta}=await session.run('movie',body.data,controller.signal,progress,()=>task.effort)
          if(session!==current||controller.signal.aborted||res.destroyed)reject('AI_CANCELLED',409)
          if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>64*1024*1024)reject('FILM_INVALID',422)
          const expiry=setTimeout(()=>{if(session.file?.id===body.id)discard(session)},90000)
          expiry.unref()
          session.file={id:body.id,bytes,expiry}
          return res.end(JSON.stringify({result:{...meta,bytes:bytes.length}})+'\n')
        }
        const result=await session.run(body.action,body.data,controller.signal)
        if(session!==current||controller.signal.aborted)reject('AI_CANCELLED',409)
        answer(200,result)
      }finally{session.pending.delete(body.id);session.last=Date.now()}
    }catch(e){
      const known=/^(?:AI_[A-Z_]{1,35}|LINK_EXPIRED|INVALID_INPUT|RECORD_ID|(?:FILM|VOICE)_[A-Z_]{1,20})$/.test(e?.message)
      const error=known?e.message:e?.name==='AbortError'?'AI_CANCELLED':'INVALID_INPUT'
      if(res.headersSent){
        if(!res.destroyed&&!res.writableEnded)res.end(JSON.stringify({error})+'\n')
        return
      }
      answer([400,403,409,413,422,429,503,504].includes(e.status)?e.status:422,{error})
    }
  })
  server.requestTimeout=20000
  server.headersTimeout=10000
  server.listen({port,host,exclusive:true})
  await once(server,'listening')
  origin='http://'+host+':'+server.address().port
  const timer=setInterval(()=>{if(current&&Date.now()-current.last>155000)end()},12000)
  timer.unref()
  return {origin,close(){
    clearInterval(timer)
    end()
    server.close()
    server.closeAllConnections()
  }}
}
