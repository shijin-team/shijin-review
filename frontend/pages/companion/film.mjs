// 一次只保留当前授权会话、当前稿和视觉设置。手动停止后按镜号接续，改稿切换时丢弃。
import {createHash} from 'node:crypto'
import {failure,clean} from '../../codex/tasks.mjs'
import {ensureEffort} from '../../effort.mjs'
import {definition,parseFilm} from '../../media/director.mjs'
import {batchFor,parseShape} from '../../media/motion.mjs'
import {drawBatches} from '../draw-queue.mjs'
import {drawLimit} from './protocol.mjs'

const check=(ok,code='INVALID_INPUT')=>{if(!ok)throw failure(code)}
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
const signature=(frame,motion)=>motion?hash(frame.groups.flatMap(g=>g.shapes.map(x=>parseShape(x).ops))):hash(frame.svg)
export function filmDesk({render,preview,say}){
  let active
  async function make({data,shots,draw,signal,progress,level}){
    check(typeof render==='function','FILM_MISSING')
    const {draft,mode,kind,count,parallel,target,hints,brief='',reference=null,direction=''}=data
    const motion=mode==='motion'
    const film=motion?parseFilm(data.film):null
    check((motion||mode==='art')&&['one','all','preview'].includes(kind)&&count===shots.length&&count>0&&count<=40)
    check(Number.isInteger(parallel)&&parallel>=1&&parallel<=drawLimit)
    check(!film||(!definition(film.id).wide&&film.music==='none'))
    check(typeof direction==='string'&&direction.length<=120&&typeof brief==='string'&&brief.length<=120)
    if(kind==='one')check(Number.isInteger(target)&&target>=1&&target<=count)
    else check(target===undefined&&!direction)
    if(direction)clean(direction,120)
    if(brief)clean(brief,120)
    const {topicId:id,revision}=draft.script
    const stamp=hash([data.sheet,draft,hints,mode,film,brief,reference,data.moves])
    if(!active||active.stamp!==stamp)active={stamp,images:new Map(),keys:new Map()}
    const project=active
    const {images,keys}=project
    const numbers=Array.from({length:count},(_,i)=>i+1)
    const ready=()=>numbers.filter(n=>images.has(n))
    const valid=()=>{signal.throwIfAborted();check(project===active,'AI_CANCELLED')}
    const effort=()=>ensureEffort(level?.()??data.effort)
    valid()
    if(kind==='preview')check(images.size,'FILM_EMPTY')
    progress({phase:'start',ready:ready(),count})
    if(!project.voice){
      progress({phase:'voice'})
      const sound=await say(shots.map(shot=>shot.text),signal)
      valid()
      check(sound?.parts?.length===count&&sound.rate===22050,'VOICE_ERROR')
      project.voice=sound
    }
    const gaps=kind==='one'?[target]:kind==='preview'?[]:numbers.filter(n=>!images.has(n))
    const width=()=>motion?(effort()==='max'?1:batchFor(effort())):3
    await drawBatches(gaps,{signal,parallel,width,finish:(group,error)=>{
      if(!signal.aborted)progress({phase:'groupEnd',numbers:group,ready:ready(),failed:!!error})
    },run:async group=>{
      valid()
      const current=effort()
      progress({phase:'group',numbers:group,ready:ready(),effort:current,action:mode})
      const suggestions=direction?shots.map((shot,i)=>i+1===target?direction:hints[i]||shot.text):hints
      const reply=await draw(mode,{draft,hints:suggestions,confirmed:true,effort:current,
        numbers:group,...(motion?{film,reference,brief}:{})},signal)
      valid()
      check(reply?.id===id&&reply.revision===revision,'AI_CONSENT')
      const rows=motion?reply.scenes:reply.pictures
      check(Array.isArray(rows),'AI_RESULT')
      let received=0
      for(const n of group){
        const matches=rows.filter(row=>row?.n===n)
        if(matches.length!==1)continue
        const frame=matches[0]
        if(motion?!frame.groups?.length:frame.type!=='svg'||!frame.svg)continue
        const key=signature(frame,motion)
        if([...keys].some(([other,k])=>n!==other&&k===key))continue
        let thumb
        try{thumb=preview?.(frame,film)}catch{continue}
        images.set(n,frame)
        keys.set(n,key)
        received++
        progress({phase:'frame',n,thumb:thumb&&thumb.length<60000?thumb:undefined,ready:ready()})
      }
      check(received===group.length,'AI_RESULT')
    }})
    valid()
    const selected=kind==='one'?[target]:kind==='preview'?ready():numbers
    check(selected.length&&selected.every(n=>images.has(n)),'FILM_EMPTY')
    const choose=list=>selected.map(n=>list[n-1])
    const frames=selected.map(n=>images.get(n))
    progress({phase:'encode',percent:0,ready:ready()})
    const bytes=await render({shots:choose(shots),frames,film,title:draft.publication.title,signal,progress,
      voice:{rate:project.voice.rate,parts:choose(project.voice.parts)}})
    valid()
    return {bytes,meta:{id,revision,count,ready:ready(),selected,kind,omitted:frames.some(x=>x.omitted)}}
  }
  make.clear=()=>{active=null}
  return make
}
