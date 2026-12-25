import {getEffort,efforts} from '../effort.mjs'
import {preset} from '../media/director.mjs'
import {referenceProfile} from '../media/motion.mjs'
import {readReference} from '../media/reference.mjs'
import {freshBatch,webBatchSize} from './fresh-batch.mjs'
import {batchWidth} from './draw-queue.mjs'
import {filmFrame} from './motion-paint.mjs'

// 只服务于这版稿件，核对与编辑之间共享。换稿销毁。
export function motionControls({el,button,signal,count,changed,settings,parallel=()=>1}){
  const cache=freshBatch()
  let sample=null,sampling=null,enabled=false,busy=false,frames=0,external=null
  const option=(id,items)=>{
    const select=el('select')
    select.id=id
    for(const [value,label] of items)select.append(new Option(label,value))
    return select
  }
  const mode=option('webMotionMode',[['motion','按稿绘制动画'],['still','按稿绘制插图']])
  const style=option('webMotionStyle',[['paper','纸上拆解'],['orbit','立方剧场'],['type','动字海报']])
  const brief=el('textarea')
  Object.assign(brief,{id:'webDirector',maxLength:120,rows:2,placeholder:'例如，橙色纸船随水波向右，船尾荡开涟漪。'})
  const ref=el('input')
  if(settings){
    mode.value=settings.mode
    style.value=settings.style
    brief.value=settings.brief
  }
  Object.assign(ref,{id:'webStyleFile',type:'file',accept:'video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov'})
  const colors=el('div','web-tone')
  const result=el('p','muted')
  result.setAttribute('role','status')
  const remove=button('移除参考片',()=>{ref.value='';clearReference();invalidate()},'text-button')
  const attach=el('details','web-reference',el('summary','','参考自己的视频风格（可选）'),
    el('p','muted','选取获准使用的短片。在本页分析色彩、明暗和节奏，只随本稿发送视觉统计，不发文件、画面或声音。'),
    el('label','','选择参考视频',ref),colors,result,remove)
  const budget=el('span','muted')
  const jump=button('调节思考强度',()=>{
    const field=document.getElementById('aiEffort')
    field?.scrollIntoView({block:'center'});field?.focus({preventScroll:true})
  },'text-button')
  const steps=el('progress')
  steps.id='webMotionProgress'
  steps.setAttribute('aria-label','本稿动画完成镜头')
  const tiles=el('div','web-motion-tiles')
  tiles.id='webMotionFrames'
  const again=button('清除本稿动画并重新设置',()=>invalidate(),'text-button')
  const body=el('div','web-motion-body',
    el('label','','竖屏画风',style),el('label','','主体和动作要求（选填）',brief),attach,
    el('p','muted','确认生成时，将这份口播、画面提示、风格和填写的要求交给 GPT。生成时间取决于镜数和思考强度。'),
    el('div','web-motion-line',budget,jump),steps,tiles,again)
  const root=el('section','web-motion',el('label','','每镜画面',mode),body)
  root.id='webMotion'
  function refresh(){
    root.hidden=!enabled
    body.hidden=mode.value!=='motion'
    const level=getEffort()
    const done=external??cache.size
    tiles.hidden=external!==null
    const n=Math.max(0,count-done)
    budget.textContent=(done?'已画 '+done+' / '+count+' 镜 · ':'')+(n?
      efforts[level].split(' · ')[0]+' · 每组最多 '+batchWidth(n,parallel(),webBatchSize(level))+' 镜 · '+(busy?'还差 '+n+' 镜':'按当前档还需 '+Math.ceil(n/batchWidth(n,parallel(),webBatchSize(level)))+' 次调用'):'画面齐全')
    for(const control of [mode,style,brief,ref,remove,again])control.disabled=busy
    steps.max=count||1;steps.value=done
    steps.hidden=!done&&!busy
    again.hidden=!done||busy
    remove.hidden=!sample&&!sampling
  }
  function clearReference(){
    sampling?.abort();sampling=sample=null
    colors.replaceChildren();result.textContent=''
  }
  function invalidate(){
    if(busy)return
    cache.clear();tiles.replaceChildren();frames=0
    refresh();changed()
  }
  mode.onchange=()=>{if(mode.value!=='motion'){ref.value='';clearReference()}invalidate()}
  style.onchange=invalidate
  brief.oninput=invalidate
  ref.onchange=async()=>{
    const file=ref.files[0]
    clearReference()
    const item=sampling=file?new AbortController():null
    invalidate()
    if(!item)return
    result.textContent='正在读取参考短片…'
    try{
      const data=await readReference(file,AbortSignal.any([item.signal,signal]),(i,n)=>{
        if(sampling===item)result.textContent='分析画面 '+i+' / '+n
      })
      if(item.signal.aborted||signal.aborted||sampling!==item)return
      sample=referenceProfile(data)
      for(const color of sample.palette){
        const chip=el('span','');chip.style.background=color
        colors.append(chip)
      }
      result.textContent='已采用本片色板、明暗和节奏。可在上方调整竖屏画风。'
    }catch(e){
      if(item.signal.aborted||signal.aborted||sampling!==item)return
      ref.value=''
      result.textContent='未采用参考片。'+e.message
    }finally{
      if(sampling===item){sampling=null;refresh();changed()}
    }
  }
  const onEffort=()=>refresh()
  document.addEventListener('shijin-effort-change',onEffort,{signal})
  signal.addEventListener('abort',()=>{cache.clear();clearReference();tiles.replaceChildren()},{once:true})
  const currentFilm=()=>({...preset(style.value),music:'none',...(sample?{accent:sample.accent}:{})})
  function showTiles(film,scenes){
    if(frames===cache.size)return
    tiles.replaceChildren()
    for(const [i,scene] of scenes.entries()){
      if(!scene)continue
      const tile=el('canvas')
      tile.width=162;tile.height=288
      tile.setAttribute('aria-label','第 '+(i+1)+' 镜 '+scene.action)
      tile.title='第 '+(i+1)+' 镜 · '+scene.action
      filmFrame(tile.getContext('2d'),tile,film,scene,i,scenes.length,.45,'')
      tiles.append(tile)
    }
    frames=cache.size
  }
  async function make({draft,hints,reconfirm,request,abort,target,override,parallel,finish}){
    if(sampling)throw Error('请等待参考片分析完成，或移除参考片。')
    const film=currentFilm()
    const data={draft,hints,count,film,brief:brief.value.trim(),reference:sample,reconfirm}
    try{
      const scenes=await cache.collect(data,{signal:abort,request,target,override,parallel,finish,update:(done,total,numbers)=>{
        refresh()
        if(!numbers.length){if(target)frames=-1;showTiles(film,cache.snapshot(count))}
      }})
      abort.throwIfAborted()
      showTiles(film,scenes)
      return {film,scenes}
    }finally{refresh()}
  }
  refresh()
  return {root,make,clear(){cache.clear();ref.value='';clearReference();tiles.replaceChildren();frames=0;refresh()},
    ready:cache.ready,snapshot:()=>({film:currentFilm(),scenes:cache.snapshot(count)}),
    preferences:()=>({mode:mode.value,style:style.value,brief:brief.value}),
    filmOptions:()=>mode.value==='motion'?{mode:'motion',film:currentFilm(),brief:brief.value.trim(),reference:sample}:{mode:'art'},
    get pending(){return !!sampling&&enabled&&mode.value==='motion'},
    get motion(){return enabled&&mode.value==='motion'},get done(){return cache.size},
    display(on,locked,localDone=null){enabled=on;busy=locked;external=localDone;refresh()}}
}
