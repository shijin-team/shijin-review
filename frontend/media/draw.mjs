import {clamp,focusWords} from './director.mjs'
export const pi=Math.PI,tau=pi*2
export const ease=n=>1-(1-clamp(n))**3
export const seed=i=>{const t=Math.sin((i+1)*12.9898+4.7)*43758.5453;return t-Math.floor(t)}
export function box(g,x,y,w,h,fill,r=0,ink='',sw=2){
  g.beginPath()
  if(r>0)g.roundRect(x,y,w,h,Math.min(Math.abs(w)/2,Math.abs(h)/2,r))
  else g.rect(x,y,w,h)
  finish(g,fill,ink,sw)
}
export function ellipse(g,x,y,w,h,fill,ink='',sw=2,a=0){
  g.beginPath();g.ellipse(x,y,Math.abs(w),Math.abs(h),a,0,tau);finish(g,fill,ink,sw)
}
export function path(g,points,fill,ink='',sw=2,closed=true){
  g.beginPath()
  for(const [i,p] of points.entries()){
    if(i===0)g.moveTo(...p)
    else if(p.length===6)g.bezierCurveTo(...p)
    else if(p.length===4)g.quadraticCurveTo(...p)
    else g.lineTo(...p)
  }
  if(closed)g.closePath()
  finish(g,fill,ink,sw)
}
export function line(g,points,c,w=2){path(g,points,'',c,w,false)}
function finish(g,fill,stroke,sw){
  if(fill){g.fillStyle=fill;g.fill()}
  if(stroke&&sw){g.strokeStyle=stroke;g.lineWidth=sw;g.stroke()}
}
export function linear(g,x,y,ex,ey,...colors){
  const v=g.createLinearGradient(x,y,ex,ey)
  colors.forEach((c,i)=>v.addColorStop(i/(colors.length-1),c));return v
}
export function glow(g,x,y,w,tint,alpha=1,h=w){
  g.save()
  g.globalAlpha*=clamp(alpha)
  g.translate(x,y);g.scale(w,h)
  const r=g.createRadialGradient(0,0,0,0,0,1)
  r.addColorStop(0,tint);r.addColorStop(1,tint+'00')
  g.fillStyle=r;g.fillRect(-1,-1,2,2)
  g.restore()
}
export function group(g,x,y,s,rotate,draw){
  g.save()
  g.translate(x,y)
  g.scale(s,s);g.rotate(rotate);draw();g.restore()
}
// 屏幕和笔记页共用的小实验。三个定位框仅为示意，无机器可读的数据。
export function studyScreen(g,v,x,y,w,h,paper=false){
  const {gesture:a,t,p}=v
  const fg=paper?'#173c6f':'#483d36',muted=paper?'#cddbed':'#d4cbb7'
  const warm=paper?'#eb5838':'#ae4726',bg=paper?'#fffdf6':'#eee5cf'
  group(g,x+w/2,y+h/2,Math.min(w/280,h/160),0,()=>{
    g.translate(-140,-80)
    box(g,0,0,280,160,bg,5,fg,paper?2:.8)
    if(a.kind==='grid'){
      g.save()
      g.beginPath();g.rect(10,40,260,110);g.clip()
      for(let j=0;j<10;j++){
        const row=40+(j-(a.scroll?a.travel*4:0))*28
        box(g,10,row,260,26,j%2?muted:'#fffdf5')
        for(let n=0;n<4;n++)box(g,20+n*65,row+11,21+seed(j+13*n)*21,5,fg,1)
      }
      g.restore()
      box(g,10,8,260,31,warm,2)
      for(let n=0;n<4;n++){
        box(g,20+n*65,21,36,6,bg,2)
        if(n>0)line(g,[[10+n*65,9],[10+n*65,151]],bg,2)
      }
    }else if(a.kind==='sound'){
      box(g,14,16,55,7,fg,2)
      for(let k=0;k<46;k++){
        const j=7+k,height=(.32+Math.abs(Math.cos(j*.23)))*(.49+.51*Math.abs(Math.sin(t*7+j*.68)))*43
        box(g,14+k*5.5,80-height,3.9,height*2,k<46*p?warm:fg,2)
      }
      line(g,[[14+249*p,27],[14+249*p,135]],warm,1)
      box(g,14,141,252,5,muted,2)
      box(g,14,141,252*p,5,warm,2)
    }else{
      const sx=280*a.x,sy=160*a.y
      box(g,89,28,101,12,fg,2)
      box(g,91,49,54,4,warm,1)
      for(let j=0;j<5;j++)box(g,91,67+j*11,j===4?46:97,4,muted,1)
      if(a.blocked){
        const u=a.blocked.x*280,l=a.blocked.y*160
        box(g,u-32,l-32,64,64,'#d0593438',2,warm,2)
        line(g,[[u-22,l+3],[u-10,l-13],[u-12,l+10],[u+4,l-6],[u+13,l+6],[u+23,l+1]],warm,2.7)
        line(g,[[u-23,l+14],[u+20,l+11]],warm,2)
      }
      box(g,sx-24,sy-24,48,48,'#fffdf6',2,fg,1.5)
      if(a.symbol==='code'){
        for(const [u,l] of [[-18,-18],[3,-18],[-18,3]]){
          box(g,sx+u,sy+l,15,15,fg)
          box(g,sx+u+3,sy+l+3,9,9,bg)
          box(g,sx+u+5,sy+l+5,5,5,fg)
        }
        for(const [u,l] of [[4,4],[13,4],[8.5,9],[4,14],[13,14]])box(g,sx+u,sy+l,4.5,4.5,fg)
      }else{
        ellipse(g,sx,sy,16,16,warm)
        line(g,[[sx-8,sy],[sx-1,sy+7],[sx+9,sy-6]],'#fff9ef',4)
      }
      const conflict=a.blocked&&Math.abs(a.blocked.x-a.x)<.01&&Math.abs(a.blocked.y-a.y)<.01
      const trim=conflict?warm:paper?'#125dd4':'#087b81'
      if(conflict)line(g,[[sx-26,sy+25],[sx+26,sy-25]],warm,4)
      box(g,sx-26,sy-26,52,52,'',1,trim,1.6)
      for(const dx of [-1,1])for(const dy of [-1,1])box(g,sx+dx*26-2.7,sy+dy*26-2.7,5.4,5.4,trim)
      const appear=ease(.12+p*3)
      group(g,sx+18+(1-appear)*29,sy+16+(1-appear)*18,.79,-.14,()=>{
        path(g,[[0,0],[1,28],[7,23],[14,34],[20,31],[13,19],[23,18]],fg,'#fffefd',1.6)
      })
    }
  })
}
export function ink(g,txt,x,y,size,color,width=1200,{weight=800,align='center',face='"Microsoft YaHei", "Noto Sans SC", sans-serif',stroke,sw=0}={}){
  g.font=weight+' '+size+'px '+face
  g.textBaseline='middle';g.textAlign=align
  if(stroke&&sw){g.strokeStyle=stroke;g.lineWidth=sw;g.strokeText(txt,x,y,width)}
  g.fillStyle=color;g.fillText(txt,x,y,width)
}
export function picture(g,img,x,y,w,h,fit=false,rad=0){
  if(!img?.width||!img.height)return
  g.save()
  g.beginPath();g.roundRect(x,y,w,h,Math.min(w/2,h/2,rad));g.clip()
  const s=(fit?Math.min:Math.max)(w/img.width,h/img.height)
  g.drawImage(img,x+(w-img.width*s)/2,y+(h-img.height*s)/2,img.width*s,img.height*s)
  g.restore()
}
export function spotlight(g,txt,x,y,width,h,accent,normal,edge='',weight=900){
  const key=focusWords(txt)
  const a=key?txt.indexOf(key):txt.length
  const pieces=[txt.slice(0,a),key,txt.slice(a+key.length)]
  g.font=weight+' '+h+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
  const lengths=pieces.map(v=>g.measureText(v).width)
  const full=lengths.reduce((n,b)=>n+b,0)
  let start=-full/2
  const s=Math.min(1,width/Math.max(1,full))
  g.save();g.translate(x,y);g.scale(s,1)
  for(const [i,title] of pieces.entries()){
    if(title)ink(g,title,start,0,h,i===1?accent:normal,1230,{align:'left',stroke:edge,sw:edge?h*.139:0,weight})
    start+=lengths[i]
  }
  g.restore()
}
export function phrase(text,progress,max=16){
  const chars=Array.from(text)
  const parts=Math.ceil(chars.length/max),len=Math.ceil(chars.length/Math.max(1,parts))
  const n=Math.min(Math.max(0,parts-1),Math.floor(progress*parts))
  return chars.slice(n*len,(n+1)*len).join('')
}
export function cards(g,x,y,w,h,surface,content,inkColor='#151925'){
  box(g,x+5,y+9,w,h,inkColor+'35',14)
  box(g,x,y,w,h,surface,14,inkColor,2.5)
  picture(g,content,x+5,y+5,w-10,h-10,true,9)
}
export function star(g,x,y,w,fill,c='',sw=1,phase=0,count=4,r=.36){
  path(g,Array.from({length:count*2},(_,i)=>{
    const f=i*pi/count+phase,l=w*(i%2?r:1)
    return [x+Math.cos(f)*l,y+Math.sin(f)*l]
  }),fill,c,sw)
}
export const mod=(n,m)=>((n%m)+m)%m
export function musicTime(cue,t){return clamp((t-cue.start)/Math.max(.01,cue.end-cue.start))}
export function lightColor(c){
  const a=parseInt(c.slice(1),16)
  return ((a>>16)*.24+((a>>8)&255)*.64+(a&255)*.12)>138
}
export const highlight=c=>lightColor(c)?c:'#ffdd62'
