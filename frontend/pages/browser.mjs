import {localFilm,visualWarning} from './local-film.mjs'
import {encode,readyToEncode} from './encode.mjs'
import {preparation} from './prepare.mjs'
import {motionControls} from './motion-controls.mjs'
import {batchWidth} from './draw-queue.mjs'
import {drawProgress} from './draw-progress.mjs'
import {unsavedNotice} from './editor-desk.mjs'
export {deskSession,editRail} from './editor-desk.mjs'
export {request} from './rules.mjs'
export {setup} from './link-ui.mjs'
export {rangeControls} from './range.mjs'

export function guide(el){
  const find=id=>document.getElementById(id)
  find('mode').textContent='浏览器版 · 规则编排'
  const privacy=el('p','web-hint','文件在浏览器解析。未连接 GPT 时，仍能用原话编排，添加录音后导出。')
  find('wxDirect').append(privacy)
  find('scope').textContent='本页不上传聊天文件。授权连接后，点击选题、写稿和生成新图才将相关文字交给自己的 GPT。配音与视频在本机生成。'
  find('guide').querySelector('ol').replaceChildren(...[
    '需要 GPT 时，在 Windows 电脑用 Codex 登录 ChatGPT。点击「连接本机 GPT」，解压连接助手并双击 Start.cmd。保持窗口开启，点「连接并行助手」，在弹窗核对网址并允许。已有拾金稿件可直接选「继续已有稿件」。',
    '点击或拖入一份获准使用的 JSON、HTML、Markdown、CSV、TXT 或微信分享 ZIP。可先试用合成对话。',
    '如果使用群聊导出助手，导出完成后回到本页，把脱敏 JSON 拖入文件框。无需上传到服务器。',
    '选择讲师，核对原话并移除隐私信息，点击「导入并继续」。核对讲师编号，可填选题偏好，点「用 GPT 提取选题」。未连接时可用浏览器规则。',
    '勾选提问和原话，确定标题。编辑后先保存改稿。在「画面与声音」选择插图或动画，核对口播和来源后勾选确认。',
    '新版助手可同时画 3 组。在「成片方式」选择本机制作，保留配图和逐句配音，点「本机生成完整视频」。合成后本页即可播放、下载，不上传视频。赶时间可把思考强度设为 Low。中途停止会保留已画镜头，继续时只补缺镜。'
  ].map(text=>el('li','',text)))
}

export function exportPanel(s,{el,button,saveJSON,localFlow,signal,back,link,settings}){
  const panel=el('section','panel pad stack web-export')
  panel.id='webMediaDesk'
  const heading=el('h2','','画面与声音')
  const headingLine=el('div','section-title',heading,el('span','version','v'+s.draft.script.revision))
  const intro=el('p','muted')
  const previous=button('返回改稿',back,'text-button')
  previous.id='webBackToEdit'
  let editing=false
  const consent=el('input')
  consent.type='checkbox'
  consent.id='webConsent'
  const voice=el('input')
  voice.type='file'
  voice.id='webVoice'
  voice.accept='audio/wav,audio/mpeg,audio/mp4,.wav,.mp3,.m4a'
  const fileLabel=el('label','','添加自己的配音（选填，1–60 秒）',voice)
  const art=el('input'),speech=el('input')
  Object.assign(art,{type:'checkbox',id:'webAutoArt',autocomplete:'off'})
  Object.assign(speech,{type:'checkbox',id:'webAutoVoice',autocomplete:'off'})
  const strip=el('div','pc-thumbs')
  strip.id='webFreshPics'
  const prepared=preparation(s,{link,el,strip})
  const lanes=el('select')
  lanes.id='webParallel'
  lanes.autocomplete='off'
  const lanesLabel=el('label','','同时绘制',lanes)
  const parallel=()=>Math.min(link?.drawSlots||1,Number(lanes.value)||1)
  function configureLanes(preferred){
    const max=link?.drawSlots||1
    lanes.replaceChildren()
    for(let i=max;i>=1;i--)lanes.add(new Option(i===1?'1 组 · 顺序绘制':i+' 组并行'+(i===3?' · 推荐':''),String(i)))
    lanes.value=String(Math.min(max,preferred||max))
  }
  configureLanes(settings?.parallel)
  const local=localFilm(s,{el,link,count:prepared.count,signal})
  const route=el('select')
  route.id='webFilmMode'
  route.autocomplete='off'
  const nativeOption=new Option('本机制作 · 完成后回到本页','local')
  route.add(nativeOption)
  route.add(new Option('网页合成 · 使用浏览器编码','web'))
  const routeNote=el('small')
  const routeLabel=el('label','pc-local-mode','成片方式',route,routeNote)
  function chooseRoute(preferred){
    nativeOption.disabled=!link?.localFilm
    route.value=link?.localFilm&&preferred!=='web'?'local':'web'
  }
  chooseRoute(settings?.route)
  const usingLocal=()=>!!link?.localFilm&&route.value==='local'&&speech.checked&&art.checked
  const director=motionControls({el,button,signal,count:prepared.count,changed:()=>{local.clear();changed()},settings,parallel})
  const currentFrames=()=>usingLocal()?local.ready():prepared.ready(director)
  const one=el('select')
  one.id='webShotIndex'
  for(const [i,t] of prepared.lines.entries())one.add(new Option('第 '+(i+1)+' 镜 · '+t,String(i+1)))
  const direction=el('input')
  Object.assign(direction,{id:'webOneHint',type:'text',maxLength:120,autocomplete:'off'})
  const custom=new Map()
  const syncFrame=()=>{
    const n=Number(one.value)
    direction.value=custom.get(n)||''
    direction.placeholder=s.look.hints[n-1]||'选填，如镜头推近纸上的步骤'
  }
  one.onchange=syncFrame
  direction.oninput=()=>{custom.set(Number(one.value),direction.value);changed()}
  syncFrame()
  const single=button('只画这镜并预演',()=>produce('one'),'secondary')
  single.id='webDrawOne'
  const focus=el('details','web-shot-focus',el('summary','','单镜试画与重画'),
    el('label','','选择镜头',one),el('label','','本镜画面要求',direction),
    el('p','muted','只画并试听这一镜，其他已画镜头保留。生成完整视频时自动补齐其余镜头。'),single)
  const guide=el('p','muted')
  const opts=el('div','pc-render stack',routeLabel,
    el('label','check',art,'按这版口播新画 '+prepared.count+' 镜'),
    lanesLabel,director.root,focus,
    el('label','check',speech,'用这台电脑的普通话语音逐句配音'),guide)
  function switches(){
    opts.hidden=!link?.connected||!s.evidence||!s.renderable
    art.checked=speech.checked=!opts.hidden
  }
  switches()
  if(settings&&!opts.hidden){art.checked=settings.art;speech.checked=true}
  const clear=button('移除配音',()=>{voice.value='';changed()},'text-button')
  const feedback=el('p','muted')
  feedback.id='webStatus'
  feedback.setAttribute('role','status')
  const output=el('div','web-results stack')
  const stem='shijin-'+s.draft.script.topicId.slice(4,12)+'-v'+s.draft.script.revision
  let url,job,drawing,busy=false,startedDrawing=false
  const progress=drawProgress({el,button,signal,lines:prepared.lines,onPreview(){
    if(!consent.checked||signal.aborted||!currentFrames().length)return
    if(busy){
      if(!drawing||drawing.signal.aborted)return
      progress.clear()
      drawing.abort()
    }else if(art.checked&&startedDrawing)produce('preview')
  }})
  opts.append(local.thumbs,progress.panel)
  function reset(){
    job?.abort()
    panel.dataset.previewReady='false'
    progress.clear()
    output.querySelector('video')?.pause()
    output.replaceChildren()
    if(url)URL.revokeObjectURL(url)
    url=null
  }
  signal.addEventListener('abort',()=>{reset();prepared.clear()},{once:true})
  function refresh(){
    const native=usingLocal()
    routeLabel.hidden=!art.checked
    route.disabled=busy||!link?.localFilm||!speech.checked
    routeLabel.dataset.route=native?'local':'web'
    routeNote.textContent=native?'只交一次脚本。本机 GPT 负责画面，电脑配音和合成，成片只回到当前网页。':
      !speech.checked?'使用自己的录音时由网页合成。打开逐句配音可使用本机制作。':
      link?.filmReason==='ffmpeg'?'当前使用网页合成。需要本机制作时，请将 FFmpeg 加入系统 PATH，重启助手再连接。':
      link?.filmReason==='canvas'?'当前使用网页合成。请用桌面版 Codex 随附的运行环境启动新版助手以启用本机制作。':
      !link?.localFilm?'当前助手支持网页合成，请下载新版助手以启用本机制作。':'浏览器负责编码，画面和声音仍在这台电脑上。'
    director.display(art.checked&&!opts.hidden,busy,native?local.ready().length:null)
    local.thumbs.hidden=!native
    intro.textContent='竖屏 720 × 1280 · '+prepared.count+' 镜 · '+(opts.hidden?
      '可添加录音，用浏览器规则出片。连接本机 GPT 后可按稿配图、配音。':
      art.checked?'每镜按本稿新画，逐句配音。画齐后自动合成有声 MP4。':'已关闭新画，使用浏览器规则分镜。')
    const needsVoice=art.checked&&!speech.checked&&!voice.files.length
    single.disabled=busy||!consent.checked||director.pending||needsVoice
    one.disabled=direction.disabled=busy
    focus.hidden=!art.checked
    lanesLabel.hidden=!art.checked
    lanes.disabled=busy||(link?.drawSlots||1)<2
    guide.hidden=busy
    feedback.hidden=false
    create.disabled=busy||!consent.checked||director.pending||needsVoice
    create.hidden=busy
    stop.hidden=!busy
    fileLabel.hidden=speech.checked
    clear.hidden=speech.checked||!voice.files.length
    strip.hidden=native||!art.checked||director.motion
    voice.disabled=clear.disabled=consent.disabled=art.disabled=speech.disabled=busy
    const missing=prepared.count-currentFrames().length
    const calls=Math.ceil(missing/batchWidth(missing,parallel(),3))
    guide.textContent=!art.checked?'采用浏览器规则分镜，不请求 GPT 新图。':
      !missing?'整稿配图已齐，重新合成不再调用绘图。':
      ((link?.drawSlots||1)<2?'当前助手只支持串行。新版助手支持三组并行。':
        '最多同时画 '+parallel()+' 组，每组使用一次本人额度。')+
      '还需绘制 '+missing+' 镜'+(director.motion?'。':'，约 '+calls+' 次调用。')+'中途取消会保留画好的镜头。'
    create.textContent=!art.checked?(url?'重新生成 MP4':'生成 MP4'):
      needsVoice?'请开启配音或添加录音':
      !missing?(native?'本机重新合成完整视频':'用本稿配图和配音合成完整视频'):
      missing<prepared.count?'补画剩余 '+missing+' 镜并生成完整视频':
      (native?'本机生成完整视频':'生成完整视频')+' · '+prepared.count+' 镜配图 + 配音'
  }
  lanes.onchange=()=>{consent.checked=false;progress.clear();refresh()}
  function changed(){
    reset()
    startedDrawing=false
    consent.checked=false
    feedback.textContent=speech.checked?'按每句话的实际朗读时长安排字幕。':voice.files.length?'按配音总时长分配字幕，生成后请试听核对。':art.checked?'请开启逐句配音或添加自己的配音。':'未添加配音，将生成带字幕的无声短片。'
    refresh()
  }
  voice.onchange=art.onchange=route.onchange=changed
  speech.onchange=()=>{
    if(!speech.checked)route.value='web'
    else chooseRoute()
    changed()
  }
  document.addEventListener('shijin-gpt-state',()=>{
    if(busy&&(speech.checked||art.checked))job?.abort()
    switches()
    configureLanes()
    chooseRoute()
    consent.checked=false
    if(!link.connected){progress.clear();local.clear();prepared.clear();director.clear()}
    if(!url)feedback.textContent=link.connected?'已重新连接。请再次确认本稿。':'本机已断开。重新连接可继续配图和配音，或自行选择浏览器编排。'
    refresh()
  },{signal})
  consent.onchange=()=>{if(!consent.checked)reset();refresh()}
  const stop=button('取消生成',()=>job?.abort(),'secondary')
  stop.id='webStop'
  async function produce(mode='all'){
    if(busy||!consent.checked||signal.aborted||director.pending||art.checked&&!speech.checked&&!voice.files.length)return
    const previewOnly=mode==='preview'
    const target=mode==='one'?Number(one.value):undefined
    if(art.checked&&!previewOnly){
      const warning=visualWarning({
        title:(link?.bound&&s.model&&s.evidence?.title)||s.draft.publication.title,
        lines:prepared.lines,hints:s.look.hints,brief:director.filmOptions().brief,
        direction:target?direction.value.trim():'',usageWords:link?.usageWords===true
      })
      if(warning){
        if(!currentFrames().length)progress.clear()
        feedback.hidden=false
        feedback.textContent=warning.message
        if(warning.upgrade){
          const download=el('a','secondary','下载新版并行助手')
          download.href='/shijin-gpt-windows.zip'
          download.download='shijin-gpt-windows.zip'
          feedback.append(' ',download)
        }
        return
      }
    }
    reset()
    job=new AbortController()
    drawing=new AbortController()
    if(!previewOnly)startedDrawing=false
    let timeout
    busy=true
    stop.textContent='取消生成'
    refresh()
    const native=usingLocal()
    feedback.textContent=native?'正在将核对过的脚本交给这台电脑…':'检查浏览器编码能力和配音…'
    try{
      localFlow(s)
      const auto=speech.checked,fresh=art.checked
      let movie,partial,shown,omitted,voiced
      if(native){
        const run=(kind,abort)=>local.make({
          kind,abort,parallel:parallel(),options:director.filmOptions(),
          ...(kind==='one'?{target,direction:direction.value.trim()}:{}),
          onBegin(...args){
            startedDrawing=true
            feedback.hidden=true
            stop.textContent='停止绘制并保留进度'
            progress.begin(...args)
          },
          onFinish(numbers,ready,error){
            progress.finish(numbers,ready,error)
            director.display(true,true,ready.length)
          },
          report(text,encoding){
            feedback.hidden=false
            feedback.textContent=text
            if(encoding){progress.clear();stop.textContent='取消本机合成'}
          }
        })
        let film
        try{film=await run(mode,AbortSignal.any([job.signal,drawing.signal]))}
        catch(e){
          if(job.signal.aborted||!drawing.signal.aborted)throw e
          feedback.hidden=false
          feedback.textContent='正在本机截取已画镜头和对应旁白…'
          film=await run('preview',job.signal)
        }
        movie=film.movie
        partial=film.partial
        shown=film.shown
        omitted=film.omitted
        voiced=true
      }else{
        await readyToEncode(auto||!!voice.files[0])
        job.signal.throwIfAborted()
        let assets
        if(!previewOnly){
          try{
            assets=await prepared.run({signal:job.signal,drawing:AbortSignal.any([drawing.signal,job.signal]),
              voice:auto,art:fresh,parallel:parallel(),target,direction:target?direction.value.trim():undefined,
              director,progress:{begin(...args){
                startedDrawing=true;feedback.hidden=true;stop.textContent='停止绘制并保留进度';progress.begin(...args)
              },finish:progress.finish},
              report:t=>{feedback.textContent=t}})
          }catch(e){
            if(job.signal.aborted||!drawing.signal.aborted)throw e
          }
        }
        job.signal.throwIfAborted()
        progress.clear()
        feedback.hidden=false
        const preview=mode!=='all'||drawing.signal.aborted
        if(preview)assets=prepared.snapshot(director,auto,target)
        if(fresh&&!(assets.motion||assets.art))throw Error('没有收到本版配图，请重新核对。')
        partial=preview&&!!assets.missing?.length
        shown=prepared.count-(assets.missing?.length||0)
        omitted=assets.motion?.scenes.some(scene=>scene?.omitted)
        stop.textContent='取消合成'
        const file=assets.voice?.file||voice.files[0]
        voiced=!!file
        timeout=setTimeout(()=>job.abort('timeout'),150000)
        movie=await encode(s,file,job.signal,n=>{feedback.textContent='正在本页生成短片 · '+n+'%'},
          {art:assets.art,weights:assets.voice?.weights,motion:assets.motion,partial})
      }
      job.signal.throwIfAborted()
      url=URL.createObjectURL(movie)
      const player=el('video')
      player.controls=true
      player.playsInline=true
      player.preload='metadata'
      player.src=url
      const save=el('a','secondary',partial?'下载局部预演 MP4':'下载 MP4')
      save.href=url
      save.download=stem+(partial?'-preview':'')+'.mp4'
      save.id='webVideoLink'
      const playLabel=partial?'播放局部预演':'播放成片'
      const play=button(playLabel,async()=>{
        try{if(player.paused)await player.play();else player.pause()}
        catch{feedback.textContent='浏览器不能播放预览，请下载后使用本机播放器查看。'}
      },'secondary')
      play.id='webPlay'
      player.onplay=()=>{play.textContent='暂停播放'}
      player.onpause=()=>{play.textContent=playLabel}
      output.replaceChildren(player,el('div','pc-link-actions',play,save))
      panel.dataset.previewReady='true'
      if(editing&&document.visibilityState==='visible'&&panel.isConnected&&panel.contains(document.activeElement))
        output.scrollIntoView({block:'nearest'})
      feedback.textContent=(native?'已收到本机成片 · '+shown+' 镜 · ':'')+(voiced?'有声':'无声')+' MP4 已生成 · '+(movie.size/1048576).toFixed(2)+' MB。请预览后下载。'
      if(partial)feedback.textContent='局部预演 · '+(target?'第 '+target+' 镜':'已画的 '+shown+' 镜')+'及对应旁白。'+
        (currentFrames().length===prepared.count?'整稿画面已齐，可生成完整视频。':'整片还需补画 '+(prepared.count-currentFrames().length)+' 镜。')
      if(omitted)feedback.textContent+=' 有少量装饰图形未通过校验，已略去，请逐镜核对。'
    }catch(e){
      feedback.textContent=job.signal.aborted?(job.signal.reason==='timeout'?'编码超时，请尝试更短的稿件。':'本次生成已取消。'):
        e.constructor===Error?e.message:'设备编码失败。可更换浏览器重试，或下载稿件和发布单。'
      const kept=currentFrames().length
      if(art.checked&&kept&&kept<prepared.count)
        feedback.textContent+=' 已保留 '+kept+' 镜，点击补画只请求缺少的镜头。'
    }finally{
      clearTimeout(timeout);busy=false;drawing=null;progress.clear()
      refresh()
      if(!url&&startedDrawing&&consent.checked&&art.checked&&link?.connected)progress.paused(currentFrames())
    }
  }
  const create=button('生成 MP4',()=>produce(),'primary')
  create.id='webCreate'
  const script=button('下载稿件与出处',()=>saveJSON(localFlow(s),stem+'.json'),'secondary')
  script.id='webScript'
  const publication=button('下载发布单',()=>saveJSON(s.draft.publication,stem+'-publish.json'),'secondary')
  publication.id='webPublication'
  panel.append(headingLine,intro,
    opts,fileLabel,clear,strip,feedback,
    el('label','check',consent,'已核对口播与出处，确认可以使用这些内容。'),progress.quick,create,stop,output,
    el('div','actions',script,publication),previous)
  changed()
  return {show(isEditing){
    editing=isEditing
    heading.textContent=editing?'画面与声音':'导出短片'
    panel.dataset.stage=editing?'edit':'review'
    previous.hidden=editing
    if(!busy)refresh()
    return panel
  },preferences:()=>({...director.preferences(),art:art.checked,speech:speech.checked,parallel:parallel(),route:route.value}),
  stale(){panel.replaceWith(unsavedNotice({el,button}))}}
}
