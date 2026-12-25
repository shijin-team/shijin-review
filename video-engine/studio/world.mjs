// Layered ink sets in 540 × 960 design coordinates. Frames depend only on shot and time.
const {sin,cos,PI}=Math, tau=PI*2
const W='#faf9f2',R='#ff4543',K='#101013',S='#787982'
const sat=x=>Math.max(0,Math.min(1,x))
const step=(u,a=0,b=1)=>{const p=sat((u-a)/(b-a));return p*p*(3-2*p)}
const noise=n=>{const x=sin(n*17.134+13)*31911;return x-Math.floor(x)}
export function illustrator(g){
  const {c,line,q,shape,box,oval,dot,ring,paint,local,glow,star,arc,actor,phone,symbol}=g
  const curve=(x,y,x1,y1,x2,y2,u,v,col=W,w=2)=>{
    c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x1,y1,x2,y2,u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()
  }
  function hatch(x,y,width,n,angle=0){
    local(x,y,angle,1,()=>{for(let j=0;j<n;j++){
      const k=noise(j+2)*width-width/2
      paint(.19+.38*noise(j+6),()=>line(k,noise(j)*11,k+5+noise(j+3)*13,noise(j)*11-2,W,1.2))
    }})
  }
  function gull(x,y,r,t,tilt=0,detail=false){
    local(x,y,tilt,r,()=>{
      const h=sin(t*5)*26-39
      // A pair of articulated wings, white primaries with inked tips.
      for(const d of [-1,1])local(0,0,0,1,()=>{
        c.scale(d,1);c.beginPath();c.moveTo(-1,4)
        c.bezierCurveTo(21,h*.69,55,h*1.44,113,h+7)
        c.quadraticCurveTo(86,h*.87,67,h*.68)
        c.quadraticCurveTo(43,h*.75,6,12);c.closePath();c.fillStyle=W;c.fill()
        if(detail){
          q(4,3,48,h*1.22,91,h*.99,K,1.5)
          for(let j=0;j<4;j++)line(65+j*5,h*.78,82+j*6,h*.75+2,K,1.3)
        }
      })
      if(detail){
        oval(2,7,17,8,W);dot(15,1,8,W);dot(17,0,1.7,K)
        shape([21,0,33,5,21,5],R,null);shape([-9,8,-31,18,-12,13],W,null)
      }
    })
  }
  function flare(x,y,r,t){
    glow(x,y,r*2.8,'#fff5db',.25);glow(x,y,r*1.46,'#fff7e0',.36)
    dot(x,y,r,W);ring(x,y,r+3,1.2,W)
    for(let j=0;j<52;j++)local(x,y,j*tau/52+.037*t,1,()=>{
      paint(.25+.6*noise(j),()=>line(0,-r-9,0,-r-14-noise(j+3)*r*.28,W,j%5?1:2))
    })
  }
  function beacon(x,y,z,t){
    local(x,y,0,z,()=>{
      const k=sin(t*1.4)*.18
      paint(.09,()=>shape([0,-110,-235,-120-235*k,-243,-61-235*k],W,null))
      shape([-20,0,-11,-99,10,-99,21,0,-20,0],K,W,2)
      shape([-16,-54,-14,-75,15,-64,17,-43],R,null)
      for(let j=0;j<4;j++)line(-15,-17-j*6,-4,-20-j*6,S,1)
      box(-14,-121,28,23,1,K,W,2);line(-22,-98,22,-98,W,3)
      shape([-19,-122,0,-139,20,-122,-19,-122],R,W,1.5)
      line(0,-138,0,-151,W,2);glow(-3,-110,31,'#ffdfbe',.7);dot(-3,-110,6,W)
      for(let j=0;j<5;j++)line(-22+j*11,-98,-22+j*11,-105,W,1.3)
      line(-22,-105,22,-105,W,1.4);box(-5,-18,10,18,4,K,W,1)
    })
  }
  function coast(s,t,u,cam){
    const a=s.action,p=step(u),detailed=s.mode!=='simple'
    const low=a==='walk'||a==='run'||a==='cycle'||a==='camera'
    const rise=a==='sunrise',birds=a==='gull',snap=a==='snap',night=s.light==='night'
    const horizon=low?450:birds?392:rise?494:snap?455:473
    const sx=(rise?269:birds?97:snap?332:a==='camera'?427:low?388:159)-cam.dx*.49
    const sy=night?209:rise?horizon+29-183*(s.reverse?1-p:p):birds?380:low?(a==='camera'?208:454):snap?341:546-56*p
    const radius=rise?99:snap?66:a==='camera'?37:low?48:birds?39:82
    if(night){glow(sx,sy,124,'#fff4d8',.2);dot(sx,sy,46,W);dot(sx+18,sy-12,42,K)}
    else if(!s.weather)flare(sx,sy,radius,t)
    if(detailed){
      for(let j=0;j<11;j++){
        const x=noise(j)*630-52+t*(j%2?1.5:-1.5),y=201+noise(j+4)*175
        paint(.35,()=>{q(x,y,x+25,y-3,x+70,y,W,1);line(x+42,y+5,x+87,y+5,W,1)})
      }
      if(!birds&&a!=='camera')for(let i=0;i<3;i++)gull(105+i*51+19*p,222+24*sin(i*4)+11*cos(t+i),.13+.04*i,t*.7+i,.15*sin(i+t))
    }
    const bx=(snap?185:rise?82:438)-cam.dx*.51
    if(!birds&&detailed&&a!=='camera')beacon(bx,horizon-12,rise?.52:snap?.86:.87,t)
    shape([bx-94,horizon,bx-51,horizon-10,bx-39,horizon-18,bx-11,horizon-21,bx+48,horizon-13,bx+55,horizon-7,bx+97,horizon],K,W,1.4)
    box(-120,horizon,800,510,0,'#101115',null)
    line(-70,horizon,610,horizon,W,1.7)
    glow(sx,horizon,170,'#ffe4ce',night?.045:.12)
    for(let j=0;j<(detailed?110:40);j++){
      const d=noise(j*3+4),y=horizon+3+223*d*d
      const x=sx+(noise(j+13)-.5)*(radius*1.7+19*d)+sin(t*1.6+j)*10
      const length=3+noise(j*2+2)*39*(1-.4*d)
      paint((.43+.4*sin(2*t+j))*(1-d*.53),()=>line(x-length/2,y,x+length/2,y-1,W,1.35))
    }
    for(let n=0;n<14;n++){
      const pts=[],height=birds?11+n*1.26:n*.6+3
      for(let x=-70;x<640;x+=5){
        const f=x*.026+t*1.9+n*3.2
        pts.push(x,horizon+16+n*18+height*(sin(f)+.31*sin(f*2+n))+.012*x)
      }
      paint(.18+.028*n,()=>shape(pts,null,W,n%3?1.25:2.3))
      for(let j=0;j<3;j++){
        const i=2*Math.floor(20+105*noise(n*3+j))
        paint(.39,()=>line(pts[i],pts[i+1]+6,pts[i]+16,pts[i+1]+7,W,1))
      }
    }
    if(low){
      c.beginPath();c.moveTo(-120,630);c.bezierCurveTo(118,694,357,520,665,622)
      c.lineTo(665,950);c.lineTo(-120,950);c.closePath();c.fillStyle=K;c.fill();c.strokeStyle=W;c.lineWidth=2.4;c.stroke()
      curve(-120,619,118,683,357,509,665,611,W,1.2)
      for(let j=0;j<18;j++)hatch(27+j*31-75*p,668+noise(j)*63,50,4)
    }else if(birds){
      for(let n=0;n<4;n++){
        const x=82+n*159-48*p,y=485+n*46
        curve(x-160,y+72,x-22,y+68,x-82,y-18,x,y,W,3)
        curve(x,y,x-43,y+12,x-7,y+43,x+65,y+61,W,2.3)
        for(let j=0;j<15;j++)dot(x-66+noise(7*j)*79,y+12-j*2+sin(j+t*3)*9,noise(j)*2+.5,W)
      }
    }
    if(detailed&&!birds&&!rise&&!snap&&a!=='camera'){
      for(let j=0;j<32;j++){
        const x=(j%2?524:13)+noise(j)*91-46+cam.dx*.55,h=noise(j+3)*145+50
        const top=x+(j%2?-1:1)*noise(j+2)*54+11*sin(t*1.7+j)
        paint(.58,()=>{q(x,790,x,778-h*.69,top,780-h,W,1.4);if(j%3===0)local(top,778-h,(top-x)*.013,1,()=>oval(0,0,2,11,W))})
      }
    }
    if(birds){
      for(let j=0;j<4;j++)gull(51+j*114+82*p,182+49*cos(j),.16+j*.027,t+j,.26)
      const x=s.left?416-290*p:124+290*p,y=274+160*sin(PI*p)
      const angle=(s.left?-1:1)*.56*cos(PI*p)
      if(detailed)paint(.65,()=>{q(x-192,y-75,x-104,y-11,x-54,y-3,R,2);q(x-132,y-36,x-89,y-7,x-67,y-9,W,1.4)})
      local(x,y,0,.88+.48*sin(PI*p),()=>{if(s.left)c.scale(-1,1);gull(0,0,1,t,angle,true)})
      const spray=step(p,.32,.56)*(1-step(p,.56,.85))
      paint(spray,()=>{for(let j=0;j<16;j++)line(243+j*4,469,226+j*6,468-noise(j)*39*spray,W,1.5)})
    }
  }
  function city(t,offset){
    for(let n=0;n<2;n++)for(let j=-4;j<19;j++){
      const x=j*39-offset*(n+1),y=315+noise(j+n*40)*162+n*66
      const col=n?'#7a7a80':'#44454e'
      box(x,y,42,665-y,1,n?K:'#17181c',col,1.3)
      if(j%3===0){line(x+16,y,x+16,y-43,col);dot(x+16,y-43,2,R)}
      for(let k=0;k<20;k++)if(noise(j*11+k)>.44)line(x+7+k%3*11,y+12+Math.floor(k/3)*15,x+11+k%3*11,y+12+Math.floor(k/3)*15,k%4?col:W,2)
    }
    box(-100,637,780,210,0,K,null)
    for(let j=-3;j<11;j++)line(j*78-offset*3,690,j*78+49-offset*3,690,S,2)
    line(-100,639,660,639,W,2)
  }
  function grove(t,shift){
    for(let j=-2;j<=13;j++){
      const x=j*57+shift,y=550+noise(j)*63
      paint(.32+.13*(j%3),()=>{
        line(x,y-15,x,y+111,W,3)
        for(let k=0;k<4;k++)shape([x-25-k*6,y+k*26,x,y-65+k*21,x+25+k*6,y+k*26],K,W,1.4)
      })
    }
    for(let j=0;j<34;j++){
      const x=noise(j)*566,y=(j*25+t*36)%680
      local(x+11*sin(j+t),y,t+j,1,()=>oval(0,0,1.8,5,j%5?W:R))
    }
  }
  function dog(x,y,z,t,walking=true){
    const phase=t*9.4,b=walking?3*Math.cos(phase*2):0
    local(x,y,0,z,()=>{
      for(const side of [-1,1])for(const d of [-1,1]){
        const h=walking?Math.max(0,d*side*cos(phase))*11:0
        const f=side*25+(walking?d*side*sin(phase)*15:0)+d*4
        q(side*24,-34+b,side*28,-12-h,f,-4-h,d>0?W:S,6);oval(f+4,-4-h,8,3,d>0?W:S)
      }
      q(-30,-42+b,-64,-45,-59+12*sin(t*8),-82,W,8)
      oval(0,-42+b,38,20,W,K,1.6)
      oval(-13,-48+b,12,8,K);oval(-25,-46+b,5,6,K)
      local(30,-64+b,-.12+.14*sin(t*4),1,()=>{
        oval(-3,18,21,7,R);dot(0,-2,26,W);oval(23,4,18,11,W)
        oval(-20,2,10,22,K,W);dot(38,1,5,K);oval(11,-6,3.3,5,K)
        q(12,7,20,13,26,7,K,1.6);oval(24,14,3,5,R)
      })
    })
  }
  function cat(x,y,z,t){
    local(x,y,0,z,()=>{
      q(21,-8,73,6,73+16*sin(t*3),-41,W,6)
      oval(0,-22,43,20,K,W,2)
      shape([-57,-40,-55,-81,-32,-62,-15,-62,1,-80,3,-40],W,W,1)
      oval(-28,-43,32,26,W)
      for(const d of [-1,1]){
        q(-28+12*d-6,-44,-28+12*d,-38,-28+12*d+6,-44,K,2.4)
        for(const k of [-1,1])line(-28+d*21,-33+3*k,-28+d*43,-34+9*k,S,1.4)
        oval(-19+d*14,-5,11,5,W)
      }
      dot(-28,-35,2.5,K);line(-47,-22,-9,-22,R,4)
    })
  }
  function hero(s,t,u,x,y,z){
    const a=s.action,items=s.items,has=k=>items.includes(k)
    const bike=a==='cycle',walk=['walk','run','cycle'].includes(a),camera=a==='camera',puppy=has('dog')
    const p=step(u),bounce=walk?Math.abs(sin(t*(a==='run'?10:6.1)))*-6:sin(t*2.8)*3
    const phase=t*(s.slow?4:a==='run'?10:6.1)
    local(x,y,0,z,()=>{
      if(s.left)c.scale(-1,1)
      paint(.5,()=>{oval(0,2,110,6,'#060607');hatch(-2,1,145,12)})
      if(bike){
        for(const xx of [-90,91]){
          ring(xx,-58,56,4,W);dot(xx,-58,6,W)
          for(let k=0;k<12;k++)local(xx,-58,k*PI/6+t*3,1,()=>line(0,0,0,53,S,1))
        }
        shape([-90,-58,-26,-144,60,-146,0,-58,-90,-58],null,R,5)
        shape([91,-58,51,-170,74,-178],null,W,5)
        line(-34,-168,0,-58,W,4);line(-47,-165,-16,-165,W,6)
      }
      const hip=bike?-24:0,hy=(bike?-166:-124)+bounce*.45
      for(const k of [-1,1]){
        const fx=bike?28*k*sin(phase):walk?47*k*sin(phase):k*36
        const fy=bike?-58+28*k*cos(phase):walk?-7-30*Math.max(0,k*cos(phase)):-7
        // Equal upper and lower segments meet at a solved knee.
        const dx=fx-hip,dy=fy-hy,bend=Math.sqrt(Math.max(0,64*64-(dx*dx+dy*dy)/4))/Math.hypot(dx,dy)
        const kneeX=hip+dx/2+dy*bend*(walk?1:k*.37),kneeY=hy+dy/2-dx*bend*(walk?1:k*.37)
        shape([hip,hy,kneeX,kneeY,fx,fy],null,W,7)
        oval(fx+6,fy,17,6,W);line(fx-5,fy+2,fx+17,fy+2,K,1.6)
      }
      const nx=bike?12:walk?9:0,ny=hy-114+bounce*.55,faceY=ny-83
      q(hip,hy,hip-7,hy-52,nx,ny,W,9)
      if(has('bag'))box(-52,ny+13,40,85,12,K,W,3)
      const reach=step(u,.12,.8),camX=63-31*reach,camY=ny+72-151*reach
      const ball=has('balloon'),umbrella=has('umbrella')
      const hx=camera?camX+58:bike?73:umbrella||ball||puppy?92:59-31*sin(phase)
      const hand=camera?camY:bike?-175:umbrella||ball?ny+38:ny+88
      if(umbrella){
        line(92,hand,92,faceY-146,W,4)
        c.beginPath();c.moveTo(-133,faceY-115);c.bezierCurveTo(-92,faceY-228,104,faceY-230,167,faceY-115)
        for(let j=0;j<4;j++)c.quadraticCurveTo(130-j*75,faceY-139,92-j*75,faceY-115)
        c.fillStyle=R;c.fill();c.strokeStyle=W;c.lineWidth=2;c.stroke()
        for(const k of [-1,1])q(12,faceY-201,12+k*58,faceY-185,12+k*74,faceY-119,K,2)
      }
      if(ball){const bx=139+11*cos(t*3);q(hx,hand,bx+16,faceY,bx,faceY-77,W);oval(bx,faceY-123,40,51,R);arc(bx,faceY-127,29,3.5,4.5,W,3)}
      if(puppy){
        if(has('leash'))q(hx,hand,175,-87,237,-49,R,3.8)
        dog(208,-2,1.08,t,walk)
      }
      function arm(ex,ey,ax,ay){
        shape([nx,ny+17,ex,ey,ax,ay],null,W,6.6);oval(ax,ay,8,10,W,K,1)
      }
      if(!camera){
        arm(-37+14*sin(phase),ny+71,bike?62:-48+36*sin(phase),bike?-174:ny+119)
        arm(47,ny+80,hx,hand)
      }
      const flutter=sin(t*5)*11
      c.beginPath();c.moveTo(nx-12,ny);c.bezierCurveTo(-69,ny-4,-82,ny+71,-161,ny+30+flutter)
      c.lineTo(-144,ny+52+flutter);c.lineTo(-162,ny+60+flutter);c.bezierCurveTo(-73,ny+84,-43,ny+17,nx,ny+16)
      c.fillStyle=R;c.fill();q(-35,ny+16,-90,ny+50,-124,ny+48+flutter,W,1.3)
      box(nx-32,ny,66,19,10,R,null)
      local(nx,faceY,camera?-.09*reach:.04*sin(t*3),1,()=>{
        glow(0,0,143,'#fff6eb',.29);dot(0,0,80,W);ring(0,0,82,2,W)
        const blink=step(Math.abs(((t+.37)%2.47)-1.2),.01,.104)
        for(const k of [-1,1]){
          const e=17+k*23
          if(blink>.1)oval(e,2,5.5,12*blink,K)
          else q(e-7,1,e,7,e+7,1,K,2.4)
          for(let j=0;j<3;j++)line(e+13*k+j*3,14,e+10*k+j*3,19,R,1.3)
        }
        q(8,25,17,32,26,24,K,2.5)
        if(has('headset')){arc(0,0,87,PI,tau,W,4);for(const k of [-1,1])box(k*78-10,-9,19,43,8,R,K)}
      })
      if(camera){
        arm(-52,ny+60-41*reach,camX-53,camY+15)
        arm(92,ny+63-62*reach,hx,hand)
        local(camX,camY,.14*(1-reach),1,()=>{
          box(-59,-32,122,72,10,K,W,3);box(-22,-46,48,15,5,K,W,2)
          box(-50,-38,15,6,2,R,null);box(36,-20,15,10,2,W,null)
          dot(0,4,32,K);ring(0,4,31,3,W);ring(0,4,24,2,S);dot(0,4,17,'#37373e');dot(-6,-1,5,W)
          oval(-59,8,7,14,W);oval(61,9,7,14,W)
          if(reach>.85)star(42,-16,14+6*sin(t*8),R)
        })
      }
    })
  }
  function viewfinder(u){
    const p=step(u,0,.35),shutter=step(u,.45,.5)*(1-step(u,.5,.68))
    paint(p,()=>{
      for(const sx of [-1,1])for(const sy of [-1,1]){
        const x=270+sx*(161-23*p),y=410+sy*(200-24*p)
        shape([x-41*sx,y,x,y,x,y-41*sy],null,W,4)
        const xx=270+sx*48,yy=410+sy*48
        shape([xx-15*sx,yy,xx,yy,xx,yy-15*sy],null,R,2.8)
      }
      dot(270,410,3,R)
    })
    paint(shutter*.86,()=>box(-100,-100,800,1060,0,W,null))
  }
  function room(s,t,u){
    const night=s.light==='night',raining=s.weather==='rain',snow=s.weather==='snow'
    const has=k=>s.items.includes(k),a=s.action,wide=a==='establish'||a==='cat'
    const left=s.take%2?125:57,top=wide?181:156,w=wide?365:347,h=wide?350:277
    const sill=top+h
    box(left-7,top-6,w+14,h+12,12,'#18191e',S,1.6)
    paint(1,()=>{
      c.beginPath();c.rect(left,top,w,h);c.clip()
      if(night||!s.weather){
        glow(left+w*.72,top+72,107,'#fff5df',.26)
        dot(left+w*.72,top+72,34,W);if(night)dot(left+w*.72+13,top+59,31,'#23232a')
      }
      for(let i=0;i<12;i++){
        const x=left+33*i,sy=sill-35-noise(i*1.2)*77
        box(x,sy,33,130,0,K,S,1)
        for(let j=0;j<6;j++)line(x+7+j%2*13,sy+12+13*Math.floor(j/2),x+13+j%2*13,sy+12+13*Math.floor(j/2),j%3?S:W,1.5)
      }
      if(snow||raining)for(let i=0;i<88;i++){
        const x=left+w*noise(i),y=top+((i*31+t*(snow?55:310))%h)
        paint(.4+noise(i)*.56,()=>snow?dot(x+5*sin(t+i),y,2,W):line(x,y,x-4,y+14,W,1.5))
      }
      if(raining)for(let j=0;j<12;j++){
        const x=left+w*noise(j+4),y=top+((noise(j)*h+t*11)%h)
        q(x-1,y-27,x+2,y-9,x,y,'#93939a',1.2);oval(x,y,2.4,4,W)
      }
    })
    for(const f of [0,.5,1])line(left+w*f,top,left+w*f,sill,W,3)
    line(left,top+h*.32,left+w,top+h*.32,W,2.5)
    line(left,top,left+w,top,W,3);line(left-20,sill,left+w+20,sill,W,4)
    if(has('cat'))cat(left+w*.72,sill-3,wide?1.43:.93,t)
    if(has('plant')||wide){
      const x=left+61
      shape([x-20,sill-40,x+20,sill-40,x+13,sill,x-13,sill,x-20,sill-40],K,W,2)
      for(let i=-2;i<=2;i++)local(x,sill-42,i*.47+.04*sin(t+i),1,()=>{
        line(0,0,0,-52,W,2);oval(0,-47,9,23,i===1?R:W);line(0,-36,0,-59,K,1)
      })
    }
    if(wide){hatch(281,sill+12,311,25);return}
    const cx=s.take%2?220:296
    if(!['put','notify','worry','peace','breathe','sleep'].includes(a)){
      const study=has('book')||has('pen')||has('screen')
      const figure=study||a!=='coffee'
      if(figure)actor({x:cx,y:418,z:.94,t,u,a:has('book')?'read':'deskPose',pace:5,prop:'',left:false})
      box(-100,616,760,175,0,K,null)
      line(-31,616,571,616,W,3);hatch(270,632,415,32)
      const side=cx>270?-1:1
      if(has('lamp')||study){
        const l=cx+side*164
        shape([l,611,l+9*side,481,l-31*side,445],null,W,4)
        dot(l+9*side,481,6,R)
        local(l-34*side,444,side*.65,1,()=>{
          glow(0,37,85,'#fff6d2',.34);dot(0,17,10,W)
          shape([-22,20,-10,-13,10,-13,22,20,-22,20],K,W,2.6)
        })
        line(l-28,613,l+28,613,W,4)
      }
      if(has('screen')){
        box(cx-83,504,166,105,7,K,W,3);line(cx-97,610,cx+97,610,W,6)
        if(/剪辑|视频/.test(s.hint||s.text)){
          for(let i=0;i<6;i++)box(cx-68+22*i,523,18,31,1,i===3?R:S,null)
          for(let j=0;j<36;j++)line(cx-68+j*3.8,577,cx-68+j*3.8,577+sin(j*1.47)*11,W,2)
          line(cx-66+u*130,513,cx-66+u*130,595,R,2)
        }else for(let j=0;j<5;j++)line(cx-55,529+13*j,cx-45+noise(j+4)*95*step(u,.07*j,.07*j+.25),529+13*j,j===3?R:W,2)
      }
      if(has('book')||has('pen')){
        const z=has('screen')?.58:1,dx=has('screen')?cx+side*105:cx
        local(dx,609,0,z,()=>{
          for(const d of [-1,1]){
            shape([0,1,92*d,-12,88*d,-77,0,-59,0,1],K,W,3)
            for(let j=0;j<4;j++)line(d*12,-49+j*11,d*(72-j%2*26),-60+j*11,S,1.6)
            oval(d*88,-30,8,14,W)
          }
          line(-9,-56,-9,4,R,4)
          if(has('pen')){const x=14+50*step(u),y=-26+sin(u*54)*2
            line(12,-24,x,y,R,3);line(x,y,x+43,y-85,W,7);line(x,y,x+6,y-12,R,5)
            oval(x+19,y-31,12,9,W)
          }else{
            const p=step(u,.11,.86),x=84*cos(PI*p)
            shape([0,-59,x,-77-36*sin(p*PI),x,-14-28*sin(p*PI),0,1],W,W,1.5)
            for(let j=0;j<3;j++)line(x*.19,-52+j*10,x*.82,-62-29*sin(p*PI)+j*10,K,1.2)
          }
        })
      }
      if(has('cup'))local(study?cx-132*side:270,612,0,study?.72:1.88,()=>{
        oval(0,1,56,6,K,W,2);arc(33,-31,18,-PI/2,PI/2,W,4)
        box(-36,-64,72,61,12,W,K,2);oval(0,-61,34,8,K,W,2)
        line(-32,-22,32,-22,R,6)
        for(let j=-1;j<=1;j++)curve(14*j,-76,14*j+17*sin(3*t),-97,14*j-28*cos(j+t),-105,14*j,-133-9*sin(t+j),W,2)
      })
      if(has('clock'))local(429,241,0,.6,()=>symbol('clock',u,t,s))
      if(has('food')){oval(249,643,90,21,K,W,3);oval(241,639,40,14,W);oval(242,636,16,9,R)}
    }
  }
  function objects(s,t,u){
    const a=s.action,p=step(u)
    if(a==='boat')local(125+255*p,557+sin(t*3)*5,.08*sin(t*3),1.16,()=>{
      shape([-72,0,72,0,45,27,-49,27,-72,0],K,W,3);line(-2,0,-2,-159,W,4)
      shape([-8,-141,-8,-14,-77,-14],W,W);shape([8,-121,8,-14,59,-14],R,R)
      hatch(0,42,161,22)
    })
    if(a==='train')local(s.left?600-460*p:-60+460*p,624,0,1,()=>{
      if(s.left)c.scale(-1,1)
      box(-620,-163,762,155,45,K,W,3);line(-617,-46,129,-46,R,6)
      for(let j=-7;j<=1;j++)box(74*j,-134,52,58,8,'#edece3',W,2)
      for(let j=0;j<6;j++){dot(81-j*103,-5,14,K);ring(81-j*103,-5,12,3,W)}
      dot(134,-30,6,W);glow(132,-30,46,'#fff6d6',.45)
    })
    if(a==='target'){
      local(277,263,0,1,()=>{
        for(let j=0;j<4;j++)ring(0,0,89-20*j,4,j%2?W:R)
        dot(0,0,12,R);const d=1-step(u,.07,.58)
        local(-172*d,112*d,-.56,1,()=>{line(-134,0,0,0,W,5);shape([-22,-9,0,0,-22,9],R,W,2)
          for(let j=0;j<4;j++)shape([-139+j*8,-10,-126+j*8,0,-139+j*8,10],null,W,2)})
      })
    }else if(a==='mail')local(270,253,0,1,()=>{
      box(-94,-38,188,116,6,K,W,3);box(-73,-16-99*p,146,101,4,W,W)
      for(let j=0;j<4;j++)line(-56,-99*p+j*14,28+noise(j)*31,-99*p+j*14,K,2)
      shape([-94,-38,0,33,94,-38,94,78,-94,78,-94,-38],K,W,3);dot(0,34,12,R)
    })
    else if(a==='sand')local(270,233,0,1,()=>{
      shape([-58,-82,58,-82,-58,82,58,82,-58,-82],K,W,3)
      line(-69,-85,69,-85,W,5);line(-69,85,69,85,W,5)
      shape([-45*(1-p),-66*(1-p),45*(1-p),-66*(1-p),0,0],R,null)
      line(0,0,0,76,R,2);shape([-51,76,0,76-45*p,51,76],W,null)
    })
    else if(a==='steps'){
      for(let i=0;i<8;i++){const x=20+i*65,y=710-45*i;shape([x,y,x+65,y,x+65,y-45],null,W,2.8)}
      actor({x:51+65*Math.floor(u*6)+65*(u*6%1),y:710-45*6*u-177,z:.56,t,u,a:'walk',pace:8,prop:''})
      star(481,338,20,R)
    }
  }
  function street(s,t,u){
    const x=s.left?95:424,signal=s.items.includes('signals')
    line(x,288,x,642,W,4)
    if(signal){
      box(x-30,184,60,155,15,K,W,3)
      for(let j=0;j<3;j++){
        const on=(u<.49?0:u<.62?1:2)===j,k=j?W:R
        if(on)glow(x,214+47*j,60,j?'#fff9eb':R,.47)
        dot(x,214+47*j,16,on?k:'#46464a')
      }
      for(let i=-2;i<=2;i++)shape([260+37*i,644,279+37*i,644,274+68*i,708,242+68*i,708],S,null)
    }else{
      const side=s.left?1:-1,h=x+64*side
      q(x,325,x,228,h,243,W,4)
      box(h-27,233,54,15,6,K,W,2)
      const v=.3+.66*step(u,.1,.42)
      paint(v,()=>{glow(h,268,89,'#ffe7c9',.58);oval(h,250,12,6,W)
        paint(.065,()=>shape([h-19,251,h+19,251,h+122,645,h-122,645],W,null))})
      for(let j=0;j<19;j++)paint(.55,()=>dot(h+sin(t+j)*46,285+noise(4*j)*180+11*cos(j+t),1.3,W))
    }
  }
  function clouds(s,u){
    for(let j=0;j<4;j++){
      const x=[116,410,252,115][j]+(s.left?-1:1)*(u-.5)*(45+24*j)
      const y=[194,256,354,528][j]
      local(x,y,0,[.65,.76,1.36,.44][j],()=>{
        c.beginPath();c.moveTo(-113,22)
        c.bezierCurveTo(-131,-6,-96,-35,-73,-26)
        c.bezierCurveTo(-69,-97,19,-112,38,-46)
        c.bezierCurveTo(82,-72,110,-39,103,-17)
        c.bezierCurveTo(136,-14,143,26,110,30)
        c.lineTo(-95,30);c.quadraticCurveTo(-106,30,-113,22)
        c.fillStyle=j===2?'#202127':K;c.fill();c.strokeStyle=W;c.lineWidth=2.4;c.stroke()
        hatch(0,6,188,25)
        line(-68,39,70,39,S,1.4);line(-31,46,38,46,R,2)
      })
    }
    gull(352,499,.43,u*2,.26)
  }
  function detail(s,t,u){
    const p=step(u,.04,.9)
    if(s.action==='sleep'){
      local(285,552,0,1,()=>{
        box(-215,-106,21,240,9,K,W,3);box(-207,57,400,51,8,K,W,3)
        line(162,109,162,138,W,5);line(-236,140,214,140,S,2)
        local(-113,6,-.25,1,()=>box(-75,-34,150,71,17,K,W,3))
        local(-92,-38+3*sin(t*2),-.25,1,()=>{
          glow(0,0,113,'#fff8e1',.21);dot(0,0,65,W);ring(0,0,67,2,W)
          for(const d of [-1,1])q(d*20-8,4,d*20,11,d*20+8,4,K,2.7)
          q(-6,24,0,31,6,24,K,2)
        })
        c.beginPath();c.moveTo(-55,53);c.quadraticCurveTo(-34,-25,30,-13+4*sin(t*2))
        c.bezierCurveTo(89,-14,163,-19,183,53);c.closePath()
        c.fillStyle='#212126';c.fill();c.strokeStyle=W;c.lineWidth=3;c.stroke()
        q(-39,52,-8,-11,24,-10,R,8)
        for(let j=0;j<9;j++)line(38+j*15,17,25+j*15,35,S,1.2)
        for(let j=0;j<3;j++)star(-123+j*39,-144-28*sin(t+j),6+3*cos(t+j))
      })
    }else if(s.action==='battery'){
      local(270,281,0,1,()=>{
        box(-129,-65,242,130,19,K,W,4);box(114,-23,15,46,3,W,null)
        const level=s.reverse?1-p*.91:.09+.91*p
        for(let j=0;j<5;j++)paint(step(level,j/5,j/5+.09),()=>box(-112+j*42,-49,37,98,7,j===0?R:W,null))
        if(s.reverse)glow(-96,0,90,R,.21+.13*cos(t*7))
        else shape([-9,-37,-29,8,-6,8,-15,39,29,-7,5,-7,19,-37],K,R,3)
      })
      actor({t,u,x:225,y:457,z:.75,a:'notify',prop:'phone',pace:5})
    }else if(s.action==='tasks'){
      local(271,440,-.06,1,()=>{
        box(-150,-188,300,375,17,K,W,3);box(-58,-206,116,42,11,'#34353a',W,2)
        line(-28,-187,28,-187,R,5)
        for(let j=0;j<4;j++){
          const y=-104+74*j,d=step(u,.06+.19*j,.27+.19*j)
          box(-114,y-12,26,26,3,K,W,2)
          line(-56,y-4,100-j%2*42,y-4,W,4)
          line(-56,y+11,47,y+11,S,2)
          paint(d,()=>{
            shape([-113,y,-102,y+11,-80,y-18],null,R,5)
            line(-66,y+3,-66+d*180,y-3,R,3)
          })
        }
      })
    }else{
      const x=139*cos(p*PI),r=86*sin(p*PI)
      local(272,540,-.045,1.23,()=>{
        for(const side of [-1,1]){
          shape([0,-48,side*141,-88,side*144,90,0,124,0,-48],K,W,3)
          for(let j=0;j<9;j++)line(20*side,-38+j*17,(119-j%3*8)*side,-63+j*17,S,1.6)
          oval(150*side,56,19,32,W)
        }
        shape([0,-48,x,-88-r,x,88-r,0,124],W,W,2)
        for(let j=0;j<7;j++)line(x*.14,-39+j*18,x*.83,-65+j*18-r,K,1.4)
        line(-9,-43,-9,130,R,6)
      })
    }
  }
  return function drawSet(s,t,cam){
    const {u,action:a,setting,items,mode}=s,p=step(u)
    const move=['walk','run','cycle'].includes(a),sea=setting==='coast'
    if(a==='battery'){detail(s,t,u);return true}
    if(sea)coast(s,a==='snap'&&u>.52?t-(u-.52)*(s.end-s.start):t,u,cam)
    if(s.weather&&sea&&s.weather==='rain')g.rain(t)
    if(a==='camera'&&!sea)glow(299,331,206,'#fff4ef',.15)
    if(setting==='room'){
      if(['tasks','sleep'].includes(a)||a==='read'&&s.take%2===1&&!/咖啡|茶|猫|灯|电脑|笔|花/.test(s.hint||s.text)){
        room({...s,action:'establish'},t,u)
        detail(s,t,u);return true
      }
      room(s,t,u)
      if(['write','read','cat','establish','desk','coffee','food'].includes(a))return true
    }
    if(setting==='city'||a==='train')city(t,(s.left?-1:1)*(move?33:9)*p)
    if(setting==='grove')grove(t,cam.dx-22*p)
    if(items.includes('streetlight')||items.includes('signals'))street(s,t,u)
    if(a==='cloud'){clouds(s,u);return true}
    if(!sea&&a==='gull')gull(124+290*p,385+103*sin(PI*p),1.24,t,.28*cos(PI*p),true)
    if(a==='snap')viewfinder(u)
    if(['boat','train','steps','sand','mail','target'].includes(a))objects(s,t,u)
    if(['boat','train','steps','gull','snap'].includes(a))return true
    if(a==='establish'&&setting!=='plain'||a==='sea'||sea&&a==='sunrise')return true
    if(move||a==='camera'){
      const dir=s.left?-1:1,pack=items.includes('dog')
      const x=(a==='camera'?221:270)+dir*((p-.5)*(a==='run'?159:91)-(pack?78:0))
      const z=(a==='camera'?1.15:pack?.85:1)*(s.take%2?.87:1)
      if(!sea)line(-56,690,625,690,S,1.4)
      hero(s,t,u,x,a==='camera'?661:685,z)
      if(items.includes('notes'))local(271,163,0,.65,()=>symbol('music',u,t,s))
      if(items.includes('cat'))cat(x+dir*137,685,.9,t)
      if(items.includes('gull')&&sea)gull(146+170*p,184,.49,t)
      return true
    }
    if(a==='dog'){
      actor({x:204,y:406,t,u,z:.9,a:'friend',prop:'',pace:6})
      dog(382,684,1.4,t,false);return true
    }
    if(a==='growth'&&items.includes('flower')){
      const k=step(u,0,.68)
      line(300,633,300,633-255*k,W,5)
      local(300,633-255*k,t*.23,k+.001,()=>{
        for(let i=0;i<8;i++)local(0,0,i*PI/4,1,()=>oval(0,-45,18,40,W))
        dot(0,0,25,R)
      })
      for(const d of [-1,1])local(300+d*37,550,-d*.68,k+.001,()=>oval(0,0,46,15,W))
      line(120,636,432,636,W,3)
      return true
    }
    if(a==='worry'&&mode==='rich'){
      for(let k=0;k<31;k++){
        const angle=k*tau/31
        local(270,360,angle,1,()=>paint(.46,()=>line(0,320,0,274-38*p-22*noise(k),k%7?W:R,1.5)))
      }
    }
    if(a==='clock'||a==='money'||a==='chart'||a==='idea'||a==='fork'||a==='love'||a==='growth'||a==='music'||a==='fly'||a==='balloon'||a==='think'||a==='target'||a==='sand'||a==='mail'){
      const flip=s.take%2===1,side=flip?-1:1
      if(!['target','mail','sand'].includes(a))local(270+side*29,261,0,(a==='fly'?1:a==='clock'||a==='idea'?1.75:1.36)*(.84+.16*step(u,0,.3)),()=>symbol(a,u,t,s))
      actor({t,u,x:270-side*35,y:452,z:.76,prop:s.prop,pace:5,a,left:flip,reverse:s.reverse})
      if(a==='chart'&&items.includes('money'))local(410,621,0,.73,()=>symbol('money',u,t,s))
      if(a==='music'&&items.includes('headset')){
        arc(270-side*35,452,66,PI,tau,W,3)
        for(const k of [-1,1])box(270-side*35+k*60-8,446,16,32,6,R,K)
      }
      hatch(257,693,251,25);return true
    }
    return false
  }
}
