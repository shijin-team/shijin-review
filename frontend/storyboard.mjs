import {planShots} from '../video-engine/studio/board.mjs'
import {movements} from '../video-engine/studio/direct.mjs'
import {makeArt} from './art-overlay.mjs'
import {placements} from './layout.mjs'
import {compose} from './composition.mjs'
const mediaDesk=typeof document!=='undefined' && document.body?.dataset?.media ? await import('/desk/desk.mjs'):null

export const themes={classic:'课堂字幕',rich:'精绘分镜',simple:'轻量分镜'}
export const materials=(s,ui)=>mediaDesk?.materials(s,ui)
export const directorHome=ui=>mediaDesk?.directorHome(ui)
function canvas(width,height){
  const view=document.createElement('canvas')
  view.width=width
  view.height=height
  return view
}

// 预览使用与视频编码相同的画面函数。此处尚未配音，只在各镜估计的中点绘制一帧。
export function storyboard(s,lines,studio,{el,button}) {
  const web=document.body.dataset.mode==='pages'
  const mode=el('select')
  mode.id='theme'
  const fresh=mediaDesk&&!s.lookChosen&&!s.look.film&&!s.look.preview&&s.draft.script.revision===1
  const incoming=fresh?mediaDesk.takeStyle():null
  const first=fresh&&(!!incoming||!!s.model||(s.evidence?.triggerType!=='proactive'&&document.body.dataset.neural==='enabled'))
  let film=mediaDesk?(s.look.film??incoming?.film??(first?(s.model?{...mediaDesk.preset('paper'),music:'none'}:mediaDesk.preset('orbit')):null)):null,plates=[]
  let desk
  for(const template of mediaDesk?.templates||[])mode.add(new Option(template.name,template.id))
  for (const [key,title] of Object.entries(themes)){
    if(key==='classic'&&(web||s.evidence?.triggerType==='proactive'))continue
    mode.add(new Option(title,key))
  }
  mode.value=film?.id??s.look.mode
  const info=el('p','muted')
  const view=canvas(540,960)
  view.setAttribute('aria-label','当前短句画面预览')
  const move=el('select')
  move.id='move'
  move.add(new Option('自动选择',''))
  for(const [key,label] of Object.entries(movements))move.add(new Option(label,key))
  const hint=el('input')
  hint.id='visualHint'
  hint.maxLength=120
  hint.placeholder='如“靠窗翻书”，只改画面'
  const position=el('strong')
  const caption=el('p','cue-text')
  const feedback=el('p','muted')
  const prev=button('上一句',()=>jump(-1),'secondary')
  const next=button('下一句',()=>jump(1),'secondary')
  const controls=el('div','stack shot-controls',
    el('div','section-title',prev,position,next),caption,feedback,
    el('label','','画面提示（选填）',hint),el('label','','运镜',move))
  const pane=el('div','shot-preview',view,controls)
  const panel=el('section','panel pad stack storyboard',
    el('div','section-title',el('h2','','视频画面'),el('label','','模板',mode)),info,pane)
  const script=()=>lines.map(({input})=>input.value.trim()).join('\n')
  let hints=[...s.look.hints], moves=[...s.look.moves], i=0, shots=[], draw, error='',lastText=script()
  const speaker=el('select')
  speaker.id='voiceKind'
  for(const [id,name] of [['calm','Kokoro · 温和讲解'],['clear','Kokoro · 清亮短讲'],['low','Kokoro · 沉静旁白'],['huihui','Windows · 系统慧慧']])speaker.add(new Option(name,id))
  speaker.value=s.look.speaker||'calm'
  speaker.onchange=()=>studio.dirty()
  const voiceRow=el('label','','配音模型（本机）',speaker)
  if(!mediaDesk&&document.body.dataset.neural==='enabled')panel.insertBefore(voiceRow,info)
  function refresh(){
    voiceRow.hidden=mode.value==='classic'
    const classic=mode.value==='classic'
    pane.hidden=classic
    error=''
    if(classic){
      info.textContent='720 × 1280 · 风景底图和逐句点亮的字幕，适合讲解步骤。'
      return
    }
    info.textContent=mediaDesk?'1080 × 1920 · 这里预览基础画面。下方「画面与声音」可替换配图、配音与字幕，再预演最终效果。':'1080 × 1920 · 本机规则配图，未加载语义模型。预览为估计时刻，成片按实际配音对齐。画面提示不会念出来。'
    if(web)info.textContent='720 × 1280 · 规则模板示意。用「画面与声音」查看本次实际生成的画面与配音。'
    if(film)info.textContent=mediaDesk.summary(film)+'。这里显示基础构图，最终以有声预演为准。'
    try {
      shots=compose(planShots(script(),hints,[],{mode:film?'rich':mode.value,moves}))
      i=Math.min(shots.length-1,Math.max(0,i))
      const shot=shots[i]
      const cues=shots.map((item,k)=>({...item,start:k*2,end:k*2+2}))
      const plan={cues,duration:shots.length*2,frames:shots.length*60}
      if(film){
        draw=null
        mediaDesk.resizeFilm(view,film)
        const art=desk?.motion.layers()||[]
        const scene=art.find(a=>a.index===i)?.scene
        view.hidden=!!desk?.motion.original()&&!scene
        if(!view.hidden)mediaDesk.paintFilm(view,plates,plan,i*2+1,art,film)
        if(desk?.motion.original())info.textContent=scene?'本稿原创动画 · '+scene.action:'核对口播和画面提示后在上方生成动画。未生成前不会展示旧场景。'
      }else{
        view.hidden=false
        mediaDesk?.resizeFilm(view,null)
        draw??=makeArt(view,canvas)
        draw(plan,i*2+1)
      }
      position.textContent=(i+1)+' / '+shots.length
      caption.textContent=shot.text
      feedback.textContent=shot.label+' · '+movements[shot.move]+(shot.review?' · 请核对此画面，必要时补充提示。':'')
      const layout=placements?.(shots)[i]
      if(layout)feedback.textContent=(layout.type==='text'?'排版示意':'位置示意')+' · '+layout.subject+' · '+layout.where+'。清空本句提示可恢复原画。'
      if(film)feedback.textContent=hints[i]?'整稿配图时优先参考本句提示。':'可补充关键词，供整稿配图使用。'
      if(hint.value!==(hints[i]||''))hint.value=hints[i]||''
      move.value=moves[i]||''
      prev.disabled=i===0
      next.disabled=i===shots.length-1
      pane.hidden=false
    }catch(e){
      error='无法生成分镜预览，请调整标点和长度，或选择其他分镜模板。'
      info.textContent=error
      pane.hidden=true
    }
  }
  function jump(n){i+=n; refresh()}
  mode.onchange=()=>{
    if(mode.value!==film?.id){
      const chosen=mediaDesk?.definition(mode.value)?mediaDesk.preset(mode.value):null
      film=chosen&&desk?.motion.original()?{...chosen,music:film?.music??'none'}:chosen
    }
    director?.sync(film)
    studio.dirty();refresh()
  }
  hint.oninput=()=>{
    studio.dirty()
    while(hints.length<=i)hints.push('')
    hints[i]=hint.value
    refresh()
  }
  move.onchange=()=>{
    studio.dirty()
    while(moves.length<=i)moves.push('')
    moves[i]=move.value
    refresh()
  }
  for(const line of lines)line.input.addEventListener('input',()=>{
    const text=script()
    if(lastText===text)return
    lastText=text
    hints=[]
    moves=[]
    i=0
    refresh()
    if(mode.value!=='classic'&&!error)info.textContent='口播有变化，已重新分镜并清空原画面提示和运镜。请重新核对。'
  })
  const readLook=()=>({mode:film?'rich':mode.value,hints:mode.value==='classic'?[]:[...hints],moves:mode.value==='classic'?[]:[...moves],...(film?{film}:{})})
  desk=mediaDesk?.mount({s,script,readLook,mode,studio,el,button,lines,move,hint,redrawShot:refresh})
  const director=mediaDesk?.directorPanel({el,button,topic:s.topic,script,animation:desk?.motion,listen:desk?.listen,auto:desk?.auto,initial:incoming,change(value){
    film=value
    mode.value=value.id
    mode.dispatchEvent(new Event('change'))
  }})
  director?.sync(film)
  if(desk){
    if(!desk.motion.original())mediaDesk.loadPlates().then(images=>{plates=images;if(panel.isConnected&&film?.id==='cinema')refresh()}).catch(e=>{if(film?.id==='cinema')info.textContent=e.message})
    if(first)queueMicrotask(()=>{if(panel.isConnected&&film)studio.dirty()})
    const create=button('为这句生成配图',()=>desk.open(i,true),'secondary')
    create.id='drawForShot'
    controls.append(create)
    const batch=button('整稿自动配图',desk.auto,'secondary')
    batch.id='autoForScript'
    panel.append(el('div','seq-jump',batch,button('选择素材和配音，预演成片 →',()=>desk.open(i,false),'text-button')))
  }
  refresh()
  return {panel,director:director?.panel,desk:desk?.panel,current(){
    if(error)throw Error(error)
    if(!desk&&voiceRow.parentNode&&!voiceRow.hidden)return {...readLook(),speaker:speaker.value}
    return desk?desk.current():readLook()
  }}
}
