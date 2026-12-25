import {endpoint,legacyEndpoint,production,drawLimit,jobTag,allowsJob} from './companion/protocol.mjs'
import {pageAccess} from '../page-access.mjs'
import {request as rules} from './rules.mjs'
import {getEffort} from '../effort.mjs'
import {forAssistant} from './web-effort.mjs'

const notes={
  AI_BUSY:'助手正在处理另一项任务，请等上次操作结束再试。',
  AI_SIZE:'资料过长，请缩小范围后重试。选题最多 60 条提问、80 条原话，写稿最多选 7 条原话。',
  AI_CONSENT:'这份稿件与本次授权不一致。请重新核对选题，或选择浏览器编排。',
  AI_CLI:'找不到桌面 Codex，请先安装并登录。',
  AI_LOGIN:'请先在这台电脑的 Codex 中登录 ChatGPT。',
  AI_NO_MATCH:'没有找到可用的课堂原话，请检查讲师和记录范围。',
  AI_RESULT:'模型返回的引用或画面没有通过核对，原稿已保留。请核对文字和条件再试。',
  AI_PRIVATE:'检测到可能的隐私信息。请隐藏姓名、账号、链接或联系方式后再操作。',
  AI_CONNECTION:'这次调用没有完成，请检查账号是否支持 GPT‑6.3 Astra 以及网络连接。没有自动重发。',
  AI_TIMEOUT:'本批模型等待超时。可以把思考强度调到 Low 再试，或用本稿已有画面预演。',
  AI_CANCELLED:'本次等待已停止。已发出的请求可能消耗额度。',
  AI_EFFORT:'本机 Codex 不支持当前思考强度，请更新后重试。',
  RECORD_ID:'记录仍含账号标识，请使用匿名编号。',
  VOICE_MISSING:'这台电脑没有可用的普通话语音。请在 Windows 添加中文语音，或选自己的录音。',
  VOICE_LONG:'语音超过 60 秒。请缩短口播。',
  VOICE_ERROR:'未完成系统配音。请检查 Windows 普通话语音，或使用自己的配音。',
  VOICE_TEXT:'普通话配音需要 1 至 40 镜、总计不超过 160 字，请缩短口播后重试。',
  FILM_MISSING:'未找到本机制作组件，请启动新版助手并检查 FFmpeg，或切换到网页合成。',
  FILM_EMPTY:'缺少本稿配图，请继续补画后再生成完整视频。',
  FILM_INVALID:'本次文件、配音或画面没有通过完整性核对。请检查当前稿件后再试。',
  FILM_ENCODE:'本机合成未完成。请检查磁盘空间、FFmpeg 的 H.264 和 AAC 编码能力，重试合成会保留本稿已画镜头。',
  FILM_TIMEOUT:'本机编码已超过 4 分钟。请关闭占用资源的程序，重试时会保留本稿已画镜头。',
  FILM_EXPIRED:'本次成片接收已超时，连接保持时可直接重新合成。',
  LINK_EXPIRED:'连接已断开。请重新打开本机助手，在页面上方连接。',
  INVALID_INPUT:'内容未通过检查。请核对原话、镜头和当前草稿。'
}
function problem(code){
  const note=notes[code]||(/^AI_TOPIC/.test(code)?'选题没有通过出处核对。请缩小范围或自行勾选原话。':'未收到本次完整结果。原稿已保留，没有自动重发。')
  return Object.assign(Error(note),{code})
}

export function createSession(ui,receiveEffort=()=>{}){
  let popup,channel,live=false,poll,handshake,paired=false,waiting,peer=endpoint,drawSlots=1
  const pending=new Map()
  let localFilm=false,filmReason='',usageWords=false
  function notify(note){ui({note,live,opening:!!popup&&!live,busy:pending.size>0,drawSlots})}
  function settle(id,error,result){
    const task=pending.get(id)
    if(!task)return
    pending.delete(id)
    if(!pending.size){clearInterval(waiting);waiting=null}
    clearTimeout(task.timer)
    task.signal?.removeEventListener('abort',task.abort)
    if(error)task.reject(error)
    else task.resolve(result)
  }
  function disconnect(note='已断开。当前文件仍留在网页中。'){
    clearInterval(poll);clearTimeout(handshake)
    window.removeEventListener('message',receive)
    const win=popup
    popup=null
    live=paired=false
    channel?.postMessage({type:'end'})
    channel?.close()
    channel=null
    drawSlots=1
    localFilm=false;filmReason='';usageWords=false
    for(const id of pending.keys())settle(id,problem('LINK_EXPIRED'))
    if(win&&!win.closed)setTimeout(()=>{try{win.close()}catch{}},300)
    if(waiting)clearInterval(waiting)
    pageAccess.set('text',false)
    pageAccess.set('art',false)
    notify(note)
  }
  function receive(event){
    if(!popup||channel||event.origin!==peer||event.source!==popup||event.data?.type!=='shijin-ready-1')return
    const ports=new MessageChannel()
    const port=channel=ports.port1
    port.onmessage=e=>{
      if(port!==channel)return
      const msg=e.data
      if(msg.type==='paired'){
        paired=true;clearTimeout(handshake)
        port.postMessage({type:'effort',value:getEffort()})
        notify('请在本机小窗确认网址并点击允许。')
      }else if(msg.type==='effort'&&paired){
        receiveEffort(msg.value)
      }else if(msg.type==='connected'&&paired&&!live&&msg.model==='gpt-6.3-astra'&&msg.account==='ChatGPT'){
        live=true
        drawSlots=peer===endpoint&&Number.isInteger(msg.drawSlots)&&msg.drawSlots>0?Math.min(drawLimit,msg.drawSlots):1
        usageWords=msg.usageWords===true
        localFilm=peer===endpoint&&msg.localFilm===true
        filmReason=localFilm?'':msg.filmReason==='ffmpeg'?'ffmpeg':msg.filmReason==='canvas'?'canvas':'legacy'
        pageAccess.set('text',true)
        pageAccess.set('art',true)
        notify((localFilm?'本机制作已就绪，成片只回到本页。':drawSlots>1?'并行助手已连接，可用网页合成。':'旧版助手一次只能画一组。')+'请保留授权窗口。选题、写稿和新画使用本人额度。')
      }else if(msg.type==='notice'&&paired)notify(String(msg.text).slice(0,100))
      else if(msg.type==='left')disconnect(live?'本机授权已结束，当前内容已保留。':'本次未授权。仍可使用浏览器编排。')
      else if(live&&msg.type==='progress'&&pending.get(msg.id)?.action==='movie'){
        const task=pending.get(msg.id)
        clearTimeout(task.timer)
        task.timer=setTimeout(()=>cancel(msg.id,'AI_TIMEOUT'),task.budget)
        try{task.progress?.(msg.progress)}catch{cancel(msg.id,'FILM_INVALID')}
      }
      else if(live&&msg.type==='result'&&pending.has(msg.id)){
        settle(msg.id,msg.error?problem(msg.error):null,msg.result)
        if(pending.size)showPending()
        else notify(msg.error?'本轮没有完成。可检查下方提示后重试。':'本机已响应，可继续创作。')
      }
    }
    port.onmessageerror=()=>disconnect()
    popup.postMessage({type:'shijin-link-1'},peer,[ports.port2])
  }
  function connect(legacy=false){
    if(popup)return
    if(location.origin!==production&&location.hostname!=='127.0.0.1'){
      notify('请在正式网址连接本机。测试网址不接受授权。')
      return
    }
    peer=legacy===true?legacyEndpoint:endpoint
    window.addEventListener('message',receive)
    popup=window.open(peer+'/pair','_blank','popup,width=510,height=760')
    if(!popup)return disconnect('未打开授权窗口。请允许本站弹窗，再点一次连接。')
    notify('正在等候本机助手。若窗口提示无法访问，请先双击 Start.cmd。')
    poll=setInterval(()=>{if(!popup||popup.closed)disconnect(live?'已关闭本机授权。文件和草稿都在本页。':'未连接。请启动助手后再试。')},500)
    handshake=setTimeout(()=>{if(!paired)disconnect('没有找到助手。请解压下载包、启动 Start.cmd，保持窗口开启后重试。')},8500)
  }
  function showPending(){
    const first=pending.values().next().value
    if(first)notify(first.label+(pending.size>1?' · '+pending.size+' 组并行':'')+' · 已等 '+Math.floor((Date.now()-first.started)/1000)+' 秒')
  }
  function cancel(id,code='AI_CANCELLED'){
    if(!pending.has(id))return
    channel?.postMessage({type:'stop',id})
    settle(id,problem(code))
    if(pending.size)showPending()
    else notify(notes[code])
  }
  function stop(){for(const id of pending.keys())cancel(id)}
  function request(action,data,signal,progress){
    signal?.throwIfAborted()
    if(action==='script'&&!data?.aiGrant)return rules(action,data,signal)
    if(!live||!channel||!popup||popup.closed||!pageAccess.has('text')||['art','motion','movie'].includes(action)&&!pageAccess.has('art'))throw problem('LINK_EXPIRED')
    if(action==='movie'&&!localFilm)throw problem('FILM_MISSING')
    const tag=jobTag(action,data)
    if(!allowsJob(pending,tag,drawSlots))throw problem('AI_BUSY')
    return new Promise((resolve,reject)=>{
      const id=crypto.randomUUID()
      const started=Date.now()
      const current=forAssistant(action,data)
      const label={'ai/topics':'正在整理选题',script:'正在写稿',art:'正在为本稿配图',motion:'正在按本稿画动画',say:'正在本机合成配音',movie:'正在本机制作视频'}[action]+
        (current.label?' · '+current.label:'')
      const abort=()=>cancel(id)
      pending.set(id,{...tag,resolve,reject,progress,budget:current.budget,signal,abort,started,label,timer:setTimeout(()=>cancel(id,'AI_TIMEOUT'),current.budget)})
      signal?.addEventListener('abort',abort,{once:true})
      waiting??=setInterval(showPending,1000)
      showPending()
      try{channel.postMessage({type:'task',id,action,data:current.data})}
      catch{disconnect()}
    })
  }
  pageAccess.listen((scope,yes)=>{
    if(live&&!yes&&(scope==='text'||scope==='art'))disconnect('已撤销本页 GPT 连接。')
  })
  window.addEventListener('pagehide',()=>disconnect())
  return {connect,disconnect,stop,request,effort:value=>channel?.postMessage({type:'effort',value}),
    get usageWords(){return usageWords},get localFilm(){return localFilm},get filmReason(){return filmReason},get drawSlots(){return drawSlots},get connected(){return live}}
}
