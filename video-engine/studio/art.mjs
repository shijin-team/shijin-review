import {illustrator} from './world.mjs'
import {lens} from './direct.mjs'
import {at} from '../ink/scene.mjs'
import {painter} from '../ink/draw.mjs'

const {sin,cos,PI}=Math, tau=2*PI, W='#f8f7f1', K='#101012', R='#ff4946'
const sat=v=>Math.min(1,Math.max(0,v))
const sm=v=>sat(v)**2*(3-2*sat(v))
const up=(x,a,b)=>sm((x-a)/(b-a))
const mix=(a,b,p)=>a+(b-a)*p
const pop=v=>1-(1-sat(v))**3*cos(v*5)
const photo={ask:'ask',shoot:'sun',tap:'tap',lift:'lift',back:'back'}
export function makeArt(canvas,create){
  const c=canvas.getContext('2d'), scale=canvas.width/540
  let seed=19274,classic
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const paper=create(540,960),pc=paper.getContext('2d'),pixels=pc.createImageData(540,960)
  for(let i=0;i<pixels.data.length;i+=4){
    const g=5+Math.floor(10*rand()+2*rand())
    pixels.data.set([g,g,g+2,255],i)
  }
  pc.putImageData(pixels,0,0)
  const dust=Array.from({length:74},()=>[rand()*540,rand()*760,rand(),rand()*7])
  function paint(a,fn){if(a<=.001)return;c.save();c.globalAlpha*=sat(a);fn();c.restore()}
  function local(x,y,r,z,fn){paint(1,()=>{c.translate(x,y);c.rotate(r);c.scale(z,z);fn()})}
  function path(fill,ink,width=2){
    if(fill){c.fillStyle=fill;c.fill()}
    if(ink){c.strokeStyle=ink;c.lineWidth=width;c.stroke()}
  }
  function shape(xy,fill,stroke,w=2){
    c.beginPath();c.moveTo(xy[0],xy[1]);for(let j=2;j<xy.length;j+=2)c.lineTo(xy[j],xy[j+1])
    path(fill,stroke,w)
  }
  const line=(x,y,u,v,k=W,w=2)=>shape([x,y,u,v],null,k,w)
  function arc(x,y,r,a,b,k=W,w=2){c.beginPath();c.arc(x,y,r,a,b);path(null,k,w)}
  function q(x,y,a,b,u,v,k=W,w=2){
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(a,b,u,v);path(null,k,w)
  }
  function oval(x,y,rx,ry,fill=W,edge=null,w=2){
    c.beginPath();c.ellipse(x,y,Math.max(.05,rx),Math.max(.05,ry),0,0,tau);path(fill,edge,w)
  }
  const dot=(x,y,r,k=W)=>oval(x,y,r,r,k)
  function box(x,y,w,h,r,fill=K,stroke=W,lw=2){
    c.beginPath();c.roundRect(x,y,w,h,r);path(fill,stroke,lw)
  }
  function glow(x,y,r,color,a){
    paint(a,()=>{const g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)})
  }
  function star(x,y,r,k=W){
    c.beginPath();c.moveTo(x,y-r)
    for(let j=0;j<4;j++)c.quadraticCurveTo(x,y,x+r*.76*cos(j*PI/2),y+r*sin(j*PI/2))
    path(k)
  }
  function text(txt,x,y,size,max=475){
    c.textAlign='center';c.textBaseline='middle'
    c.font='bold '+size+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
    c.fillStyle=W;c.fillText(txt,x,y,max)
  }
  function ring(x,y,r,w,k,a=1){
    const pts=[]
    for(let j=0;j<=100*a;j++){
      const f=tau*j/100,rr=r*(1+.012*sin(3*f+r)+.006*cos(9*f)+.003*cos(21*f))
      pts.push(x+rr*sin(f),y-rr*cos(f))
    }
    if(pts.length>=4)shape(pts,null,k,w)
  }
  function phone(x,y,angle,t){
    local(x,y,angle,1,()=>{
      glow(0,0,83,'#ff4946',.13)
      box(-22,-41,44,82,8,'#19191b',W,2.7)
      line(-6,-35,6,-35,W,2)
      line(-7,35,7,35,W,1.5)
      box(-15,-21,28,10,4,R,null);box(-15,-5,21,8,3,W,null)
      paint(.7+.25*sin(7*t),()=>box(-8,10,22,8,3,W,null))
    })
  }
  function bubble(x,y,v,k,rot,n){
    if (v<.01)return
    local(x,y,rot,pop(v),()=>{
      box(-46,-25,92,50,15,'#111114',W,2.5)
      shape([-22,24,-27,36,-7,24],K,W,2)
      for(let j=-1;j<2;j++)dot(12*j,0,3.3,W)
      if(k){dot(40,-21,13,R);text(String(n),40,-21,13)}
    })
  }
  function rain(t){
    for(const [x,y,f] of dust){const h=(y+t*320)%760
      paint(.22+f*.48,()=>line(x+(760-h)*.13-52,h,x+(760-h)*.13-54,h+15+12*f,W,1.1))}
  }
  function hills(t){
    for(let j=0;j<3;j++)paint(.23+.2*j,()=>{
      const pts=[]
      for(let x=-15;x<=560;x+=6)pts.push(x,570+56*j+44*sin(x*.012+j*2+t*.085)+14*cos(x*.034-j))
      shape(pts,null,W,1.5)
    })
  }
  function waves(t,y){
    for(let j=0;j<12;j++){
      const x=36+(j*177)%421
      paint(.6-j*.034,()=>q(x-58,y+j*12,x,y+j*12+8*sin(t+j),x+80,y+j*12,W,1.4))
    }
  }
  function moodShadows(x,y,u,t){
    const f=up(u,0,.22)*(1-up(u,.8,1)),pts=[]
    for(let j=0;j<300;j++){
      const p=j*.129+t*.46
      pts.push(x+cos(p*2.21)*78+31*sin(p*1.1),y+sin(p*1.66)*28+21*cos(p*2.13))
    }
    paint(f,()=>{
      shape(pts.slice(0,Math.max(4,Math.floor(300*up(u,0,.51))*2)),null,W,1.6)
      shape(pts.slice(100,220),null,R,2.7)
      line(x-86,y+63,x-97,y+81,R,3);line(x+74,y+68,x+82,y+87,R,3)
    })
  }
  function actor(o){
    const {t,u,a,prop,reverse,left,x,y,z,pace}=o
    const anxious=a==='worry',still=a==='peace'||a==='breathe'||a==='sleep',walk=['run','walk','climb'].includes(a)
    const carry=prop==='phone',put=a==='put',release=put?up(u,.15,.8):0
    const swing=(a==='run'?1.35:1)*sin(t*pace)
    const chest=a==='breathe'?sin(PI*sm(u)):0
    const nod=anxious?sin(t*8)*4+9:carry?11-12*release:a==='read'?13:still?-6*chest:0
    const bounce=3.6*sin(t*2.8)-chest*13+(walk?-8*Math.abs(swing):0)
    local(x,y,0,z,()=>{
      if(left)c.scale(-1,1)
      if(a==='sleep')c.rotate(-.19)
      for(const s of [-1,1]){
        const stride=walk?s*48*swing:0,step=walk?Math.max(0,s*cos(t*pace))*38:0
        q(0,194+bounce*.3,s*27+stride*.57+step,243,s*38+stride,304-step,W,7)
        local(s*38+stride,308-step,step*.004,1,()=>{oval(s*6,0,18,6,W);line(-11,2,10,2,K,1)})
      }
      q(0,68+bounce,-5,130+bounce,0,196+bounce*.3,W,8)
      const arm=(s,ex,ey,hx,hy)=>{
        const sy=92+bounce
        q(0,sy,ex*.59,ey-19,ex,ey,W,6)
        q(ex,ey,mix(ex,hx,.49),mix(ey,hy,.5)+4,hx,hy,W,6)
        oval(hx,hy,7,9,W)
      }
      const holder=['book','cup'].includes(prop)||a==='desk'
      let handX=52+(walk?swing*26:0),handY=182+bounce
      const upArm=['idea','shoot','fly','rainbow','show','friend','think','love','music','money'].includes(a)
      if(carry){
        handX=102+47*release;handY=117+66*release
      }else if(holder){handX=52;handY=147+bounce}
      else if(prop==='umbrella'||prop==='balloon'){handX=93;handY=94}
      else if(still){handX=68+38*chest;handY=174-72*chest}
      else if(upArm){handX=95;handY=85+12*sin(t*4)}
      if(put&&u>.78){const r=up(u,.78,1);handX=mix(handX,49,r);handY=mix(handY,184,r)}
      if(anxious)arm(-1,-96,97,-74,38+bounce)
      else if(still)arm(-1,-48,139,-handX,handY)
      else if(holder)arm(-1,-65,150,-52,handY)
      else arm(-1,-36+18*swing*(walk?1:0),126,-47+(walk?swing*38:0),181+bounce)
      arm(1,handX*.61,holdY(handY),handX,handY)
      function holdY(h){return Math.min(172,h*.39+90)}
      if(carry){
        if(put){
          line(109,196,199,196,W,3);line(121,197,121,266,W,2);line(188,197,188,266,W,2)
        }
        const angle=mix(.17,PI/2,release)+(a==='notify'?sin(42*t)*.043:0)
        phone(109+46*release,90+81*release,angle,t)
        if(release<.98)oval(handX-4,handY-9,7,10,W)
      }
      if(prop==='umbrella'){
        line(96,-183,96,105,W,4);arc(87,105,9,0,PI,W,3)
        c.beginPath();c.moveTo(-129,-128);c.bezierCurveTo(-86,-248,112,-251,185,-128)
        for(let j=0;j<4;j++)c.quadraticCurveTo(146-j*78,-151,107-j*78,-128)
        path(R,W,2);q(27,-216,73,-198,107,-128,K,2);q(27,-216,-11,-186,-49,-130,K,2)
      }
      if(prop==='balloon'){
        const bx=122+sin(t*2)*14,by=-155-(reverse?u*120:0)
        q(94,93,132,-22,bx,by+51,W,1.6);oval(bx,by,43,53,R);arc(bx,by-6,27,3.6,4.4,W,3)
      }
      // The scarf trails behind the shoulder and the face occludes the knot.
      const d=13*sin(4.3*t)+9*chest
      c.beginPath();c.moveTo(-18,82+bounce);c.bezierCurveTo(-51,79,-84,145+d,-148,108+d)
      c.lineTo(-134,125+d);c.lineTo(-151,135+d);c.bezierCurveTo(-73,164+d,-44,94,-9,98+bounce)
      path(R,K,1.5);box(-33,77+bounce,66,19,9,R,null)
      local(anxious?sin(9*t)*6:0,bounce+nod,carry?.12*(1-release):a==='think'?-.2:anxious?-.09:.038*sin(t*2),1,()=>{
        glow(0,0,129,'#fffbeb',.27);dot(0,0,78,W);ring(0,0,80,2.1,W)
        const blink=up(Math.abs(((t+.24)%2.36)-1.36),.012,.108)
        const looking=carry?19*(1-release):walk?14:0
        for(const s of [-1,1]){
          const xx=s*24+looking,yy=2+nod*.8
          if(still||blink<.1)q(xx-9,yy,xx,yy+8,xx+9,yy,K,2.7)
          else oval(xx,yy,5.6,(anxious?13:11)*blink,K)
          if(anxious)line(xx-s*7,yy-21,xx+s*8,yy-16,K,2.4)
          if(still||a==='love'||a==='friend')for(let j=0;j<3;j++)line(xx+s*16+j*3,yy+12,xx+s*14+j*3,yy+16,R,1.5)
        }
        if(anxious)q(-7,33,0,26,7,33,K,2)
        else if(a==='breathe'&&chest>.47)oval(0,25,4,6,K)
        else if(!carry&&a!=='think')q(-8,25,0,33,8,25,K,2.2)
      })
      if(prop==='book'){
        const lift=sin(PI*u)
        for(const s of [-1,1])shape([0,124,s*61,107,s*58,164,0,175,0,124],K,W,2.7)
        q(-52*cos(u*PI),109-lift*23,0,104,0,124,W,2)
        line(-8,129,-8,172,R,4);line(14,128,47,119,W,1);line(14,139,45,130,W,1)
      }
      if(prop==='cup'){
        box(-26,125,52,52,10,W,K);arc(26,148,14,-PI/2,PI/2,W,4);line(-24,161,24,161,R,6)
        for(let j=-1;j<2;j++)q(j*11,118,j*11+8*sin(t*3),108,j*11,94,W,1.7)
      }
      if(a==='desk'){
        line(-148,191,185,191,W,3);box(-57,106,124,79,7,K,W,3);dot(5,145,7,R)
        line(-69,185,83,185,W,5)
        for(const s of [-1,1])line(130*s,191,130*s,309,W,3)
      }
    })
  }
  function symbol(a,u,t,s){
    const k=up(u,.02,.34),spin=t*1.5
    if(a==='clock'){
      dot(0,0,52,K);ring(0,0,54,3,W)
      for(let j=0;j<12;j++)local(0,0,j*PI/6,1,()=>line(0,-37,0,-45,W,2))
      line(0,0,22,-20,W,4);line(0,0,40*sin(spin*2),-40*cos(spin*2),R,3)
    }else if(a==='think'){text('?',0,0,100);q(-26,58,0,48,28,54,R,4)}
    else if(a==='idea'){
      glow(0,0,114,'#fff9c6',.46);dot(0,-6,37,W);box(-14,24,28,18,4,W,null)
      q(-9,-6,0,-18,9,-6,K,3);line(0,-6,0,28,K,2)
      for(let j=0;j<9;j++)local(0,0,j*tau/9,1,()=>line(0,-49,0,-61-6*sin(t*7),R,3))
    }else if(a==='love'){
      const beat=1+.13*sin(t*7)**6
      local(0,0,0,beat,()=>{c.beginPath();c.moveTo(0,49);c.bezierCurveTo(-109,-15,-34,-72,0,-27)
        c.bezierCurveTo(34,-72,109,-15,0,49);path(R);q(-38,-12,-35,-31,-20,-28,W,3)})
    }else if(a==='music'){
      for(let j=0;j<4;j++)local(j*58-88,24*sin(j*3+t*3),.16,1,()=>{
        const col=j===2?R:W
        oval(0,0,11,7,col);line(10,0,10,-39,col,3);line(10,-39,25,-33,col,5)})
    }else if(a==='growth'){
      const y=50-100*sm(u)
      q(0,61,-11,y+15,0,y,'#eeeae2',4)
      oval(-22,y+16,21,9,W);oval(22,y+4,22,10,R);q(-42,64,0,56,42,64,W,3)
      star(3,y-28,14*up(u,.55,1))
    }else if(a==='chart'){
      for(let j=0;j<5;j++){
        const h=(s.reverse?5-j:j+1)*22*up(u,.06*j,.32+.06*j)
        box(-99+42*j,52-h,26,h,3,j===4?R:W,null)}
      line(-119,55,119,55,W,2)
    }else if(a==='money'){
      for(let j=0;j<5;j++){
        const p=up(u,.12*j,.12*j+.25)
        paint(p,()=>{const y=39-14*j-105*(1-p)
          box(-41,y,82,12,6,j===4?R:K,W,2);oval(0,y,40,7,j===4?R:K,W)})}
    }else if(a==='fork'){
      line(0,71,0,0,W,5)
      for(const d of [-1,1]){const col=d===(s.left?-1:1)?R:W
        shape([0,0,61*d,-51,61*d,-27],null,col,5);line(61*d,-51,37*d,-51,col,5)}
    }else if(a==='fly'){
      const x=-160+320*u,y=26-74*sin(u*PI)
      q(-180,65,x-105,-80,x,y,'#8b8883',1.6)
      local(x,y,u-.88,1,()=>{shape([-39,-16,48,1,-32,24,-17,4,-39,-16],W,W)
        line(-17,4,39,1,R,3)})
    }else if(a==='rainbow'){
      for(let j=0;j<5;j++)arc(0,55,120-12*j,PI,PI+PI*k,j===0?R:W,5)
    }
  }
  const drawSet=illustrator({c,line,q,shape,box,oval,dot,ring,paint,local,glow,star,arc,actor,phone,symbol,rain})
  function subtitle(s,t){
    const alpha=up(t-s.start,0,.075)*(1-up(t,s.end-.10,s.end))
    const grad=c.createLinearGradient(0,726,0,843)
    grad.addColorStop(0,'rgba(10,10,12,0)');grad.addColorStop(.73,'rgba(10,10,12,.99)');grad.addColorStop(1,'#0a0a0c')
    c.fillStyle=grad;c.fillRect(0,726,540,234)
    paint(alpha,()=>text(s.text,270,820+(1-alpha)*4,29,466))
  }
  function camera(cam){
    c.translate(270+cam.dx,419+cam.dy);c.scale(cam.z,cam.z);c.translate(-270,-419)
  }
  return (plan,t)=>{
    const s=at(plan,t),{action:a,i,u,sky,prop}=s
    const cam=lens(s,u)
    if(a in photo){
      classic??=painter(canvas,create)
      const legacy={...plan,cues:plan.cues.map(v=>({...v,action:photo[v.action]||'show'}))}
      c.save();c.scale(scale,scale);c.save()
      camera({z:1+(cam.z-1)*.43,dx:cam.dx*.45,dy:cam.dy*.42})
      c.scale(.5,.5);classic(legacy,t,{hideSubtitle:true})
      c.restore();subtitle(s,t);c.restore();return
    }
    c.save();c.scale(scale,scale);c.lineJoin='round';c.lineCap='round'
    c.drawImage(paper,0,0);glow(270,425,380,'#6e6f76',.09)
    c.save()
    camera(cam)
    const complex=s.setting==='room'||s.setting==='coast'
    const p=sm(u),zen=a==='peace',hike=a==='climb'
    const moving=['run','walk','climb'].includes(a)
    const level=zen?up(u,0,.55):0
    for(const [x,y,r,j] of dust){
      paint((.17+.18*sin(t+j)+level*.25)*r,()=>dot(x,y+6*cos(t*.7+j),r+.36))
      if(r>.94)star(x,y,5+3*sin(4*t+j))
    }
    if(!complex&&sky==='rain')rain(t)
    if(!complex&&sky==='snow')for(const [x,y,r,j] of dust){
      const sy=(y+65*t*(1+r))%766
      paint(.6+r*.35,()=>dot(x+17*sin(t+j),sy,1+r*3,W))
    }
    if(!complex&&(sky==='hill'||hike||zen||sky==='dawn'||sky==='clear'&&moving))hills(t)
    if(sky==='city'&&!s.setting){
      for(let j=0;j<14;j++){
        const y=520-145*(.5+.5*sin(j*19))
        box(j*42-20,y,42,185,0,K,'#56565c',1.2)
        for(let n=0;n<4;n++)line(j*42-7,y+14+18*n,j*42+4,y+14+18*n,n%2?W:'#777',1.5)
      }
    }
    if(!complex&&(sky==='night'||zen||sky==='dawn'||a==='sunrise'||s.light==='night'||a==='stars'||a==='establish')){
      const day=a==='sunrise'||s.light==='dawn'||s.light==='dusk'||a==='establish'&&s.light==='day'
      const x=day?365:405,y=day?304-149*(s.reverse?1-u:u):190
      paint(zen?level:1,()=>{
        glow(x,y,126,'#fff8e1',.17);dot(x,y,day?52:33,W)
        if(!day)dot(x+13,y-9,31,'#111116')
        for(let j=0;j<4;j++)star(x-115-j*50,110+43*sin(j*3.5),6+4*cos(t*2+j))
      })
    }
    if(zen&&!complex)waves(t,632)
    if(drawSet(s,t,cam)){
      c.restore();subtitle(s,t);c.restore();return
    }
    const z=zen?mix(.91,.68,p):a==='friend'?.77:a==='worry'?.94+.06*sin(u*PI):a==='breathe'?.91+.07*sin(u*PI):.96
    const x=moving?mix(150,386,s.left?1-p:p):a==='friend'?154:270-(prop==='phone'?28:0)+(s.take%2?31:0)
    const y=zen?mix(382,480,p):hike?499-175*p:a==='rain'?401:a==='worry'?354:376
    if(hike)line(40,891,471,550,W,2)
    else if(!zen)q(72,701,245,694,472,699,'#78787d',1.4)
    if(a==='breathe'||zen){
      for(let n=0;n<3;n++){
        const v=zen?u:sin(PI*p)
        paint((zen?.24*(1-u):.42)*(1-n*.19),()=>ring(x,y+62*z,(125+n*32+56*v)*z,1.5,n===0?R:W))
      }
    }
    if((a==='notify'||a==='worry'||a==='put')&&prop==='phone'){
      const spots=[[384,297],[110,240],[382,160],[85,450],[447,490],[243,106],[125,600],[420,625]]
      spots.forEach(([bx,by],j)=>{
        const start=j*.088, k=a==='notify'?up(u,start,start+.22):a==='put'?1-up(u,j*.036,j*.036+.43):1
        const d=a==='worry'?sin(t*15+j)*6:4*sin(t*3+j)
        const bx2=mix(x+119,bx,pop(k)),by2=mix(y+63,by,pop(k))
        paint(k*(a==='worry'?.51:1),()=>bubble(bx2+d,by2+d,k,j%3!==0,(j%3-1)*.13+d*.012,j+1))
      })
    }
    if(a==='worry'){
      moodShadows(x,200,u,t)
      if(s.items.includes('clock'))local(109,213,0,.7,()=>symbol('clock',u,t,s))
      if(s.items.includes('screen'))local(393,605,0,.79,()=>{
        box(-58,-59,122,75,6,K,W,3);line(-67,19,69,19,W,4)
        for(let k=0;k<4;k++)line(-42,k*11-44,29-k*8,k*11-44,k===2?R:W,2)
      })
    }
    if(a==='friend')actor({t:t+.28,u,a,prop:'',x:387,y:435,z,left:true,pace:6})
    const pace=(s.slow?.65:1)*(a==='run'?12:7)
    actor({t,u,a,prop,reverse:s.reverse,left:s.left,x,y,z,pace})
    local(270,185,0,pop(up(u,.02,.28)),()=>symbol(a,u,t,s))
    if(a==='car'){
      const cx=s.left?460-370*p:80+370*p
      local(cx,630,0,1,()=>{
        box(-108,-19,216,63,21,K,W,4)
        shape([-82,-18,-47,-75,34,-75,75,-18,-82,-18],K,W,4)
        line(-3,-71,-3,-19,W,3)
        for(const side of [-1,1]){dot(66*side,46,26,K);ring(66*side,46,24,4,W);dot(66*side,46,7,W)}
        box(-106,3,15,11,3,R,R);dot(97,10,6,W)
      })
    }
    if(a==='cat'||a==='dog'){
      const cat=a==='cat'
      local(410,630,0,1,()=>{
        q(21,50,75,54,60+18*sin(6*t),-21,W,7)
        oval(0,29,29,35,K,W,3)
        if(cat)shape([-32,-8,-29,-44,-6,-26,13,-26,30,-44,32,-5],W,W)
        else for(const j of [-1,1])oval(j*31,-1,11,28,R)
        oval(0,-2,34,29,W)
        for(const j of [-1,1]){
          oval(j*12,-6,3,6,K)
          if(cat)for(const n of [-1,1])line(j*21,6+n*3,j*45,5+n*7,W,1.3)
          oval(j*13,61,10,6,W)
        }
        dot(0,3,3,K);q(-5,10,0,16,5,10,K,1.8);line(-19,28,19,28,R,5)
      })
    }
    if(a==='ball'){
      const b=Math.abs(sin(t*5))
      local(354,665-90*b,t*2,1,()=>{dot(0,0,32,R);line(0,-32,0,32,K,2)
        for(const j of [-1,1])q(-25,j*19,0,j*2,25,j*19,K,1.8)})
    }
    if(a==='butterfly'){
      local(90+350*u,200+50*sin(t*3),-.21,1,()=>{
        for(const j of [-1,1]){
          const wing=9+14*Math.abs(sin(t*9))
          oval(j*wing,-12,wing,24,R);oval(j*wing*.73,17,wing*.72,14,W)
          line(0,-11,10*j,-31,W,1.4)
        }
        oval(0,0,4,19,K,W,1.5)
      })
    }
    if(a==='breathe'){
      const radius=28+14*sin(PI*p)
      ring(270,185,radius,2.4,W);dot(270,185,7+3*sin(PI*p),R)
      for(let j=0;j<4;j++)local(270,185,t*.46+j*PI/2,1,()=>line(0,-radius-13,0,-radius-24,W,2))
    }
    if(zen)for(let j=0;j<3;j++)local(100+33*j+u*38,206-19*j,0,1,()=>{
      q(-13,4*sin(t*3),-6,0,0,5,W,2);q(0,5,6,0,13,4*sin(t*3),W,2)})
    c.restore()
    subtitle(s,t)
    c.restore()
  }
}
