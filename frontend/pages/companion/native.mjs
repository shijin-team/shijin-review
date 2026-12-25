// 只允许固定的本机工具和参数。网页不能指定程序、路径、滤镜或命令。
import {createRequire} from 'node:module'
import {spawn} from 'node:child_process'
import {statSync} from 'node:fs'
import {mkdtemp,readFile,writeFile,rm,rmdir,stat} from 'node:fs/promises'
import {join,delimiter,isAbsolute,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {privateEnv} from '../../codex/bridge.mjs'
import {failure} from '../../codex/tasks.mjs'
import {voiceFile} from '../voice-file.mjs'
import {timeline} from '../rules.mjs'
import {motionPainter} from '../motion-paint.mjs'
import {parsePicture,drawPictures} from '../illustrate.mjs'

const width=720,height=1280,fps=24,maxBytes=64*1024*1024
const requireGood=ok=>{if(!ok)throw failure('FILM_INVALID')}
function boxes(bytes,start=0,end=bytes.length){
  const parts=[]
  while(start<end){
    requireGood(start+8<=end&&parts.length<512)
    const length=bytes.readUInt32BE(start)
    requireGood(length>=8&&start+length<=end)
    parts.push({type:bytes.toString('ascii',start+4,start+8),start:start+8,end:start+length})
    start+=length
  }
  return parts
}
// FFmpeg 固定生成普通 MP4。校验真实轨道、编解码器和样本，防止把失败输出当成成片。
export function verifyMP4(bytes){
  requireGood(Buffer.isBuffer(bytes)&&bytes.length>=1024&&bytes.length<=maxBytes)
  const top=boxes(bytes)
  const find=(items,type)=>{const box=items.find(b=>b.type===type);requireGood(box);return box}
  const children=box=>boxes(bytes,box.start,box.end)
  requireGood(top[0]?.type==='ftyp'&&top.some(b=>b.type==='mdat'&&b.end>b.start))
  const tracks=children(find(top,'moov')).filter(b=>b.type==='trak')
  requireGood(tracks.length===2)
  const codecs=new Set()
  for(const track of tracks){
    const media=children(find(children(track),'mdia'))
    const h=find(media,'hdlr')
    requireGood(h.end-h.start>=12)
    const kind=bytes.toString('ascii',h.start+8,h.start+12)
    const table=children(find(children(find(media,'minf')),'stbl'))
    const desc=find(table,'stsd'),sizes=find(table,'stsz')
    requireGood(desc.end-desc.start>=16&&sizes.end-sizes.start>=12&&bytes.readUInt32BE(sizes.start+8)>0)
    codecs.add(kind+'-'+bytes.toString('ascii',desc.start+12,desc.start+16))
  }
  requireGood(codecs.has('vide-avc1')&&codecs.has('soun-mp4a'))
  return bytes
}

function getTools(){
  if(process.platform!=='win32')return {reason:'system'}
  const dirs=(process.env.PATH||'').split(delimiter).map(s=>s.trim().replace(/^"|"$/g,''))
  const ffmpeg=dirs.filter(p=>/^[a-z]:[\\/]/i.test(p)&&isAbsolute(p)).map(p=>join(p,'ffmpeg.exe'))
    .find(file=>{try{return statSync(file).isFile()}catch{return false}})
  if(!ffmpeg)return {reason:'ffmpeg'}
  // 从 Codex 自带 Node 运行时的固定依赖目录加载，不从网页接收模块路径。
  try{
    const base=dirname(process.execPath)
    const library=join(base,'..','node_modules','@napi-rs','canvas')
    const canvas=createRequire(process.execPath)(library)
    if(typeof canvas.createCanvas==='function'&&typeof canvas.Path2D==='function')return {ffmpeg,canvas}
  }catch{}
  return {reason:'canvas'}
}
function paintMovie(canvas,frames,film,title){
  const surface=canvas.createCanvas(width,height)
  const draw=film?motionPainter(surface,{film,scenes:frames.map((scene,i)=>({...scene,n:i+1}))}):
    drawPictures(surface,frames.map(image=>parsePicture(image.svg,canvas.Path2D)),title)
  return {surface,draw}
}
function padBriefVoice(voice){
  // 单镜可能只有两三个字。保留原声，尾部补静音到最短一秒。
  if(voice.parts.length!==1||voice.rate!==22050)return voice
  const segment=Buffer.from(voice.parts[0],'base64')
  if(segment.length<2000||segment.length%2||segment.length>=voice.rate*2)return voice
  const padded=Buffer.alloc(voice.rate*2)
  segment.copy(padded)
  return {...voice,parts:[padded.toString('base64')]}
}
async function encode({ffmpeg,canvas},{shots,voice,frames,film,title,signal,progress}){
  requireGood(shots.length>0&&frames.length===shots.length&&frames.every(Boolean))
  const {file,weights}=voiceFile(padBriefVoice(voice),shots.length)
  const seconds=weights.reduce((n,x)=>n+x,0)/voice.rate
  const plan=timeline(shots,seconds,weights)
  const {surface,draw}=paintMovie(canvas,frames,film,title)
  const context=surface.getContext('2d')
  signal.throwIfAborted()
  const dir=await mkdtemp(join(tmpdir(),'shijin-film-'))
  const audio=join(dir,'voice.wav'),movie=join(dir,'film.mp4')
  let child,closed
  const limit=AbortSignal.timeout(240000),stop=AbortSignal.any([signal,limit])
  try{
    await writeFile(audio,Buffer.from(await file.arrayBuffer()),{flag:'wx',signal:stop})
    const args=['-nostdin','-hide_banner','-loglevel','error','-n',
      '-f','rawvideo','-pix_fmt','rgba','-s:v',width+'x'+height,'-framerate',String(fps),'-i','pipe:0',
      '-f','wav','-i','voice.wav','-map','0:v:0','-map','1:a:0','-map_metadata','-1',
      '-c:v','libx264','-threads','4','-preset','veryfast','-crf','19','-pix_fmt','yuv420p',
      '-c:a','aac','-ar','48000','-b:a','128k','-ac','1','-movflags','+faststart','-f','mp4','film.mp4']
    child=spawn(ffmpeg,args,{cwd:dir,env:privateEnv(),windowsHide:true,shell:false,signal:stop,stdio:['pipe','ignore','ignore']})
    closed=new Promise(resolve=>child.once('close',code=>resolve(code)))
    let broken=false
    child.on('error',()=>{broken=true})
    child.stdin.on('error',()=>{broken=true})
    let last=-1
    for(let i=0;i<plan.frames;i++){
      stop.throwIfAborted()
      if(broken||child.stdin.destroyed)throw failure('FILM_ENCODE')
      draw(plan,i/fps)
      const frame=context.getImageData(0,0,width,height).data
      const bytes=Buffer.from(frame.buffer,frame.byteOffset,frame.byteLength)
      requireGood(bytes.length===width*height*4)
      // 管道逐帧回压，下一帧必须等上一帧送完，无帧序列落盘。
      await new Promise((resolve,reject)=>child.stdin.write(bytes,err=>err?reject(err):resolve()))
      const percent=Math.floor(100*i/plan.frames)
      if(percent!==last){last=percent;progress({phase:'encode',percent})}
    }
    child.stdin.end()
    if(await closed!==0||broken)throw failure('FILM_ENCODE')
    stop.throwIfAborted()
    requireGood((await stat(movie)).size<=maxBytes)
    const bytes=verifyMP4(await readFile(movie,{signal:stop}))
    progress({phase:'encode',percent:100})
    return bytes
  }catch(e){
    if(signal.aborted)throw failure('AI_CANCELLED')
    if(limit.aborted)throw failure('FILM_TIMEOUT')
    if(e?.message==='FILM_INVALID')throw e
    throw failure('FILM_ENCODE')
  }finally{
    if(child&&child.exitCode===null&&!child.killed)child.kill()
    if(closed)await closed
    for(const file of [audio,movie])await rm(file,{force:true,maxRetries:2}).catch(()=>{})
    await rmdir(dir).catch(()=>{})
  }
}
export function nativeTools(){
  const tools=getTools()
  if(tools.reason)return {localFilm:false,filmReason:tools.reason}
  return {localFilm:true,render:params=>encode(tools,params),
    preview(frame,film){
      const {surface,draw}=paintMovie(tools.canvas,[frame],film,'')
      draw({cues:[{start:0,end:1,text:''}],duration:1,frames:24},.48)
      try{
        const thumb=tools.canvas.createCanvas(117,208)
        thumb.getContext('2d').drawImage(surface,0,0,117,208)
        return thumb.toBuffer('image/jpeg',76).toString('base64')
      }catch{return null}
    }}
}
