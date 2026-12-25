// 局部预演只截取已返回镜头的原始区间，绝不把余下旁白摊到其它镜头。
export function cutReady(plan,voice,frames,sampleRate){
  if(!voice?.length||frames.length!==plan.cues.length)throw Error('预演需要本稿的画面与配音。')
  const cues=[],pieces=[]
  let samples=0
  for(const [i,cue] of plan.cues.entries()){
    if(!frames[i])continue
    const piece=voice.subarray(Math.round(cue.start*sampleRate),Math.round(cue.end*sampleRate))
    if(!piece.length)throw Error('本镜的配音时段为空，请检查配音。')
    const start=samples/sampleRate
    samples+=piece.length
    pieces.push(piece)
    cues.push({...cue,start,end:samples/sampleRate})
  }
  if(!samples)throw Error('请等第一镜画好后再预演。')
  const audio=new Float32Array(samples)
  let offset=0
  for(const piece of pieces){audio.set(piece,offset);offset+=piece.length}
  const duration=samples/sampleRate
  return {voice:audio,plan:{...plan,cues,duration,frames:Math.ceil(duration*24)}}
}
