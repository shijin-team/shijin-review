import {at} from './scene.mjs'

const tau=2*Math.PI
const {sin,cos,pow,PI}=Math
const limit=x=>Math.min(1,Math.max(0,x))
const lerp=(a,b,p)=>a+(b-a)*p
const S=x=>limit(x)**2*(3-2*limit(x))
const ramp=(v,a,b)=>S((v-a)/(b-a))
const bounce=x=>1-pow(1-limit(x),3)*cos(5*x)
const ink='#0d0e10',white='#fbfaf4', red='#ff4743'

export function painter(canvas,create){
  const c=canvas.getContext('2d')
  let seed=173
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const texture=create(1080,1920),ctx=texture.getContext('2d')
  const paper=ctx.createImageData(1080,1920)
  for(let i=0;i<paper.data.length;i+=4){
    const v=4+Math.floor(rnd()*9+rnd()*4)
    paper.data[i]=v;paper.data[i+1]=v;paper.data[i+2]=v+1;paper.data[i+3]=255
  }
  ctx.putImageData(paper,0,0)
  const stars=Array.from({length:94},()=>[rnd()*1080,rnd()*1500+45,rnd()*1.8+.25,rnd()*8])
  const dust=Array.from({length:1800},()=>[rnd()*2-1,rnd()*2-1,rnd()*1.8])
  function layer(fn){c.save();fn();c.restore()}
  function alpha(a,fn){if(a>.001)layer(()=>{c.globalAlpha*=limit(a);fn()})}
  function stroke(color,w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
  function fill(color){c.fillStyle=color;c.fill()}
  function line(x,y,u,v,color=white,w=5){
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(color,w)
  }
  function curve(x,y,a,b,u,v,color=white,w=5){
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(a,b,u,v);stroke(color,w)
  }
  function circ(x,y,rx,ry,color,border,w=4,rot=0){
    if(rx<=0||ry<=0)return
    c.beginPath();c.ellipse(x,y,rx,ry,rot,0,tau)
    if(color)fill(color)
    if(border)stroke(border,w)
  }
  function glow(x,y,r,rgb,strength){
    if(strength<=0)return
    const g=c.createRadialGradient(x,y,0,x,y,r)
    for(const [p,m] of [[0,1],[.32,.55],[.62,.16],[1,0]]) g.addColorStop(p,'rgba('+rgb+','+limit(strength*m)+')')
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function rough(x,y,r,k,color,w,portion=1,offset=-1.2){
    c.beginPath()
    for(let j=0;j<=110*portion;j++){
      const a=j/110*tau+offset
      const rad=r*(1+.009*sin(3*a+k)+.005*cos(7*a-k)+.0025*sin(23*a+k))
      c.lineTo(x+cos(a)*rad,y+sin(a)*rad)
    }
    stroke(color,w)
  }
  function sparkle(x,y,r,color=white){
    if(r<.1)return
    c.beginPath();c.moveTo(x,y-r)
    for(let i=0;i<4;i++){
      const a=PI/2*i
      c.quadraticCurveTo(x,y,x+cos(a)*r*.74,y+sin(a)*r)
    }
    fill(color)
  }
  function scribble(x,y,w,p,color=red){
    const D=j=>y-11*sin(j*2.6)+sin(j*18)*1.75
    for(let j=1;j<=60*limit(p);j++){
      const u=j/60,v=(j-1)/60
      line(x+w*v,D(v),x+w*u,D(u),color,1+10*pow(sin(u*PI),.65))
    }
    if(p>.66)curve(x+w*.04,y+11,x+w*.44,y-8,x+w*(.05+limit((p-.66)/.34)*.73),y+2,color,3)
  }
  function write(text,x,y,size,width=880){
    c.textAlign='center';c.textBaseline='middle'
    c.font='bold '+size+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
    const measured=c.measureText(text).width
    if(measured>width)c.font='bold '+Math.floor(size*width/measured)+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
    c.fillStyle=white;c.fillText(text,x,y,width)
    return Math.min(width,c.measureText(text).width)
  }
  function sun(x,y,r,t,light){
    glow(x,y,r*2.04,'251,250,240',.28*light)
    circ(x,y,r,r,'#eeeDE5')
    layer(()=>{
      c.clip()
      for(const [u,v,d] of dust)c.fillStyle='rgba(10,10,10,.10)',c.fillRect(x+u*r,y+v*r,d,d)
    })
    rough(x,y,r+3,.28,white,5)
    alpha(.56,()=>rough(x+4,y-3,r+11,1.6,white,1.8,.8))
    for(let i=0;i<48;i++){
      const a=i*tau/48+.016*sin(i*47)+.045*t
      const r1=r+23+4*sin(i),r2=r1+(i%4===0?66:19)+13*cos(i*9+t)
      line(x+cos(a)*r1,y+sin(a)*r1,x+cos(a)*r2,y+sin(a)*r2,white,i%4===0?4:1.6)
    }
  }
  function shoe(x,y,side,angle){
    layer(()=>{
      c.translate(x,y);c.rotate(angle);c.scale(side,1)
      c.beginPath();c.moveTo(-12,-21);c.quadraticCurveTo(-22,-6,-15,7)
      c.bezierCurveTo(5,11,55,12,59,4);c.quadraticCurveTo(62,-13,33,-14)
      c.quadraticCurveTo(10,-25,7,-24);c.closePath();fill(white);stroke(ink,3)
      line(-12,1,54,1,ink,2);line(15,-18,10,-12,ink,3);line(26,-15,21,-10,ink,3)
    })
  }
  function scarf(t,Y,wind){
    layer(()=>{
      const k=sin(4.8*t),d=sin(3.5*t+.5)
      c.translate(-4,Y)
      c.scale(1+wind*.12,1)
      c.beginPath();c.moveTo(-14,1)
      c.bezierCurveTo(-106,-2,-116,81+d*27,-282,41+k*24)
      c.lineTo(-249,70+k*23);c.lineTo(-277,93+k*18)
      c.bezierCurveTo(-153,145+d*25,-105,31,-8,33)
      c.closePath();fill('#e73636');stroke(ink,3)
      curve(-44,15,-144,85,-192,77+k*10,'#ff625d',2)
      c.beginPath();c.moveTo(-40,4);c.quadraticCurveTo(-101,62,-128+d*22,166)
      c.lineTo(-107+d*22,146);c.lineTo(-90+d*22,164)
      c.quadraticCurveTo(-71,75,-13,16);fill('#bd292b')
      c.beginPath();c.moveTo(-64,-11);c.quadraticCurveTo(0,-1,57,-15)
      c.quadraticCurveTo(70,5,57,24);c.quadraticCurveTo(11,42,-59,31)
      c.quadraticCurveTo(-76,13,-64,-11);fill(red);stroke(ink,3)
      curve(-48,9,-25,15,29,7,'#ff8881',2.5)
    })
  }
  function handPalm(x,y,theta){
    layer(()=>{
      c.translate(x,y);c.rotate(theta)
      c.beginPath();c.moveTo(-10,14);c.quadraticCurveTo(-32,-6,-25,-13)
      c.quadraticCurveTo(-20,-17,-10,-7);c.bezierCurveTo(-14,-46,-3,-47,0,-17)
      c.bezierCurveTo(4,-46,12,-39,10,-14);c.bezierCurveTo(19,-34,25,-22,17,-6)
      c.quadraticCurveTo(25,-16,24,-6);c.quadraticCurveTo(20,14,9,17)
      c.closePath();fill(white);stroke(ink,2.4)
    })
  }
  function actor(t,o){
    const {shade,look,tilt,gesture,walk,smile,question}=o
    const cycle=t*8.9, breath=sin(t*3.6)*4.8, bob=breath-13*Math.abs(sin(cycle))*walk
    const offset=tilt*24,headY=bob+o.nod
    const shoulder=185+bob,hip=399+bob*.6
    const outline=(x,y,a,b,u,v,w=11)=>{
      curve(x,y,a,b,u,v,ink,w+5);curve(x,y,a,b,u,v,white,w)
    }
    for(const dir of [-1,1]){
      const step=dir*walk*sin(cycle),lift=walk*Math.max(0,dir*cos(cycle))
      const footX=dir*74+step*95,footY=652-58*lift
      outline(0,hip,dir*34+lift*68+step*49,516+bob,footX,footY-10,13)
      shoe(footX,footY,walk>.55?1:dir,step*.18)
    }
    outline(0,shoulder-50,offset-6,313+bob,0,hip+6,16)
    const swing=45*walk*sin(cycle)
    const leftY=shoulder+179-gesture*64
    outline(-4,shoulder,-69-swing*.55,shoulder+41,-84-swing-gesture*60,leftY,10)
    circ(-84-swing-gesture*60,leftY+8,13,19,white,ink,2,.26)
    const palmX=93+swing+gesture*65,palmY=shoulder+175-gesture*216
    const elbowX=67+swing*.6+gesture*24, elbowY=shoulder+74+gesture*37
    outline(4,shoulder,elbowX-18,elbowY-15,elbowX,elbowY,11)
    outline(elbowX,elbowY,elbowX+(palmX-elbowX)*.65,lerp(elbowY,palmY,.52)+gesture*20,palmX,palmY,10)
    handPalm(palmX,palmY,(1-gesture)*2.85+gesture*.48)
    scarf(t,shoulder-27,walk)
    layer(()=>{
      c.translate(offset,headY);c.rotate(tilt)
      glow(0,0,266,'255,252,237',.42*(1-shade))
      circ(0,0,151,150,ink)
      const face=c.createRadialGradient(-50,-70,35,0,0,158)
      const gray=n=>'rgb('+[n,n,n+1].join(',')+')'
      face.addColorStop(0,gray(Math.round(254-shade*217)))
      face.addColorStop(.85,gray(Math.round(250-shade*229)))
      face.addColorStop(1,gray(Math.round(209-shade*161)))
      circ(0,0,149,148,face)
      rough(0,0,150,1+.23*sin(t*4),white,4.8)
      alpha(.38,()=>rough(2,1,154,1.6,white,1.6,.85))
      layer(()=>{
        circ(0,0,146,146,null)
        c.clip()
        alpha(shade*.21,()=>{
          for(let j=0;j<34;j++)line(-170+j*9,-155,-358+j*9,182,'#929398',1.2)
        })
      })
      const mood=shade>.63?'#fffef8':'#111114'
      const blink=[1.45,3.56,4.68,6.58,8.31,9.52].reduce((b,s)=>Math.min(b,ramp(Math.abs(t%10.6-s),.005,.084)),1)
      const eyeY=7+o.nod*.48
      for(const d of [-1,1]){
        const x=look*65+d*(46-8*Math.abs(look))
        const y=eyeY-4*d*look
        const wide=10.8-Math.abs(look)*2
        const h=(22+question*5-6*smile)*blink
        if(h<4)curve(x-10,y,x,y+4,x+10,y,mood,4)
        else {
          circ(x,y,wide,h,mood)
          if(shade<.4&&blink>.65)circ(x-2,y-h*.52,2.8,3.4,'white')
        }
        alpha(question*.88,()=>curve(x-16,y-34-8*d,x-4,y-45-8*d,x+12,y-39-8*d,mood,4))
        alpha(smile*.9,()=>{for(let j=0;j<3;j++)line(x+d*23+j*6,y+23,x+d*19+j*6,y+33,red,2.5)})
      }
      const mx=look*55
      if(question>.5)circ(mx,eyeY+47,7,8,mood)
      else if(smile>.05)curve(mx-15,eyeY+36,mx,eyeY+36+23*smile,mx+15,eyeY+36,mood,4.5)
    })
  }
  function focus(x,y,h,k){
    alpha(k,()=>layer(()=>{
      c.translate(x,y)
      for(const dx of [-1,1])for(const dy of [-1,1])layer(()=>{
        c.scale(dx,dy)
        const p=h+16*(1-k)
        c.beginPath();c.moveTo(p-67*k,p+1);c.lineTo(p-9,p-1);c.quadraticCurveTo(p,p,p,p-10);c.lineTo(p+1,p-66*k)
        stroke(red,8)
      })
    }))
  }
  function fingertip(x,y,r,a){
    layer(()=>{
      c.translate(x,y);c.rotate(a);c.scale(r,r)
      c.beginPath();c.moveTo(-35,480);c.bezierCurveTo(-55,366,-134,280,-149,207)
      c.bezierCurveTo(-155,181,-121,162,-100,189);c.lineTo(-34,249)
      c.lineTo(-30,38);c.bezierCurveTo(-30,-10,27,-16,30,37)
      c.lineTo(37,152);c.bezierCurveTo(49,127,91,146,94,170)
      c.bezierCurveTo(116,153,153,171,154,199);c.bezierCurveTo(188,194,209,213,210,253)
      c.quadraticCurveTo(230,383,191,500);c.lineTo(215,905);c.lineTo(-32,905)
      c.closePath();fill('#131416');stroke(white,7)
      curve(37,151,40,165,39,198,white,4);curve(94,166,100,184,97,216,white,4)
      curve(154,198,158,206,157,230,white,4)
      curve(-17,76,-3,80,15,74,'#858585',2.2)
      curve(-28,454,61,480,192,464,'#a9a9a9',3.5)
      for(let n=0;n<6;n++)line(-25+n*4,290+n*9,4+n*5,284+n*8,'#787879',1.9)
    })
  }
  function arrow(x,y,h,k){
    alpha(k,()=>layer(()=>{
      c.translate(x,y);c.scale(1,h<0?-1:1)
      const d=Math.abs(h)*k
      curve(0,0,24,d*.52,-5,d,red,7)
      line(-5,d,30,d-28,red,7);line(-4,d,-22,d-38,red,7)
    }))
  }
  function littleSun(x,y,r,t){
    layer(()=>{
      c.translate(x,y);c.rotate(t)
      glow(0,0,r*3,'255,30,22',.4)
      circ(0,0,r,r,red);rough(0,0,r+1,5,red,3)
      for(let j=0;j<10;j++){
        const a=tau*j/10
        line(cos(a)*(r+12),sin(a)*(r+12),cos(a)*(r+25+j%3*3),sin(a)*(r+25+j%3*3),red,6)
      }
    })
  }
  function questionMark(x,y,r){
    if(r<=0)return
    layer(()=>{
      c.translate(x,y);c.scale(r,r);c.rotate(.19)
      c.beginPath();c.moveTo(-35,-44);c.bezierCurveTo(-48,-100,57,-105,46,-41)
      c.bezierCurveTo(41,-9,-6,-18,-3,19);stroke(red,14)
      circ(-3,54,9,10,red)
    })
  }
  const poses={
    sun:[540,808,1.03,1,0,-.1,0,0,0],
    ask:[484,926,1.88,1,.26,-.15,.83,0,1],
    tap:[460,857,1.48,.83,.34,.07,.14,0,.16],
    lift:[397,785,1.14,.05,.58,-.09,.62,.5,0],
    back:[499,797,1.04,0,.03,.05,1,.93,0],
    walk:[544,772,1,0,.67,.12,.05,.5,0],
    think:[488,871,1.54,.13,-.32,.15,.35,.03,1],
    show:[507,805,1.07,0,.06,-.1,1,.93,0]
  }
  return function draw(plan,t,{hideSubtitle=false}={}){
    const {i,u,text,action:a,start,end}=at(plan,t)
    const prev=plan.cues[i-1]?.action
    const q=ramp(u,0,.32)
    const weights=name=>lerp(prev===name?1:0,a===name?1:0,q)
    const target=poses[a],last=poses[prev]||target
    const [baseX,baseY,baseZ,dark,look,tilt,gesture,smile,question]=target.map((v,j)=>lerp(last[j],v,q))
    const intro=a==='sun'?1-ramp(u,.11,.71):0
    const walking=weights('walk')+intro*.88
    const tx=baseX-160*intro+sin(t*1.4)*5+weights('walk')*(q-.5)*126
    const ty=baseY-42*intro
    const zoom=baseZ-.17*intro+.016*sin(t*2.5)
    const exp=a==='lift'?ramp(u,.48,.81):a==='back'?1:0
    const rollback=a==='back'?ramp(u,.4,.65):0
    const over=a==='lift'?ramp(u,.73,1):a==='back'?1-rollback:0
    const shade=a==='sun'?ramp(u,.22,.64):a==='lift'?.83*(1-exp):dark
    const touch=a==='tap'?ramp(u,.38,.48):0
    const framing=a==='tap'?touch:a==='lift'?1:a==='back'?1-ramp(u,.62,.78):0
    const h=zoom*192
    const sliderX=Math.min(tx+h+136,861)
    const sliderY=ty+159-346*exp+139*rollback
    c.save();c.lineCap='round';c.lineJoin='round'
    c.drawImage(texture,0,0)
    glow(530,870,865,'126,134,139',.118)
    for(const [x,y,r,s] of stars){
      alpha((.34+.28*sin(t*1.6+s))*r/2,()=>circ(x+sin(s+t*.65)*11,y-14*sin(t*.65+s),r,r,white))
    }
    const dawn=a==='sun'?1:weights('sun')+weights('ask')*.55
    alpha(dawn,()=>{
      sun(620+intro*145-95*weights('ask'),710+intro*37+weights('ask')*74,237-70*intro+weights('ask')*65,t,1)
    })
    glow(534,800,1190,'255,253,244',over*.83)
    glow(550,695,855,'254,253,244',over*.37)
    alpha(over*.85,()=>{for(let j=0;j<38;j++){
      const k=j*tau/38
      const r=430+32*sin(18*j+t*3)
      line(tx+cos(k)*r,ty+sin(k)*r,tx+cos(k)*(r+90+58*sin(j+2)),ty+sin(k)*(r+90+58*sin(j+2)),white,2.5)
    }})
    layer(()=>{
      c.translate(tx,ty);c.scale(zoom,zoom)
      alpha(.9,()=>{
        circ(0,666,216,12,'#000')
        curve(-344,671,-68,653,321,665,'#d4d3d0',2.5)
        for(let n=0;n<9;n++)line(-142+25*n,677+n%3*3,-93+25*n,673+n%3*3,'#909090',1.35)
      })
      actor(t,{shade,look:look+intro*.79+.095*sin(t*3.4),tilt:tilt+intro*.22,
        gesture,walk:walking,nod:12*sin(t*3.45)-14*exp,smile,question})
    })
    const wonder=a==='ask'||a==='think'?bounce(u*3.8)*(1-ramp(u,.73,1)):0
    questionMark(tx+zoom*165,ty-zoom*144,wonder*(1+.06*sin(5*t)))
    const tapped=a==='tap'?(1-ramp(u,.64,.96))*ramp(u,.03,.39):0
    if(tapped>0){
      const x=tx+62+580*(1-tapped),y=ty+55+448*(1-tapped)
      alpha(tapped,()=>fingertip(x,y,1.16-.17*sin(PI*ramp(u,.37,.61)),-.63))
      const beat=ramp(u,.4,.81)
      alpha((1-beat)*touch,()=>rough(tx+62,ty+56,54+100*beat,2,red,8*(1-beat)+1))
    }
    focus(tx,ty,h,framing)
    if(framing>.001){
      alpha(framing,()=>{
        const y=ty+3
        line(sliderX,y-273,sliderX,y+265,'#bdbdbb',2.5)
        for(let j=-5;j<=5;j++)line(sliderX-10,y+50*j,sliderX+10,y+50*j,white,j===0?3:1.5)
        circ(sliderX,sliderY,63,63,ink)
        littleSun(sliderX,sliderY,28,t*.57+exp*1.2)
        if(a==='lift'||a==='back'){
          const up=a==='lift'
          const k=up?ramp(u,.17,.39)*(1-ramp(u,.65,.79)):ramp(u,.14,.35)*(1-ramp(u,.55,.68))
          arrow(sliderX-75,up?ty+97:ty-149,up?-234:145,k)
          const approach=up?ramp(u,.16,.45):1
          const away=up?0:ramp(u,.62,.84)
          const f=approach*(1-away)
          alpha(f,()=>fingertip(sliderX+20+286*(1-f),sliderY+29+298*(1-f),.86,-.52))
        }
      })
    }
    const showLight=exp*(1-over)+weights('show')
    for(const [x,y,r,s] of [[162,556,29,1],[870,440,17,2],[880,1229,35,4],[178,1185,18,2],[790,674,32,2.2],[264,477,10,5]]){
      const amp=.4+.52*sin(4*t+s)
      const size=r*amp*(.45+showLight)
      if(size>1){
        glow(x,y,size*2.8,'255,253,236',.2)
        sparkle(x,y,size)
      }
    }
    const label={sun:/背对|逆光/.test(text)?'逆光':'',ask:/亮/.test(text)?'亮一点':'',
      tap:/人脸/.test(text)?'点人脸':'',lift:/上拖/.test(text)?'向上拖':'',back:/回收/.test(text)?'往回收':''}[a]
    const phrase=text.replace(/[，。！？；,!?;]+$/u,'')
    const keyword=label||(Array.from(phrase).length<=6?phrase:'')
    const delay={lift:.25,back:.22}[a]||0
    const keyIn=ramp(u,delay+.015,delay+.19), keyEnd=1-ramp(u,.83,1)
    const k=keyIn*keyEnd
    if(keyword)alpha(k,()=>layer(()=>{
      glow(540,238,370,'5,5,5',over*.82)
      const shift=(1-keyIn)*52-(1-keyEnd)*28
      c.translate(540,294+shift)
      c.scale(.94+.06*bounce(Math.min(1,u*4.5)),1)
      const w=write(keyword,0,0,119)
      scribble(-w*.5-8,86,w+28,ramp(u,delay+.18,delay+.5))
    }))
    const mask=c.createLinearGradient(0,1440,0,1850)
    mask.addColorStop(0,'rgba(8,8,9,0)');mask.addColorStop(.54,'rgba(8,8,9,.96)');mask.addColorStop(1,'rgba(8,8,9,1)')
    c.fillStyle=mask;c.fillRect(0,1440,1080,480)
    const opacity=ramp(t-start,0,.1)*(1-ramp(t,end-.12,end))
    if(!hideSubtitle)alpha(opacity,()=>write(text,540,1638+(1-opacity)*12,60,933))
    c.restore()
  }
}
