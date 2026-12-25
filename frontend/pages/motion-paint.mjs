import {drawMotion} from '../media/motion-draw.mjs'
import {clamp,definition} from '../media/director.mjs'

export function frameAt(movie,plan,time){
  if(!plan.cues.length||movie.scenes.length!==plan.cues.length||movie.scenes.some((scene,i)=>scene.n!==i+1))
    throw Error('画面与本稿没有一一对应，未使用旧画面。请重新补画。')
  const at=plan.cues.findIndex(c=>c.end>time)
  const i=at<0?plan.cues.length-1:at
  const cue=plan.cues[i]
  if(!(cue.end>cue.start))throw Error('请检查每镜配音时长。')
  return {i,p:clamp((time-cue.start)/(cue.end-cue.start)),text:cue.text}
}

export function filmFrame(g,canvas,film,scene,i,total,p,text){
  const wide=definition(film.id)?.wide
  const width=wide?960:540,height=wide?540:960
  const sub=limit=>{
    const chars=Array.from(text)
    const n=Math.max(1,Math.ceil(chars.length/limit))
    const size=Math.ceil(chars.length/n)
    const start=Math.min(n-1,Math.floor(p*n))*size
    return chars.slice(start,start+size).join('')
  }
  g.save()
  try{
    g.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
    g.clearRect(0,0,width,height)
    drawMotion(g,{film,sub,i,total,p},scene)
  }finally{g.restore()}
}
export function motionPainter(canvas,movie){
  const g=canvas.getContext('2d',{alpha:false})
  if(!g||definition(movie.film.id)?.wide)throw Error('请重新选择竖屏画风。')
  return (plan,time)=>{
    const {i,p,text}=frameAt(movie,plan,time)
    filmFrame(g,canvas,movie.film,movie.scenes[i],i,movie.scenes.length,p,text)
  }
}
