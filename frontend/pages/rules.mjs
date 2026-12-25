import {verifyLesson} from '../intake.mjs'

// 只重排已勾选的讲师原话。保留出处和条件，不补写事实。
export function request(name,data,signal){
  signal?.throwIfAborted()
  if(name!=='script'||!data?.confirmed||!data.forVideo||!data.quotes?.length)
    throw Error('请先在选题页确认脱敏后的讲师原话。')
  const {title,quotes,triggerType}=data
  const sharing=triggerType==='proactive'
  const speakers=quotes.map(({id,text})=>({text:text.replace(/[\u0000-\u001f]+/gu,' ').trim(),quoteIds:[id]}))
  const parts=sharing?speakers:[{text:title,quoteIds:[quotes[0].id]},...speakers]
  const scenes=parts.map((part,i)=>({...part,id:'scene-'+(i+1),
    durationMs:Math.max(1600,Math.ceil([...part.text].length*250/100)*100)}))
  const result={script:{topicId:'web-'+crypto.randomUUID(),revision:1,scenes},publication:{
    title,revision:1,cover:title,caption:speakers.map(s=>s.text).join(' '),tags:[sharing?'讲师分享':'课堂答疑']},renderable:true}
  verifyLesson(data,result)
  return result
}

export function timeline(shots,duration,samples){
  if(!shots.length||!Number.isFinite(duration)||duration<1||duration>60)
    throw Error('请使用时长在 1 至 60 秒的配音或缩短稿件。')
  if(samples&&(!Array.isArray(samples)||samples.length!==shots.length||samples.some(n=>!Number.isSafeInteger(n)||n<=0)))
    throw Error('配音分段和当前口播不一致。')
  const weights=samples||shots.map(s=>Math.max(4,[...s.text].length))
  const total=weights.reduce((a,b)=>a+b,0)
  let used=0
  const cues=shots.map((shot,i)=>{
    const start=duration*used/total
    used+=weights[i]
    return {...shot,start,end:i===shots.length-1?duration:duration*used/total}
  })
  return {cues,duration,frames:Math.ceil(duration*24)}
}
