// 浏览器与本机编码共用。只解释有限的几何数据，不执行模型代码，也不加载 SVG。
import {ensure} from './common.mjs'
import {clamp,hex,parseStats} from './director.mjs'

export const motionBatch=3
export const batchFor=level=>level==='persistent'?1:motionBatch
export const motionLimit=n=>120000+40000*n
const swatches={
  orbit:['#101a39','#263e85','#729fe3','#e6ebfb'],
  comic:['#28192c','#db4133','#64c4b9','#ffead7'],
  cinema:['#282c34','#7a8279','#bc9b78','#fbe8c6'],
  paper:['#182c55','#366ec6','#a1c0e5','#fcf4df'],
  type:['#101112','#5b5f68','#b1afae','#f3f3ee']
}
export const motionPalette=film=>[...swatches[film.id],film.accent]
export const cameras={hold:'定镜',push:'推近',pull:'拉远',left:'向左平移',right:'向右平移',rise:'上移',follow:'跟随主体'}
export const eases=['smooth','settle','arc','linear','unfold','reveal','swing']
export function motionSignature(script,{film,hints,moves}){
  return JSON.stringify([script,hints,moves,film?.id,film?.lens,film?.accent])
}
export function protectedShots(count,art){
  const own=art.filter(a=>['cutaway','background'].includes(a.slot)&&!a.auto)
  return Array.from({length:count},(_,i)=>i+1).filter(n=>own.some(a=>a.index===-1||a.index===n-1))
}
export function referenceProfile(sample){
  if(!sample)return null
  const {brightness,color,edges,darkBars,change,cuts,accent}=parseStats(sample.stats)
  const palette=(sample.palette||[]).filter(hex).slice(0,5)
  return {brightness,color,edges,darkBars,change,cuts,accent,palette}
}
// 用饱和度和出现频次综合排序，暗处保留有代表性的底色。只输出几种非身份颜色。
export function sampleColors(samples){
  const bins=new Map()
  for(const pixels of samples){
    for(let i=0;i<pixels.length;i+=16){
      const r=pixels[i],g=pixels[i+1],b=pixels[i+2]
      if(Math.max(r,g,b)<13||Math.min(r,g,b)>250)continue
      const code=(r>>5)*64+(g>>5)*8+(b>>5)
      const acc=bins.get(code)||[0,0,0,0]
      acc[0]+=r;acc[1]+=g;acc[2]+=b;acc[3]++;bins.set(code,acc)
    }
  }
  const colors=[]
  for(const row of [...bins.values()].sort((a,b)=>b[3]-a[3])){
    const rgb=row.slice(0,3).map(v=>Math.round(v/row[3]))
    if(!colors.some(c=>Math.hypot(...c.map((v,i)=>v-rgb[i]))<62))colors.push(rgb)
    if(colors.length===5)break
  }
  return colors.map(c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join(''))
}
const counts={M:2,L:2,H:1,V:1,Q:4,C:6,Z:0,O:4,R:5}
const check=ok=>ensure(ok,'画面几何数据无效。')
export function parseShape(raw){
  check(typeof raw==='string'&&raw.length<=900)
  const match=/^(#[\da-fA-F]{6})\s+([MOR][MLHVQCZOR\d.,\s+-]*)$/.exec(raw.trim())
  check(match)
  const chunks=match[2].match(/[MLHVQCZOR]|[+-]?(?:\d+\.?\d*|\.\d+)/g)
  check(chunks&&chunks.length<=230&&!/[.,]{2,}/.test(match[2])&&!/[+\-](?![.\d])|\.(?!\d)/.test(match[2]))
  // 纯实心图形允许等半径圆和无圆角的矩形。只补唯一确定的数字。
  if(chunks[0]==='O'&&chunks.length===4)chunks.push(chunks[3])
  if(chunks[0]==='R'&&chunks.length===5)chunks.push('0')
  const ops=[]
  let index=0,kind='',open=false,points=0
  while(index<chunks.length){
    if(Object.hasOwn(counts,chunks[index]))kind=chunks[index++]
    check(Object.hasOwn(counts,kind))
    const args=chunks.slice(index,index+counts[kind]).map(Number)
    check(args.length===counts[kind]&&args.every(v=>Number.isFinite(v)&&v>=-1600&&v<=2600))
    index+=args.length
    ops.push([kind,...args])
    if(kind==='R'||kind==='O'){
      check(args[2]>0&&args[3]>0&&(kind==='O'||args[4]>=0)&&!open)
      kind=''
    }else if(kind==='M'){
      check(!open||points>1)
      open=true;points=1;kind='L'
    }else if(kind==='Z'){
      check(open&&points>=2)
      open=false;kind=''
    }else{
      check(open)
      points++
    }
  }
  if(open&&points>=3){ops.push(['Z']);open=false}
  check(!open&&ops.length>0)
  return {color:match[1],ops}
}

export function poseAt(part,p){
  const [a,b]=part.span
  const t=clamp((p*100-a)/(b-a))
  const f=part.ease==='linear'?t:part.ease==='settle'?1-(1-t)**3*Math.cos(t*4.3):t*t*(3-2*t)
  const [x,y,r,s]=part.from.map((u,i)=>u+(part.to[i]-u)*f)
  const wave=Math.sin(Math.PI*t)
  return {x,y:y-(part.ease==='arc'?wave*105:0),
    angle:(r+(part.ease==='swing'?Math.sin(2*Math.PI*t)*18*wave:0))*Math.PI/180,
    sx:s/100,sy:s/100*(part.ease==='unfold'?Math.max(.01,f):1),
    reveal:part.ease==='reveal'?f:1}
}
