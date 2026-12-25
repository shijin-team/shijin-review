import {forAssistant} from './web-effort.mjs'

export function drawingNote(done){
  return done?'已有画面已保留。继续生成时只补缺镜。':'尚未生成画面，请查看下方提示。'
}

export function progressState(count,ready,numbers,batch,elapsed,budget,level){
  const done=new Set(ready),active=new Set(numbers)
  const left=count-done.size-active.size
  const total=batch+Math.ceil(Math.max(0,left)/Math.max(1,active.size))
  return {
    note:'已就绪 '+done.size+' / '+count+' 镜 · 第 '+batch+' / '+total+' 批 · '+level+
      ' · 已等 '+Math.floor(elapsed/1000)+' 秒 · 本批限时 '+Math.ceil(budget/1000)+' 秒 · 正在补绘第 '+numbers.join('、')+' 镜',
    tags:Array.from({length:count},(_,i)=>done.has(i+1)?'已就绪':active.has(i+1)?'补绘中':'等下一批')
  }
}

export function planPreview(items,count,partial,numbered=false){
  if(!Array.isArray(items)||items.length!==count||!count)throw Error('画面与本稿数量不符。')
  const missing=[]
  const frames=Array.from(items,(item,i)=>{
    if(item==null){
      if(!partial)throw Error('本次配图还未就绪。')
      missing.push(i+1)
      return null
    }
    if(!item||typeof item!=='object'||(numbered&&item.n!==i+1))throw Error('画面顺序与本稿不符。')
    return item
  })
  return {frames,missing}
}

// 即使底层请求未及时返回，点预演也立即交还控制。迟到的响应不能再进入绘制缓存。
export function waitForPicture(task,signal){
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(signal.reason??new DOMException('停止补绘','AbortError'))
    signal.addEventListener('abort',stop,{once:true})
    if(signal.aborted)stop()
    Promise.resolve(task).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop))
  })
}

export function drawProgress({el,button,signal,lines,onPreview}){
  const count=lines.length
  const upper=el('p','draw-summary'),lower=el('p','draw-summary')
  upper.id='webDrawHint';lower.id='webPreviewHint'
  upper.setAttribute('role','timer')
  const list=el('ol','draw-list')
  list.id='webDrawList'
  const marks=lines.map((text,i)=>{
    const state=el('b','')
    const row=el('li','',el('span','',String(i+1).padStart(2,'0')),state,el('span','draw-sample',text))
    row.title=text
    list.append(row)
    return state
  })
  const start=button('预演已画镜头',onPreview,'secondary')
  const preview=button('预演已画镜头',onPreview,'secondary')
  start.id='webKeepArt';preview.id='webUseReady'
  const desc=el('p','muted')
  const panel=el('section','draw-progress',upper,desc,start,list)
  const quick=el('div','draw-quick',lower,preview)
  const running=new Map()
  let batch=0,timer,ready=[],target,stopping=false
  function clear(){
    clearInterval(timer)
    timer=null
    running.clear()
    panel.hidden=quick.hidden=start.hidden=preview.hidden=true
    batch=0
    stopping=false
    ready=[]
    target=undefined
  }
  signal.addEventListener('abort',clear,{once:true})
  function tick(){
    if(signal.aborted)return
    const active=new Set(),done=new Set(ready)
    const now=performance.now()
    const notes=[]
    for(const group of running.values()){
      const {numbers,turn,started,label,modelBudget,budget}=group
      const elapsed=now-started
      numbers.forEach(n=>active.add(n))
      notes.push('第 '+turn+' 批 · 镜头 '+numbers.join('、')+' · '+label+' · 已等 '+
        Math.floor(elapsed/1000)+' 秒 · 本批限时 '+Math.ceil(modelBudget/1000)+' 秒'+
        (elapsed>=modelBudget?' · 核对返回中，最多再等 '+Math.max(0,Math.ceil((budget-elapsed)/1000))+' 秒':''))
    }
    for(const [i,state] of marks.entries()){
      const n=i+1
      const tag=active.has(n)?'补绘中':done.has(n)?'已就绪':target&&n!==target?'未选择':
        running.size&&!stopping?'等下一批':'待补图'
      state.textContent=tag
      state.parentElement.dataset.status=tag
    }
    const summary=(target?'单镜试画 · ':'')+'已就绪 '+done.size+' / '+count+' 镜'+
      (running.size>1?' · '+running.size+' 组并行':running.size?' · 绘制中':'')+
      (stopping?' · 一组未完成，正在收取其余结果':'')
    upper.textContent=lower.textContent=[summary,...notes].join('\n')
    panel.hidden=quick.hidden=false
    start.hidden=preview.hidden=!done.size||done.size===count||stopping||!!target
    start.textContent=preview.textContent=(running.size?'停止补绘，仅预演':'仅预演')+'已画的 '+done.size+' 镜和旁白'
    desc.textContent=target?'完成后只预演选中的镜头。':running.size?
      '画好一组就会显示，全部画齐后自动合成有声视频。':drawingNote(done.size)
  }
  function begin(action,data,readyNow,single){
    if(signal.aborted)return
    ready=readyNow
    target=single
    const {label,modelBudget,budget}=forAssistant(action,data,data.effort)
    running.set(data.numbers.join(','),{numbers:data.numbers,turn:++batch,started:performance.now(),label,modelBudget,budget})
    tick()
    timer??=setInterval(tick,1000)
  }
  function finish(numbers,readyNow,error){
    if(!running.delete(numbers.join(','))||signal.aborted)return
    ready=readyNow
    if(error)stopping=true
    tick()
  }
  function paused(readyNow){
    clear()
    if(readyNow.length===count||signal.aborted)return
    ready=readyNow
    tick()
  }
  clear()
  return {panel,quick,begin,finish,clear,paused}
}
