export const format = {width:1080,height:1920,fps:30}
const choose = text => {
  if (/发白|回收|太亮|刺眼|拉回|往回/.test(text)) return 'back'
  if (/怎么|[?？]|为什么|如何|吗$/.test(text)) return 'ask'
  if (/点按|点.*脸|点击|对焦|轻触|按下|轻点/.test(text)) return 'tap'
  if (/上拖|拉高|调亮|提高|上滑|抬高|提亮/.test(text)) return 'lift'
  if (/背对|太阳|逆光|背光|光线/.test(text)) return 'sun'
  if (/走|步|向前|节拍|慢练|速度/.test(text)) return 'walk'
  if (/看|思考|想|好奇|观察/.test(text)) return 'think'
  return 'show'
}
export function parseLines(lines) {
  if (!Array.isArray(lines) || !lines.every(t=>typeof t==='string') ||
      lines.join('').length>500) throw Error('文案限 500 字')
  const result=[]
  for (const line of lines) {
    const clauses=line.trim().match(/[^，。！？；,!?;\r\n]+[，。！？；,!?;]*/gu)||[]
    if(clauses.join('')!==line.trim())throw Error('请检查空行和标点位置')
    for(const text of clauses) {
      const chars=Array.from(text)
      const n=Math.ceil(chars.length/14)
      for(let i=0;i<n;i++){
        const part=chars.splice(0,Math.ceil(chars.length/(n-i))).join('')
        if(!part.trim())throw Error('请检查分句')
        result.push({text:part,action:choose(text)})
      }
    }
  }
  if (!result.length || result.length>40) throw Error('请输入 1 到 40 个短句')
  return result
}
export function timeline(lines,starts,duration) {
  const cues=parseLines(lines)
  if(!Number.isFinite(duration)||duration<=0||duration>180||starts.length!==cues.length||
    starts[0]!==0||starts.some((v,i)=>!Number.isFinite(v)||v>=duration||i>0&&v<=starts[i-1])) {
    throw Error('旁白时长或分句时间点无效')
  }
  const frames=Math.ceil(duration*format.fps)
  return {frames,duration:frames/format.fps,cues:cues.map((cue,i)=>({
    ...cue,start:starts[i],end:starts[i+1]??frames/format.fps
  }))}
}
export function at(plan,t) {
  const i=Math.max(0,plan.cues.findLastIndex(s=>t>=s.start))
  const cue=plan.cues[i]
  return {...cue,i,u:Math.max(0,Math.min(1,(t-cue.start)/(cue.end-cue.start)))}
}
export function estimate(lines) {
  const starts=[]
  let t=0
  for(const {text} of parseLines(lines)){
    starts.push(t)
    t+=Math.max(1.35,Array.from(text).length*.235+.32)
  }
  return timeline(lines,starts,t+.36)
}
