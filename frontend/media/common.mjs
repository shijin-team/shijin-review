// 本机素材清单、路径和时间校验。客户端和编码端共用。
const formats={image:'png jpg jpeg webp svg avif',animation:'gif',video:'mp4 m4v webm mov',audio:'wav mp3 m4a ogg opus flac aac',captions:'srt vtt',font:'ttf otf woff woff2'}
export const maxBytes=64*1024*1024
export const accepted=Object.values(formats).join(' ').split(' ').map(x=>'.'+x).concat('.zip').join(',')
export function ensure(ok,msg){if(!ok)throw Error(msg)}

// 每镜至多一张字幕。图片按内容复用，动态画面每个资源最多取 48 帧。
export function checkLayerCount(layers,count){
  ensure(Array.isArray(layers)&&layers.length<=48+Math.min(count,40),'素材层数量过多。')
  const captions=layers.filter(v=>v?.slot==='caption')
  ensure(captions.length<=Math.min(count,40)&&captions.every(v=>Number.isInteger(v.index)&&v.index>=0&&v.index<count)&&
    layers.length-captions.length<=48,'请保留每镜一条字幕，其他素材最多 48 层。')
}
export function artBudget(items,captionCount){
  const kinds=new Map(items.map(v=>[v.id+'|'+v.slot,v.kind]))
  let cost=0
  for(const k of kinds.values())cost+=k==='image'?1080**2:48*480**2
  const scale=Math.min(1,Math.sqrt((29e6-captionCount*1080*240)/(1.4*Math.max(cost,1))))
  return {image:Math.floor(scale*1080),movie:Math.floor(scale*480)}
}

// 只保留当前编辑器的候选。已明确采用的图由素材库独立持有。
export function pictureHistory(){
  const limit=32*1024*1024
  let items=[]
  return {
    list:scope=>items.filter(row=>row.scope===scope),
    add(entry){
      const bytes=entry.file?.size
      ensure(Number.isSafeInteger(bytes)&&bytes>0&&bytes<=limit,'候选图过大，请重试或更换模型。')
      let count=0,total=0
      items=[entry,...items.filter(v=>v.scope!==entry.scope||v.digest!==entry.digest)]
        .filter(v=>v.scope!==entry.scope||++count<=3)
        .slice(0,12)
        .filter(v=>(total+=v.file.size)<=limit)
    }
  }
}

// 候选只来自本页清单。只读显示名和类别，不需要打开文件或把个人素材信息给模型。
const related=[
  [/投影|课件|幻灯片|ppt|后排|投屏/,'film-projector desktop-computer school'],
  [/字号|正文|换行|分行|长句|上下两行|分页|拆成两页|排版|书页/,'page-facing-up memo open-book fx-scroll'],
  [/答疑|提问|发言|对话|交流|发消息/,'speech-balloon thought-balloon'],
  [/作业|上课|讲师|学生|教师|毕业/,'school graduation-cap books'],
  [/书本|翻开|图书|读书|阅读/,'open-book doodle-reading books fx-scroll'],
  [/清单|检查|核对|待办/,'clipboard check-mark-button'],
  [/拍照|取景|镜头|摄影|逆光/,'camera framed-picture doodle-selfie sun'],
  [/海报|宣传画|传单|图框/,'framed-picture page-facing-up'],
  [/拖动|拖到|拖拽|光标|鼠标/,'computer-mouse'],
  [/电脑|显示器|桌面/,'laptop desktop-computer keyboard'],
  [/视[频听]|剪辑|成片|短片|看片/,'video-camera clapper-board film-frames'],
  [/麦克风|话筒|录音|口播|配音|收音/,'studio-microphone headphone'],
  [/听力|音量|听清|声音/,'headphone loudspeaker'],
  [/点击|点按|单击/,'fx-click computer-mouse'],
  [/确认|通过|成功|完成/,'check-mark-button fx-confirmation'],
  [/图表|增长|业绩|统计/,'bar-chart chart-increasing'],
  [/进度|计时|分钟|截止|时间/,'timer-clock calendar hourglass-not-done'],
  [/点子|灵感|想法|明白|创意/,'light-bulb thought-balloon'],
  [/安静|冥想|松弛|放松/,'doodle-meditating doodle-chilling amb-stream'],
  [/树林|森林|清晨|自然|草地/,'deciduous-tree amb-birds sunrise'],
  [/海边|海面|沙滩|海风/,'water-wave amb-boat amb-wind'],
  [/晚风|起风|吹风|风声/,'amb-wind'],
  [/咖啡|热饮/,'hot-beverage amb-coffee-shop'],
  [/危险|注意|风险|错误/,'warning bell'],
  [/动起来|运动|跑步/,'doodle-running doodle-jumping']
]
export function recommendMedia(items,{line='',hint='',title=''}){
  const text=s=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')
  const parts=[[text(hint),6],[text(line),4],[text(title),1]]
  const seen=new Set(),rows=[]
  for(const item of items){
    if(!['image','video','audio','animation'].includes(item.kind))continue
    const id=item.known||item.id
    const key=item.sha256||id
    if(seen.has(key))continue
    seen.add(key)
    const name=text(item.name.replace(/\.[a-z0-9]{2,5}$/i,''))
    if(!name)continue
    let score=0
    for(const [subject,weight] of parts){
      if(!subject)continue
      let hit=name.length>1&&subject.includes(name)?9:0
      for(const [pattern,values] of related){
        const rank=values.split(' ').indexOf(id)
        if(rank>=0&&pattern.test(subject))hit=Math.max(hit,7-rank)
      }
      if(!item.known&&(id.startsWith('local-')||!item.type)){
        let count=0
        for(let j=0;j+1<name.length;j++)if(subject.includes(name.slice(j,j+2)))count++
        if(count>0)hit=Math.max(hit,10+Math.min(count,4))
      }
      score+=weight*hit
    }
    if(score>0)rows.push({item,score})
  }
  return rows.sort((a,b)=>b.score-a.score).map(r=>r.item)
}
export function animationIndices(delays){
  ensure(Array.isArray(delays)&&delays.length&&delays.every(t=>Number.isFinite(t)&&t>0),'GIF 的帧时间无效。')
  const indices=[]
  let end=0
  for(const [i,delay] of delays.entries()){
    end+=delay
    while(indices.length<48&&indices.length*1000<12*end)indices.push(i)
    if(indices.length===48)break
  }
  return indices
}

export function receipt(state,revision,lookup){
  const {plan,tracks,semantic,voice}=state.clip
  const assets=[]
  const add=(id,role,index=-1)=>{
    if(!id)return
    const shot=index===-1?'全片':index+1
    if(id==='team'){
      assets.push({role,shot,origin:'R1 · 仅限队内复验'})
      return
    }
    const item=lookup(id)
    if(!item)return
    const row=item.known?lookup(item.known):item
    const hash={sha256:row.sha256,role,shot}
    if(row.author){
      const {id,name,author,license,source,credit}=row
      assets.push({...hash,id,name,author,license,source,credit})
    }else assets.push({...hash,origin:item.created?'本页模型生成':item.fromBoard?'配图方案导入':'个人导入'})
  }
  for(const v of state.art)if(!v.auto||!state.clip.art?.some(a=>a.slot==='motion'&&a.index===v.index))add(v.id,v.slot,v.index)
  for(const v of state.clip.art||[])if(v.slot==='motion')assets.push({role:'motion',shot:v.index+1,
    origin:'GPT‑6.3 按稿绘制 · 本机逐帧动画',camera:v.scene.camera,parts:v.scene.groups.length})
  if(state.kind==='own'){
    add(state.voiceId,'voice')
    add(state.captionId,'timing')
  }
  add(state.bedId,'background-audio')
  add(state.fxId,'effect',state.fxId==='team'?-1:state.fxIndex)
  add(state.fontId,'font')
  return {revision,...(state.clip.film?{film:state.clip.film}:{}),internalOnly:!!tracks.internal,durationSeconds:+plan.duration.toFixed(3),
    subtitles:plan.cues.length,voice,bed:tracks.bed,effect:tracks.effect,semanticRun:!!semantic,
    semanticPicks:plan.cues.filter(c=>c.source==='semantic').length,assets}
}
function cleanPath(path){
  return typeof path==='string'&&path.length<=255&&!/[\p{Cc}\p{Cf}\\:*?"<>|]/u.test(path)&&
    !path.split('/').some(v=>!v||/^[. ]|[. ]$/.test(v))
}
export function classify(name){
  if(!cleanPath(name))return null
  const ext=name.toLowerCase().split('.').at(-1)
  return Object.keys(formats).find(k=>formats[k].split(' ').includes(ext))??null
}
export function kitEntry(r){
  return /^[a-z0-9-]+$/.test(r.id)&&r.path.startsWith(r.type+'/')&&['image','audio'].includes(classify(r.path))&&
    ['icons','people','effects','ambience'].includes(r.type)&&/^[0-9a-f]{64}$/.test(r.sha256)
}
export function fromArchive(records){
  const keys=new Set()
  let total=0
  ensure(records.length<=350,'文件数量超过 350。')
  for(const {name,originalSize:n} of records){
    const key=name.normalize('NFC').toLowerCase().replace(/\/$/,'')
    ensure(cleanPath(key)&&!keys.has(key),'压缩包包含重复或不安全的路径。')
    ensure(!/\.(?:zip|7z|rar|js|exe|bat|cmd|com|lnk|dll|mjs|ps1|py|vbs|scr|sh|msi)$/i.test(key),'请移除嵌套包或程序文件。')
    keys.add(key)
    ensure(Number.isSafeInteger(n)&&n>=0&&n<=maxBytes&&(total+=n)<=96*1024*1024,'单个文件上限 64 MB，每批解压上限 96 MB。')
  }
  return total
}
export function validateArt(text){
  ensure(text.length<=2000000 && /<svg\b/i.test(text) &&
    !/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|<\s*(?:[\w-]+:)?(?:script|image|style|a|animate\w*|foreignObject|use|set|iframe|audio|video|object|embed|filter|fe\w+)\b|(?:href|src|on[\w:-]+)\s*=|@import|url\(\s*(?!#)|\\|&#/i.test(text),
    '仅允许没有脚本、外链和样式表的静态 SVG。')
}
export function voiceService(url,model,voice){
  const m=/^http:\/\/(?:127\.0\.0\.1|localhost):([1-9]\d{3,4})\/v1\/audio\/speech$/.exec(url)
  ensure(m&&+m[1]>=1024&&+m[1]<=65535,'只接受本机 http://127.0.0.1:端口/v1/audio/speech。')
  for(const v of [model,voice])ensure(typeof v==='string'&&/^[\p{L}\p{N}][\p{L}\p{N}._-]{0,79}$/u.test(v),'请填写本机服务接受的模型名和音色名。')
  return {url:'http://127.0.0.1:'+m[1]+'/v1/audio/speech',model,voice}
}
export function partition(texts,seconds){
  ensure(Number.isFinite(seconds)&&seconds>=texts.length*.25 && seconds<=60,'配音请控制在一分钟内，并为每句预留足够时间。')
  const units=texts.map(t=>Math.max(2,[...t].length)),total=units.reduce((a,b)=>a+b,0)
  let before=0
  return units.map(u=>[seconds*before/total,seconds*(before+=u)/total])
}
export function validateSrt(text,lines,seconds){
  const time=t=>{
    const m=/^(?:(\d{2}):)?([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(t)
    ensure(m,'请检查字幕时间码。')
    return (+(m[1]||0)*3600)+Number(m[2])*60+Number(m[3])+Number(m[4])/1000
  }
  const blocks=text.trim().replace(/^WEBVTT[^\r\n]*[\r\n]+/,'').replace(/\r/g,'').split(/\n\s*\n/)
  ensure(blocks.length===lines.length,'字幕条数必须与视频短句数一致。')
  let last=0
  return blocks.map((block,i)=>{
    const row=block.split('\n')
    if(/^\d+$/.test(row[0]))row.shift()
    const [a,b]=row.shift().split(/\s+-->\s+/).map(time)
    ensure(row.join('').trim()===lines[i].trim(),'第 '+(i+1)+' 句字幕与当前口播不符。')
    ensure(a>=last&&b>a&&b<=seconds+.001,'字幕时间重叠或超出配音。')
    last=b
    return [a,b]
  })
}

export function drawOverlay(canvas,plan,t,art) {
  if(!art)return
  const index=plan.cues.findIndex(c=>t>=c.start&&t<c.end)
  const c=canvas.getContext('2d')
  c.save()
  c.setTransform(canvas.width/540,0,0,canvas.height/960,0,0)
  if(index<0){
    c.fillStyle='#102923';c.fillRect(0,0,540,960);c.restore()
    return
  }
  const cue=plan.cues[index]
  const elapsed=t-cue.start
  const assigned=slot=>art.find(a=>a.index===index&&a.slot===slot)??art.find(a=>a.index===-1&&a.slot===slot)
  if(assigned('cutaway')&&!assigned('background')){
    // 讲解图卡替换人物场景。保留模板在下方的字幕，不露出人物边缘。
    const plate=c.createLinearGradient(0,0,0,760)
    plate.addColorStop(0,'#10382f');plate.addColorStop(.59,'#122520');plate.addColorStop(1,'#0a0a0c')
    c.fillStyle=plate;c.fillRect(0,0,540,760)
    const pad=41,step=458/plan.cues.length
    for(let i=0;i<plan.cues.length;i++){
      const x=pad+i*step,w=step-4
      c.fillStyle=i<index?'#93d6bc':'#416457';c.fillRect(x,69,w,5)
      if(i===index){
        c.fillStyle='#e5ff9c';c.fillRect(x,69,w*elapsed/(cue.end-cue.start),5)
      }
    }
  }
  for(const slot of ['background','cutaway','sticker']){
    const item=assigned(slot)
    if(!item)continue
    const im=item.images[Math.floor(elapsed*item.fps)%item.images.length]
    if(!im)continue
    const [x,y,w,h]=slot==='background'?[0,0,540,755]:slot==='cutaway'?[41,147,458,476]:[389,66,112,112]
    const fill=slot==='background' || item.fps>0
    if(slot==='background'){c.fillStyle='#f9f5e8';c.fillRect(0,0,540,759)}
    c.save()
    c.beginPath()
    if(slot==='background')c.rect(x,y,w,h)
    else c.roundRect(x,y,w,h,slot==='cutaway'?24:25)
    c.fillStyle='#fffdf6'
    c.fill()
    c.clip()
    const margin=slot==='background'||fill?0:slot==='cutaway'?20:9
    const ratio=(fill?Math.max:Math.min)((w-2*margin)/im.width,(h-2*margin)/im.height)
    const rw=im.width*ratio,rh=im.height*ratio
    c.drawImage(im,x+(w-rw)/2,y+(h-rh)/2,rw,rh)
    c.restore()
    if(slot==='background'){
      const grad=c.createLinearGradient(0,640,0,756)
      grad.addColorStop(0,'rgba(10,10,12,0)');grad.addColorStop(1,'#0a0a0c')
      c.fillStyle=grad;c.fillRect(0,640,540,120)
    }
  }
  const caption=art.find(a=>a.index===index&&a.slot==='caption')
  if(caption){
    c.fillStyle='#0a0a0c'
    c.fillRect(0,756,540,204)
    c.drawImage(caption.images[0],0,760,540,120)
  }
  c.restore()
}
