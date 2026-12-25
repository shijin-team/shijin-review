import {canPair} from './protocol.mjs'
import {efforts} from '../../effort.mjs'

// 函数在独立的回环窗口内运行。凭据不出本机窗口，不写入地址、浏览器存储或消息端口。
function approvalWindow(expected,accept){
  const parentWindow=window.opener
  const find=k=>document.getElementById(k)
  const ok=find('allow'),cancel=find('deny'),status=find('state')
  const strength=find('aiEffort')
  let pipe,key='',left=false,limit=1,timer,waiting=false,nextAlive=0
  const inflight=new Map()
  const send=(value,transfer=[])=>pipe?.postMessage(value,transfer)
  let filmDone,stopping=false
  const tune=()=>{
    for(const [id,action] of inflight)if(action==='movie')request('effort',{id,value:strength.value}).catch(()=>{})
  }
  strength.onchange=()=>{send({type:'effort',value:strength.value});tune()}
  async function request(path,body,stream=false){
    const r=await fetch('/'+path,{method:'POST',mode:'same-origin',cache:'no-store',redirect:'error',
      headers:{'content-type':'application/json','x-shijin-page':'1','x-shijin-session':key},
      body:JSON.stringify(body),keepalive:path==='leave'})
    if(stream&&r.ok)return r
    const reply=await r.json()
    if(!r.ok)throw Object.assign(Error(),{code:reply.error})
    return reply
  }
  async function movie(id,data){
    const fail=code=>{throw Object.assign(Error(),{code:code||'FILM_INVALID'})}
    const job=await request('job',{id,action:'movie',data},true)
    if(!job.body||!job.headers.get('content-type')?.startsWith('application/x-ndjson'))fail()
    const reader=job.body.getReader(),decoder=new TextDecoder()
    let text='',result
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      if(left){await reader.cancel();fail('AI_CANCELLED')}
      text+=decoder.decode(value,{stream:true})
      let i
      while((i=text.indexOf('\n'))!==-1){
        const row=JSON.parse(text.slice(0,i))
        text=text.slice(i+1)
        if(row.error)fail(row.error)
        if(row.progress){
          const info=row.progress
          status.textContent=info.phase==='encode'?'本机正在合成视频 · '+info.percent+'%':
            info.phase==='voice'?'本机正在逐句配音…':'本机正在绘图 · 已完成 '+(info.ready?.length||0)+' / '+data.count+' 镜'
          send({type:'progress',id,progress:info})
        }
        if(row.result)result=row.result
      }
      if(text.length>131072)fail()
    }
    if(left||!result||result.bytes<1024||result.bytes>64*1024*1024)fail()
    status.textContent='正在将 MP4 交回已授权的拾金页面…'
    send({type:'progress',id,progress:{phase:'transfer'}})
    const file=await request('movie',{id},true)
    if(file.headers.get('content-type')!=='video/mp4'||Number(file.headers.get('content-length'))!==result.bytes)fail()
    const bytes=await file.arrayBuffer()
    if(bytes.byteLength!==result.bytes)fail()
    return {...result,mp4:bytes}
  }
  function leave(reason='已断开本页授权。'){
    if(left)return
    left=true
    clearInterval(timer)
    if(key)request('leave',{}).catch(()=>{})
    key=''
    status.textContent=reason
    ok.disabled=cancel.disabled=true
    send({type:'left'})
    pipe?.close()
    setTimeout(()=>window.close(),80)
  }
  addEventListener('pagehide',()=>leave(),{once:true})
  cancel.onclick=()=>leave()
  async function handle({data:m}){
    if(!m||left)return
    if(m.type==='end')return leave()
    if(m.type==='effort'){
      if([...strength.options].some(o=>o.value===m.value)){strength.value=m.value;tune()}
      return
    }
    if(!key)return
    if(m.type==='stop'&&inflight.has(m.id)){
      if(inflight.get(m.id)==='movie')stopping=true
      await request('stop',{id:m.id}).catch(()=>{})
      return
    }
    if(m.type!=='task'||!m.id)return
    if(stopping&&filmDone&&m.action==='movie')await filmDone
    if(left||!key)return
    if(inflight.has(m.id)||inflight.size>=limit||inflight.size&&
      (!['art','motion'].includes(m.action)||[...inflight.values()].some(action=>action!==m.action)))
      return send({type:'result',id:m.id,error:'AI_BUSY'})
    inflight.set(m.id,m.action)
    const names={'ai/topics':'整理选题',script:'起草口播',art:'绘制新图',motion:'绘制本稿动画',say:'合成本机配音',movie:'正在本机按稿制作视频'}
    let data=m.data,level=''
    if(['ai/topics','script','art','motion'].includes(m.action)&&data&&typeof data==='object'&&!Array.isArray(data)){
      if(!Object.hasOwn(data,'effort'))data={...data,effort:strength.value}
      level=[...strength.options].find(option=>option.value===data.effort)?.text.split(' · ')[0]||''
    }
    status.textContent=(names[m.action]||'正在核对任务…')+(level?' · '+level:'')+
      (['art','motion'].includes(m.action)?' · 正在处理 '+inflight.size+' 组':'')
    let finish
    if(m.action==='movie')filmDone=new Promise(resolve=>{finish=resolve})
    try{
      const result=m.action==='movie'?await movie(m.id,data):await request('job',{action:m.action,id:m.id,data})
      if(!left)send({type:'result',id:m.id,result},m.action==='movie'?[result.mp4]:[])
    }catch(e){
      if(e.code==='LINK_EXPIRED'||!e.code)return leave('本机助手已断开，请回到网页重新连接。')
      if(!left)send({type:'result',id:m.id,error:e.code})
    }finally{
      inflight.delete(m.id)
      if(finish){stopping=false;filmDone=null;finish()}
      if(!left)status.textContent=inflight.size?'仍在绘制 '+inflight.size+' 组。请保留此窗口。':'已连接。请保留此窗口，回到拾金继续创作。'
    }
  }
  addEventListener('message',event=>{
    if(!pipe&&!left&&accept(event,parentWindow,expected)){
      pipe=event.ports[0]
      pipe.onmessage=handle
      status.textContent='请核对网址，确认由你本人打开。'
      ok.disabled=false
      send({type:'paired'})
    }
  })
  ok.onclick=async()=>{
    if(!pipe||key||waiting||left||parentWindow.closed)return
    waiting=true
    ok.disabled=true
    status.textContent='正在检查本机 Codex 登录，不调用模型…'
    try{
      const answer=await request('allow',{approved:true})
      key=answer.session
      if(left||parentWindow.closed){
        await request('leave',{}).catch(()=>{})
        return
      }
      nextAlive=Date.now()+20000
      limit=[1,2,3].includes(answer.drawSlots)?answer.drawSlots:1
      send({type:'connected',usageWords:true,model:answer.model,account:answer.account,drawSlots:limit,
        localFilm:answer.localFilm===true,filmReason:answer.filmReason})
      cancel.textContent='断开并关窗'
      status.textContent='已连接。请保留此窗口，回到拾金继续创作。'
      ok.textContent='返回拾金创作台'
      ok.disabled=false
      ok.onclick=()=>{try{parentWindow.focus()}catch{}}
      try{parentWindow.focus()}catch{}
    }catch(e){
      const text=e.code==='AI_LOGIN'?'请先在本机 Codex 中登录 ChatGPT，再点允许。':
        e.code==='AI_CLI'?'找不到 Windows 版 Codex，请安装并登录后重试。':
        e.code==='AI_BUSY'?'已有网页连接。请先在原窗口断开。':'连接失败。请检查助手窗口后重试。'
      status.textContent=text
      send({type:'notice',text})
      ok.disabled=false
    }finally{waiting=false}
  }
  if(!parentWindow){
    status.textContent='请从拾金首页点击「连接本机」，不要单独打开本窗口。'
    return
  }
  parentWindow.postMessage({type:'shijin-ready-1'},expected)
  let elapsed=0
  timer=setInterval(()=>{
    if(parentWindow.closed)return leave()
    if(!pipe&&++elapsed>=15)return leave('未找到匹配的拾金页面。')
    // 后台计时器可能一分钟才触发一次，按真实时间保活，关闭后不再请求。
    if(!left&&key&&nextAlive&&Date.now()>=nextAlive){
      nextAlive=Date.now()+20000
      request('alive',{}).catch(()=>leave('本机连接已失效。'))
    }
  },1000)
}
export function popup(origin,nonce){
  const options=Object.entries(efforts).map(([value,label])=>'<option value="'+value+'">'+label+'</option>').join('')
  const script='('+approvalWindow.toString()+')('+JSON.stringify(origin)+','+canPair.toString()+')'
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>拾金 · 确认本机连接</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>body{margin:0;background:#f6f4eb;color:#16362d;font:15px/1.65 system-ui,"Microsoft YaHei",sans-serif}main{box-sizing:border-box;max-width:560px;margin:auto;padding:28px}small{letter-spacing:.12em;font-weight:700}h1{font-size:23px;line-height:1.4;margin:14px 0}code{display:block;color:#085642;background:#e1ecdb;border-radius:10px;padding:10px;font-size:14px;overflow-wrap:anywhere}ul{padding-left:20px}li{margin:8px 0}button{display:block;width:100%;background:#145643;color:white;border:0;font:inherit;font-weight:700;padding:11px;margin:10px auto;border-radius:10px;cursor:pointer}#deny{color:#145643;border:1px solid #abc3bd;background:transparent}button:disabled{opacity:.5;cursor:default}#state{font-weight:600;color:#964114}</style></head>
<body><main><small>拾金　/　本机授权</small><h1>允许这个网页使用我的 GPT 吗？</h1><code>${origin}</code>
<label for="aiEffort" style="display:block;font-weight:700;margin:14px 0 4px">默认思考强度</label>
<select id="aiEffort" autocomplete="off" aria-describedby="effortHelp" style="box-sizing:border-box;width:100%;font:inherit;color:inherit;background:white;padding:9px 10px;border:1px solid #abc3bd;border-radius:9px">${options}</select>
<div id="effortHelp" style="font-size:13px;margin-top:4px">持续思考可能用时更长。和创作台同步，下次调用生效。</div>
<ul><li>用这台电脑上已登录的 Codex 调用 GPT‑6.3。只在你点击选题、写稿或生成配图时，把核对过的文字、偏好和临时编号发给模型，使用你的账号额度。</li>
<li>生成整片时最多同时发出 3 组绘图请求，每组都使用你的额度。可在创作台改为 1 路或 2 路。</li>
<li>原文件只在网页解析。电脑以普通话逐句配音，用 FFmpeg 在本机合成。成片只交给发起制作的网页播放、下载，不上传云端。可另选网页合成。</li>
<li>换文件后授权继续有效。请保留这个小窗。关闭小窗、关闭网页或点击断开，都会结束连接。</li></ul>
<p id="state" role="status">等待拾金创作台确认…</p>
<button id="allow" disabled>允许本页使用 GPT 和本机配音</button><button id="deny">取消连接</button></main>
<script nonce="${nonce}">${script}</script></body></html>`
}
