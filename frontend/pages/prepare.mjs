import {voiceFile} from './voice-file.mjs'
import {showPicture} from './illustrate.mjs'
import {shotsFor} from './encode.mjs'
import {reviewedRows} from '../intake.mjs'
import {waitForPicture} from './draw-progress.mjs'
import {drawBatches} from './draw-queue.mjs'

// 每个缓存仅属于当前核对页。切换输入或返回改稿即释放。
export function preparation(s,{link,el,strip}){
  const {draft,look}=s
  const shots=shotsFor(s)
  const pictures=new Map(),used=new Set(),thumbs=[]
  let automatic=null
  const pending=()=>shots.map((_,i)=>i+1).filter(n=>!pictures.has(n))
  const count=shots.length
  const payload={draft,hints:look.hints,confirmed:true}
  function clear(){
    pictures.clear()
    used.clear()
    automatic=null
    strip.replaceChildren()
    thumbs.length=0
  }
  function show(){
    if(thumbs.length)return
    for(let i=0;i<count;i++){
      const pic=el('img')
      pic.hidden=true
      const tag=el('span','',String(i+1))
      const cell=el('div','pc-thumb',pic,tag)
      strip.append(cell)
      thumbs.push(pic)
    }
  }
  function valid(result){
    if(!link?.connected||result.id!==draft.script.topicId||result.revision!==draft.script.revision)
      throw Error('画面或声音不属于本版口播。请重新核对。')
  }
  function ready(director){return director?.motion?director.ready():[...pictures.keys()]}
  function snapshot(director,voice,target){
    if(voice&&!automatic)throw Error('请等待本机配音完成。')
    const motion=director?.motion?director.snapshot():null
    const art=motion?null:shots.map((_,i)=>pictures.get(i+1)??null)
    if(target){
      const frames=motion?.scenes??art
      for(let i=0;i<frames.length;i++)if(i+1!==target)frames[i]=null
    }
    const missing=shots.flatMap((_,i)=>(motion?motion.scenes:art)[i]?[]:[i+1])
    return {motion,art,missing,voice:voice?automatic:null}
  }
  async function run({signal,drawing=signal,art,voice,report,director,progress,target,direction,parallel=1}){
    if(target!==undefined&&(!Number.isInteger(target)||target<1||target>count))throw Error('没有这一镜。')
    const override=target&&direction?Array.from({length:count},(_,i)=>i+1===target?direction:look.hints[i]||shots[i].text):undefined
    if((art||voice)&&!link?.connected)throw Error('请先连接电脑上的 GPT 助手。')
    if((art||voice)&&(!link?.bound||!s.model))payload.reconfirm=reviewedRows(s.evidence.teacherId,s.evidence)
    else delete payload.reconfirm
    if(voice&&!automatic){
      report('正在本机逐句配音，共 '+count+' 句…')
      const result=await link.request('say',payload,signal)
      signal.throwIfAborted()
      valid(result)
      automatic=voiceFile(result,count)
    }
    const request=(action,data)=>{
      drawing.throwIfAborted()
      progress?.begin(action,data,ready(director),target)
      return waitForPicture(link.request(action,data,drawing),drawing)
    }
    const finish=(numbers,error)=>{
      if(!drawing.aborted)progress?.finish?.(numbers,ready(director),error)
    }
    if(art&&director?.motion){
      const motion=await director.make({draft,hints:look.hints,reconfirm:payload.reconfirm,request,abort:drawing,parallel,finish,target,override})
      drawing.throwIfAborted()
      if(!link.connected||motion.scenes.length!==count)throw Error('本次动画未完成，请核对连接后补画。')
      return {voice:voice?automatic:null,art:null,motion}
    }
    if(art){
      show()
      await drawBatches(target?[target]:pending(),{parallel,signal:drawing,finish,width:()=>3,run:async numbers=>{
        report('已画 '+pictures.size+'/'+count+' 镜，正在新画第 '+numbers.join('、')+' 镜…')
        const result=await request('art',{...payload,numbers,...(override?{hints:override}:{})})
        drawing.throwIfAborted()
        valid(result)
        if(result.model!=='gpt-6.3-astra'||!Array.isArray(result.pictures))throw Error('本次绘图未收到模型结果。')
        const received=new Set()
        for(const {n,type,svg} of result.pictures){
          if(!numbers.includes(n)||type!=='svg'||received.has(n)||(!target&&pictures.has(n))||used.has(svg))continue
          try{
            const picture=showPicture(thumbs[n-1],svg,n-1)
            pictures.set(n,picture)
            used.add(svg)
            received.add(n)
          }catch{/* 只保留当前稿件的有效镜头。 */}
        }
        if(numbers.some(n=>!received.has(n)))throw Error('本稿已画 '+pictures.size+'/'+count+' 镜。部分图未通过检查，之前的有效画面已保留。')
      }})
    }
    return {voice:voice?automatic:null,art:art?shots.map((_,i)=>pictures.get(i+1)):null}
  }
  return {count,pending,run,clear,ready,snapshot,lines:shots.map(shot=>shot.text)}
}
