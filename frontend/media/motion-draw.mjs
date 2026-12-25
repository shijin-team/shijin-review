// 所有像素由同一套本地绘画指令生成。相机、各物体与字幕分别按本句实际时长求值。
import {clamp,definition} from './director.mjs'
import {box,ellipse,linear,lightColor,ink,line,spotlight} from './draw.mjs'
import {parseShape,poseAt} from './motion.mjs'
const parsed=new WeakMap()
function compute(scene){
  if(!parsed.has(scene))parsed.set(scene,scene.groups.map(part=>({...part,shapes:part.shapes.map(parseShape)})))
  return parsed.get(scene)
}
function paint(g,shape,outline){
  let x=0,y=0
  g.beginPath()
  for(const [kind,...a] of shape.ops){
    switch(kind){
      case 'O':g.moveTo(a[0]+a[2],a[1]);g.ellipse(...a,0,0,Math.PI*2);break
      case 'R':g.roundRect(a[0],a[1],a[2],a[3],Math.min(a[4],a[2]*.5,a[3]*.5));break
      case 'H':x=a[0];g.lineTo(x,y);break
      case 'V':y=a[0];g.lineTo(x,y);break
      case 'Z':g.closePath();break
      default:{
        x=a.at(-2);y=a.at(-1)
        g[({M:'moveTo',L:'lineTo',Q:'quadraticCurveTo',C:'bezierCurveTo'})[kind]](...a)
      }
    }
  }
  g.fillStyle=shape.color
  if(outline){g.strokeStyle='#21172c';g.lineWidth=7;g.stroke()}
  g.fill()
}
function object(g,part,p,style){
  const [x,y]=part.pivot
  const k=poseAt(part,p)
  if(k.sx<.001||k.sy<.001||k.reveal===0)return
  g.save()
  try{
    g.translate(x+k.x,y+k.y)
    g.rotate(k.angle)
    g.scale(k.sx,k.sy)
    g.translate(-x,-y)
    if(k.reveal<1){
      g.beginPath();g.rect(-600,-600,580+1040*k.reveal,2200);g.clip()
    }
    for(const item of part.shapes)paint(g,item,style==='comic')
  }finally{g.restore()}
}
function cameraFor(scene,parts,film,p){
  const amplitude={snap:1,still:.38,glide:.76}[film.lens]
  const t=film.lens==='snap'?1-(1-p)**3:p*p*(3-2*p)
  let x=0,y=0,s=1
  switch(scene.camera){
    case 'push':s+=t*.13*amplitude;break
    case 'pull':s+=(1-t)*.13*amplitude;break
    case 'left':case 'right':x=(scene.camera==='left'?1:-1)*(t-.5)*125*amplitude;break
    case 'rise':y=(t-.5)*110*amplitude;break
    case 'follow':{
      const moving=parts.find(part=>part.from.some((v,i)=>v!==part.to[i]))
      if(moving){
        const k=poseAt(moving,p)
        x=-clamp(k.x,-200,200)*amplitude*.32
        y=-clamp(k.y,-200,200)*amplitude*.32
      }
    }
  }
  return {x,y,s}
}

function surface(g,w,h,scene,film,p){
  const dark=!lightColor(scene.sky)
  box(g,0,0,w,h,linear(g,0,0,0,h,scene.sky,scene.ground))
  if(film.id==='paper'){
    const color=dark?'#ffffff15':'#34507812'
    for(let i=16;i<w;i+=27)line(g,[[i,0],[i,h]],color,.8)
    for(let i=12;i<h;i+=27)line(g,[[0,i],[w,i]],color,.8)
  }
  if(film.id==='comic'){
    g.save()
    g.translate(w*.5,h*.47);g.rotate(p*.04)
    for(let i=0;i<34;i++){
      g.rotate(Math.PI/17)
      g.fillStyle=i%2?'#fffcde45':'#28182a10'
      g.beginPath();g.moveTo(220+(i%4)*26,0);g.lineTo(700,-20);g.lineTo(700,28);g.fill()
    }
    g.restore()
  }
  if(film.id==='orbit'){
    const glow=g.createRadialGradient(w*.5,h*.45,0,w*.5,h*.45,w*.62)
    glow.addColorStop(0,film.accent+'55');glow.addColorStop(1,film.accent+'00')
    box(g,0,0,w,h,glow)
    for(let i=0;i<3;i++)ellipse(g,w/2,h*.635,w*(.34+i*.083),w*(.078+i*.019),'',film.accent+'50',1.25)
  }
  if(film.id==='cinema'){
    box(g,0,0,w,h,linear(g,0,0,w,h,'#fff3c454','#fff1d600','#09133129'))
    box(g,0,0,w,26,'#101117')
    box(g,0,h-26,w,26,'#101117')
  }
}
function titles(g,v,w,h,scene){
  const {film,sub,p,caption,silent}=v
  if(silent||caption)return
  const wide=w>h
  const accent=film.accent
  const words=sub(wide?21:13)
  if(!words)return
  if(film.id==='cinema'){
    box(g,0,h-120,w,100,linear(g,0,h-120,0,h-20,'#03050900','#030509a0'))
    ink(g,words,w/2,h-58,26,'#fffbed',w-130,{stroke:'#11131ba0',sw:3,weight:500})
  }else if(film.id==='comic'){
    const bw=Math.min(810,Math.max(200,words.length*32+55)),x=(w-bw)*.5
    box(g,x+4,h-77,bw,60,'#1e1926',8)
    box(g,x,h-81,bw,60,'#fffbf0',8,'#1e1926',3)
    spotlight(g,words,w/2,h-51,bw-27,32,'#be351c','#21172c')
  }else{
    const light=lightColor(scene.ground),base=light?'#142037':'#fffdf0'
    const hi=light===lightColor(accent)?base:accent
    const high=film.id==='type'
    const y=h-(high?161:147)
    if(high)box(g,33,y-51,54,7,accent)
    if(film.id==='paper')box(g,w*.5-21,y-54,42,5,accent,2)
    spotlight(g,words,w/2,y,465,high?53:39,hi,base)
    const span=w-80
    box(g,40,h-61,span,3,base+'26',1)
    box(g,40,h-61,span*(v.i+p)/v.total,3,hi,1)
  }
}
export function drawMotion(g,v,scene){
  const {film,p}=v
  const wide=definition(film.id).wide
  const [w,h]=wide?[960,540]:[540,960]
  const parts=compute(scene),lens=cameraFor(scene,parts,film,p)
  surface(g,w,h,scene,film,p)
  g.save()
  try{
    // 横屏让布景向两侧延展，主物体保持原比例，文字始终在镜头变换之外。
    g.beginPath();g.rect(0,wide?26:0,w,wide?418:705);g.clip()
    const s=(wide?.461:.523)*lens.s
    g.translate(w*.5+lens.x*s,(wide?233:370)+lens.y*s)
    g.scale(s,s);g.translate(-500,-500)
    for(const part of parts)object(g,part,p,film.id)
  }finally{g.restore()}
  titles(g,v,w,h,scene)
}
