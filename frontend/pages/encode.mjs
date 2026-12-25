import {Muxer,ArrayBufferTarget} from 'mp4-muxer'
import {planShots} from '../../video-engine/studio/board.mjs'
import {compose} from '../composition.mjs'
import {makeArt} from '../art-overlay.mjs'
import {motionPainter} from './motion-paint.mjs'
import {timeline} from './rules.mjs'
import {drawPictures} from './illustrate.mjs'
import {planPreview} from './draw-progress.mjs'
import {cutReady} from './cut-ready.mjs'

const width=720,height=1280,framerate=24,sampleRate=48000
const video={codec:'avc1.420028',width,height,bitrate:2650000,framerate,latencyMode:'realtime'}
const audio={codec:'mp4a.40.2',numberOfChannels:1,sampleRate,bitrate:128000}
const canvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h})
const delay=()=>new Promise(resolve=>setTimeout(resolve,4))

async function readVoice(file,signal){
  if(!file)return null
  if(!file.size||file.size>16*1024*1024)throw Error('请选择小于 16 MB 的有效配音。')
  if(!globalThis.AudioEncoder||!(await AudioEncoder.isConfigSupported(audio)).supported)
    throw Error('此浏览器无法编码 AAC 配音。可清除配音生成无声版，或换用新版 Edge / Chrome。')
  const context=new OfflineAudioContext(1,1,sampleRate)
  const bytes=await file.arrayBuffer()
  signal.throwIfAborted()
  const voice=await context.decodeAudioData(bytes).catch(()=>{throw Error('配音无法解码，请改选 WAV 或 MP3 文件。')})
  if(voice.duration<1||voice.duration>60||voice.numberOfChannels>8)throw Error('请选择 1 至 60 秒的配音。')
  const mono=new Float32Array(voice.length)
  for(let c=0;c<voice.numberOfChannels;c++){
    const values=voice.getChannelData(c)
    for(let k=0;k<values.length;k++)mono[k]+=values[k]/voice.numberOfChannels
  }
  return mono
}

export function shotsFor(s){
  return compose(planShots(s.draft.script.scenes.map(x=>x.text).join('\n'),s.look.hints,[],{mode:s.look.mode,moves:s.look.moves}))
}
export async function readyToEncode(withAudio){
  if(!globalThis.VideoEncoder||!globalThis.VideoFrame||!(await VideoEncoder.isConfigSupported(video)).supported)
    throw Error('此浏览器缺少 H.264 编码器。请下载稿件与发布单，或使用新版桌面 Edge / Chrome。')
  if(withAudio&&(!globalThis.AudioEncoder||!(await AudioEncoder.isConfigSupported(audio)).supported))
    throw Error('这台设备不能编码 AAC 声音。请换用桌面版 Edge 或 Chrome。')
}
export async function encode(s,file,signal,progress,{art,weights,motion,partial=false}={}){
  await readyToEncode(!!file)
  let voice=await readVoice(file,signal)
  signal.throwIfAborted()
  if((art||motion)&&!voice)throw Error('请开启普通话逐句配音，或选择自己的配音文件。')
  const {script}=s.draft
  const shots=shotsFor(s)
  const duration=voice?voice.length/sampleRate:script.scenes.reduce((n,x)=>n+x.durationMs,0)/1000
  if(voice&&duration<shots.length*0.45)throw Error('配音过短，字幕来不及读完。请换一段较长的配音。')
  let plan=timeline(shots,duration,weights)
  const chosen=motion||art?planPreview(motion?.scenes??art,shots.length,partial,!!motion):null
  if(chosen?.missing.length)({voice,plan}=cutReady(plan,voice,chosen.frames,sampleRate))
  const images=chosen?.frames.filter(Boolean)
  const surface=canvas(width,height)
  const title=s.draft.publication.title
  const draw=motion?motionPainter(surface,{...motion,scenes:images.map((sc,i)=>({...sc,n:i+1}))}):
    art?drawPictures(surface,images,title):makeArt(surface,canvas)
  const target=new ArrayBufferTarget()
  const muxer=new Muxer({target,video:{codec:'avc',width,height,frameRate:framerate},fastStart:'in-memory',
    ...(voice?{audio:{codec:'aac',numberOfChannels:1,sampleRate}}:{})})
  let error,ve,ae
  const failure=e=>{error=e}
  const check=()=>{signal.throwIfAborted();if(error)throw error}
  try{
    ve=new VideoEncoder({output:(chunk,meta)=>{try{muxer.addVideoChunk(chunk,meta)}catch(e){failure(e)}},error:failure})
    ve.configure(video)
    if(voice){
      ae=new AudioEncoder({output:(chunk,meta)=>{try{muxer.addAudioChunk(chunk,meta)}catch(e){failure(e)}},error:failure})
      ae.configure(audio)
      for(let i=0;i<voice.length;i+=16384){
        check()
        const data=voice.subarray(i,i+16384)
        const frame=new AudioData({format:'f32',sampleRate,numberOfChannels:1,numberOfFrames:data.length,
          timestamp:Math.round(i*1e6/sampleRate),data})
        try{ae.encode(frame)}finally{frame.close()}
        while(ae.encodeQueueSize>12){await delay();check()}
      }
      await ae.flush()
    }
    for(let i=0;i<plan.frames;i++){
      check()
      draw(plan,i/framerate)
      const frame=new VideoFrame(surface,{timestamp:Math.round(i*1e6/framerate),duration:Math.round(1e6/framerate)})
      try{ve.encode(frame,{keyFrame:i%(framerate*2)===0})}finally{frame.close()}
      if(i%4===0){progress(Math.floor(100*i/plan.frames));await delay()}
      while(ve.encodeQueueSize>6){await delay();check()}
    }
    await ve.flush()
    check()
    muxer.finalize()
    if(!target.buffer?.byteLength)throw Error('未能合成 MP4，请重试。')
    return new Blob([target.buffer],{type:'video/mp4'})
  }finally{
    if(ve&&ve.state!=='closed')ve.close()
    if(ae&&ae.state!=='closed')ae.close()
    surface.width=surface.height=1
  }
}
