import {visualPrivate} from '../media/illustration.mjs'
import {reviewedRows} from '../intake.mjs'

// 配图会参考整稿，先逐项检查，拒绝时只指出位置，不回显原文。
export function visualWarning({title='',lines=[],hints=[],brief='',direction='',usageWords=true}){
  const fields=[['标题',title],
    ...lines.map((s,i)=>['第 '+(i+1)+' 镜口播',s]),
    ...hints.map((s,i)=>['第 '+(i+1)+' 镜画面提示',s]),
    ['主体和动作要求',brief],['本镜画面要求',direction],['跨镜口播',lines.join('')]]
  let legacy
  for(const [where,value] of fields){
    if(!value)continue
    if(visualPrivate(value))return {message:where+'可能含凭据、联系方式或链接。请核对并脱敏后重试，本次未发起绘图。'}
    if(!usageWords&&!legacy&&/token/i.test(value))legacy=where
  }
  if(legacy)return {upgrade:true,message:legacy+'里提到了模型用量，旧版助手会误拦。先下载稿件与出处，断开连接并退出旧助手。把新版解压到新目录，双击 Start.cmd，再回本页连接。'}
  return null
}

export function receiveFilm(result,{draft,count,kind,target}){
  const {mp4,ready,selected}=result||{}
  const validList=list=>Array.isArray(list)&&list.length>0&&list.length<=count&&
    list.every((n,i)=>Number.isInteger(n)&&n>0&&n<=count&&(!i||list[i-1]<n))
  if(!result||result.id!==draft.script.topicId||result.revision!==draft.script.revision||
    result.kind!==kind||result.count!==count||!validList(ready)||!validList(selected)||
    !selected.every(n=>ready.includes(n))||kind==='all'&&selected.length!==count||
    kind==='one'&&(selected.length!==1||selected[0]!==target)||kind==='preview'&&selected.length!==ready.length)
    throw Error('成片与本次核对的稿件或镜号不一致。未展示回传内容。')
  if(!(mp4 instanceof ArrayBuffer)||mp4.byteLength!==result.bytes||mp4.byteLength<1024||
    mp4.byteLength>64*1024*1024||new TextDecoder().decode(new Uint8Array(mp4,4,4))!=='ftyp')
    throw Error('未收到完整 MP4，请在当前页面重新合成。')
  return new Blob([mp4],{type:'video/mp4'})
}

// 公网页面只持有进度、低分辨率预览和回传文件。每个工作台独享一份临时标记。
export function localFilm(s,{el,link,count,signal}){
  const thumbs=el('div','pc-thumbs local-thumbs')
  thumbs.id='webLocalFrames'
  const images=new Map()
  let sheet=crypto.randomUUID(),ready=[]
  function clear(){
    ready=[]
    sheet=crypto.randomUUID()
    images.clear()
    thumbs.replaceChildren()
  }
  function display(n,thumb){
    if(!Number.isInteger(n)||n<1||n>count||typeof thumb!=='string'||thumb.length>60000||
      !/^\/9j\/[A-Za-z0-9+/=]+$/.test(thumb))return
    const img=el('img')
    img.alt='本机新绘第 '+n+' 镜'
    img.src='data:image/jpeg;base64,'+thumb
    images.set(n,el('div','pc-thumb',img,el('span','',String(n))))
    thumbs.replaceChildren(...ready.map(i=>images.get(i)).filter(Boolean))
  }
  async function make({kind,target,direction,parallel,options,abort,onBegin,onFinish,report}){
    const data={draft:s.draft,hints:s.look.hints,moves:s.look.moves??[],confirmed:true,sheet,
      ...options,count,kind,parallel,...(target?{target,direction}:{})}
    if(!link.bound||!s.model)data.reconfirm=reviewedRows(s.evidence.teacherId,s.evidence)
    const result=await link.request('movie',data,abort,update=>{
      if(abort.aborted||signal.aborted||sheet!==data.sheet)return
      if(Array.isArray(update.ready))ready=update.ready
      switch(update.phase){
        case 'start':report('本机已接收本稿 · 共 '+count+' 镜');break
        case 'voice':report('本机正在逐句配音 · 共 '+count+' 句');break
        case 'group':onBegin(update.action,update,ready,target);break
        case 'frame':display(update.n,update.thumb);break
        case 'groupEnd':onFinish(update.numbers,ready,update.failed);break
        case 'encode':report('正在本机合成有声 MP4 · '+update.percent+'%',true);break
        case 'transfer':report('本机成片已完成，正在交回本页…',true);break
      }
    })
    abort.throwIfAborted()
    signal.throwIfAborted()
    if(data.sheet!==sheet||!link.connected)throw Error('工作台已经切换，本次成片没有覆盖新稿。')
    const movie=receiveFilm(result,data)
    ready=result.ready
    return {movie,partial:result.selected.length!==count,shown:result.selected.length,omitted:result.omitted}
  }
  signal.addEventListener('abort',clear,{once:true})
  return {thumbs,make,clear,ready:()=>ready.slice()}
}
