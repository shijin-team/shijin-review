import {metricsOf,profileFrom,energyOf} from './director.mjs'
import {ensure} from './common.mjs'
import {sampleColors} from './motion.mjs'

const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height})
function event(v,type,signal,begin){
  return new Promise((resolve,reject)=>{
    const clean=new AbortController()
    const end=error=>{
      clearTimeout(timer);clean.abort()
      if(error)reject(error)
      else resolve()
    }
    const opts={once:true,signal:clean.signal}
    const timer=setTimeout(()=>end(Error('读取参考片超时，请换一个可播放的短视频。')),13000)
    v.addEventListener(type,()=>end(),opts)
    v.addEventListener('error',()=>end(Error('浏览器无法解码参考片，可转换为 H.264 MP4 后再试。')),opts)
    signal.addEventListener('abort',()=>end(signal.reason),opts)
    try{signal.throwIfAborted();begin()}catch(e){end(e)}
  })
}
async function energy(file,signal){
  if(file.size>80*1024*1024||typeof OfflineAudioContext==='undefined')return energyOf(null)
  try{
    const data=await file.arrayBuffer()
    signal.throwIfAborted()
    const context=new OfflineAudioContext(1,1,12000)
    const buffer=await context.decodeAudioData(data)
    if(buffer.numberOfChannels&&buffer.duration<=306)return energyOf(buffer.getChannelData(0),buffer.sampleRate)
  }catch{signal.throwIfAborted()}
  return energyOf(null)
}
export async function readReference(file,signal,progress=()=>{}){
  ensure(file&&file.size>32&&file.size<=180*1024*1024,'请选择不超过 180 MB 的 MP4、WebM 或 MOV。')
  const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer())
  const mp4=String.fromCharCode(...bytes.slice(4,8))==='ftyp'
  const webm=new DataView(bytes.buffer).getUint32(0)===0x1a45dfa3
  ensure(mp4||webm,'文件与视频格式不符，请选择可播放的 MP4、WebM 或 MOV。')
  signal.throwIfAborted()
  const clip=document.createElement('video')
  clip.muted=true;clip.playsInline=true;clip.preload='auto'
  const url=URL.createObjectURL(file)
  try{
    await event(clip,'loadeddata',signal,()=>{clip.src=url})
    const seconds=clip.duration,w=clip.videoWidth,h=clip.videoHeight
    ensure(Number.isFinite(seconds)&&seconds>=.5&&seconds<=300&&w*h<=9400000&&w>=64&&h>=64&&w/h>=.2&&w/h<=5,'请选择 0.5 秒至 5 分钟、最高约 4K 的视频。')
    const n=Math.min(100,Math.max(8,Math.ceil(seconds*2.5)))
    const audio=energy(file,signal).catch(()=>energyOf(null))
    const sm=canvas(96,54),sample=sm.getContext('2d',{willReadFrequently:true})
    const gallery=canvas(512,288),paint=gallery.getContext('2d'),samples=[]
    paint.fillStyle='#101312';paint.fillRect(0,0,512,288)
    const keys=[.085,.355,.592,.877].map(t=>Math.floor(n*t))
    const width=Math.min(256,144*w/h),height=width*h/w
    for(let i=0;i<n;i++){
      signal.throwIfAborted()
      const next=Math.max(0,Math.min(seconds-.06,seconds*(i+.5)/n))
      if(i===0||Math.abs(next-clip.currentTime)>.001)
        await event(clip,'seeked',signal,()=>{clip.currentTime=next})
      sample.drawImage(clip,0,0,sm.width,sm.height)
      samples.push(metricsOf(sample.getImageData(0,0,sm.width,sm.height).data,sm.width,sm.height))
      const tile=keys.indexOf(i)
      if(tile!==-1)paint.drawImage(clip,(tile%2)*256+(256-width)/2,(tile>>1)*144+(144-height)/2,width,height)
      progress(i+1,n)
    }
    const stats=profileFrom(samples,seconds,w/h,await audio)
    const palette=sampleColors([paint.getImageData(0,0,gallery.width,gallery.height).data])
    signal.throwIfAborted()
    let jpeg
    for(const q of [.78,.63,.48,.35,.2]){
      jpeg=gallery.toDataURL('image/jpeg',q).split(',')[1]
      if(jpeg.length<54000)break
    }
    ensure(jpeg?.length&&jpeg.length<54000,'参考小样过大，请改用更短的片段。')
    return {stats,seconds,w,h,n,jpeg,gallery,palette}
  }finally{
    clip.pause();clip.removeAttribute('src');clip.load();URL.revokeObjectURL(url)
  }
}
