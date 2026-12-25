// 读取助手按白名单绘制的实色轮廓。只给画布传数值和颜色，不插入 SVG DOM。
const first='<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000">'
export function parsePicture(svg,Path=globalThis.Path2D){
  const fail=()=>{throw Error('插画结构异常。请检查本机助手版本。')}
  if(typeof svg!=='string'||svg.length>99000||!svg.startsWith(first))fail()
  const bg=/^<rect width="1000" height="1000" fill="(#[0-9A-Fa-f]{6})"\/>/.exec(svg.slice(first.length))
  if(!bg)fail()
  let rest=svg.slice(first.length+bg[0].length)
  const layers=[]
  while(rest!=='</svg>'){
    const match=/^<path fill="(#[0-9a-f]{6})" d="(M[\d\s.,+\-MLHVQCZ]{2,1549}Z)"\/>/i.exec(rest)
    if(!match||layers.length>=60)fail()
    const d=match[2]
    if(!/[LQCHV]/i.test(d)||/[\d][.][\d]*[.]/.test(d))fail()
    const values=d.match(/[-+]?(?:\d+\.?\d*|\.\d+)/g)
    if(!values||values.some(n=>Number(n)<-1600||Number(n)>2400))fail()
    layers.push({color:match[1],path:new Path(d)})
    rest=rest.slice(match[0].length)
  }
  if(layers.length<5)fail()
  return {paper:bg[1],layers}
}
function paint(ctx,picture,size,progress=1){
  ctx.save()
  ctx.scale(size/1000,size/1000)
  ctx.fillStyle=picture.paper
  ctx.fillRect(0,0,1000,1000)
  const total=picture.layers.length
  for(let i=0;i<total;i++){
    const {color,path}=picture.layers[i]
    ctx.save()
    const p=Math.min(1,Math.max(0,(progress-i*.4/total)*1.7))
    ctx.globalAlpha=.42+.58*p
    ctx.translate(0,10*(1-p)**2)
    ctx.fillStyle=color
    ctx.fill(path)
    ctx.restore()
  }
  ctx.restore()
}
export function showPicture(image,svg,index){
  const picture=parsePicture(svg)
  const thumb=document.createElement('canvas')
  thumb.width=thumb.height=196
  paint(thumb.getContext('2d'),picture,196)
  image.src=thumb.toDataURL('image/png')
  image.alt='本稿第 '+(index+1)+' 镜新图'
  image.hidden=false
  return picture
}
function fitLines(ctx,content,max){
  const lines=[]
  let line=''
  for(const c of content){
    if(line&&ctx.measureText(line+c).width>max&&!/[，。？！、：；”」）》]/u.test(c)){
      lines.push(line)
      line=''
    }
    line+=c
  }
  if(line)lines.push(line)
  return lines
}
export function drawPictures(surface,pictures,title){
  const ctx=surface.getContext('2d',{alpha:false})
  ctx.imageSmoothingQuality='high'
  const font=(n,w=600)=>w+' '+n+'px "Microsoft YaHei UI","PingFang SC",sans-serif'
  return (plan,time)=>{
    const idx=plan.cues.findIndex(cue=>time>=cue.start&&time<cue.end)
    const i=idx<0?plan.cues.length-1:idx
    const shot=plan.cues[i],picture=pictures[i]
    const t=Math.max(0,Math.min(1,(time-shot.start)/(shot.end-shot.start)))
    const ease=(1-Math.cos(Math.PI*t))/2
    const seconds=time-shot.start
    ctx.save()
    ctx.fillStyle='#fcf9f0'
    ctx.fillRect(0,0,720,1280)
    ctx.textBaseline='middle'
    ctx.fillStyle='#184139'
    ctx.font=font(34,700)
    const heading=fitLines(ctx,title,588).slice(0,2)
    heading.forEach((line,j)=>ctx.fillText(line,48,heading.length===1?99:76+j*43,588))
    ctx.fillStyle='#a95536'
    ctx.font=font(21,600)
    ctx.textAlign='right'
    ctx.fillText(String(i+1).padStart(2,'0'),675,99)
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(32,176,656,656,24)
    ctx.clip()
    ctx.translate(360,504)
    const move=shot.move||shot.movement
    const push=move==='pull'?1-ease:move==='push'?ease:i%2?1-ease:ease
    const slide=move==='slide'||move==='follow'
    const size=slide?714:656+push*43
    ctx.translate(-size/2+(slide?40*ease-20:0),-size/2)
    paint(ctx,picture,size,Math.min(1,seconds/.38))
    ctx.restore()
    const segment=626/plan.cues.length
    for(let j=0;j<plan.cues.length;j++){
      const x=47+j*segment
      ctx.fillStyle='#deded3'
      ctx.fillRect(x,876,segment-5,5)
      ctx.fillStyle='#a94b2c'
      ctx.fillRect(x,876,(segment-5)*(j<i?1:j===i?t:0),5)
    }
    ctx.fillStyle='#173c35'
    ctx.textAlign='center'
    let lines,sizeText=48
    do{
      ctx.font=font(sizeText,700)
      lines=fitLines(ctx,shot.text,592)
      if(lines.length<=3)break
      sizeText-=2
    }while(sizeText>=28)
    const leading=sizeText*1.42
    const y=1017-(lines.length-1)*leading/2
    lines.forEach((line,n)=>ctx.fillText(line,360,y+n*leading,620))
    ctx.restore()
  }
}
