// 仅为明确的摆位或文字排版绘制示意，其他镜头沿用原画。
const directions=/[左右][上下]角/gu
const object=/二维码|条形码|价格标签|水印|徽标|标志|logo|头像|按钮|图标|角标|贴纸|字幕|页码|标签/iu
const obstacle=/落款|签名|署名|印章|商标|标志|徽标|Logo|按钮|页码|标题|头像|水印/iu
function typeAction(text){
  if(/一页.{0,5}(?:拆|分).{0,3}[两二2]页/u.test(text))return '拆成两页'
  if(/(?:文字|文本|长句|句子|正文|段落|行文).{0,5}(?:换行|分行|[两二2]行)/u.test(text))return '长句分行'
  if(/(?:放大|调大|增大|加大).{0,2}(?:字号|字体|正文|文字|字形)|(?:字号|字体|正文|文字|字形).{0,3}(?:调大|放大|增大|加大)/u.test(text))return '放大字号'
}
function typography(rows,cues,first,last,text,hint){
  if(!/小字|字号|字体|正文|文字|投影|课件|幻灯片|PPT|分页|分行|换行|长句|两页/iu.test(hint))return false
  const sampleString=cues.map(c=>c.text).join('').match(/^[^。！!？?]{4,21}[？?]/u)?.[0]??'这是一段示例文字，用于比较排版。'
  const n=sampleString.search(/[，,：:]/u)+1
  const cut=n>=4&&n<=11&&sampleString.length-n<=11?n:Math.ceil(sampleString.length/2)
  const sample=[sampleString.slice(0,cut),sampleString.slice(cut)]
  const condition=text.match(/^(?:如果|若|假如|当|要是)[^，。,；]{1,22}(?=[，,；])/u)?.[0]??''
  const question=/[?？]/.test(text)
  const where=question
    ?(/看不清|字太小|看清楚|小字/.test(text)&&/投影|字|屏幕|课件|正文/.test(text)?'检查可读性':null)
    :typeAction(text)
  if(!where)return false
  const desc={type:'text',subject:'文字排版',where,sample,first,last,condition}
  for(let j=first;j<=last;j++){
    const action=!question&&typeAction(cues[j].text)
    rows[j]=action&&action!==where?{...desc,where:action,first:j,last:j}:desc
  }
  for(let j=first;j<last;j++)if(rows[j]!==desc)desc.first=j+1
  return true
}
export function placements(cues){
  const rows=Array(cues.length).fill(null)
  for(let i=0;i<cues.length;){
    const first=i,hint=cues[i++].hint
    if(!hint)continue
    while(i<cues.length&&cues[i].hint===hint)i++
    const last=i-1
    const text=cues.slice(first,i).map(c=>c.text).join('')
    const question=/[?？]/.test(text)
    if(/不要|不能|禁止|不应|别放|不放|勿放|切忌|不必|无需|别把|不建议|不可/.test(text))continue
    if(typography(rows,cues,first,last,text,hint))continue
    const names=[...new Set((text+' '+hint).match(new RegExp(object,'giu'))??[])]
    const subject=names.find(n=>new RegExp(n+'[^，。；]{0,4}(?:移|拖|改放|放)|(?:将|选中|把|移动|拖动)'+n,'iu').test(text+' '+hint))||names[0]
    if(!subject)continue
    const places=text.match(directions)??[]
    const suggested=hint.match(directions)??[]
    const where=question?'待定位':places.at(-1)??suggested.at(-1)
    const action=/布局|定位|排版|摆|放|位置|移|拖|贴到|放置|挪|放哪|挡住/.test(hint+text)
    if(!where||!action||(!question&&!places.length&&!/到|至|放|移/.test(hint)))continue
    const kept=(text+' '+hint).replaceAll(subject,'').match(obstacle)?.[0]??''
    const reserved=kept?[...places,...suggested].find(k=>k!==where)??'':''
    if(!question&&places.length>1&&!reserved)continue
    if(!question&&/如果|已有|已经有/.test(text)&&places.length===1&&kept&&!/改放|改到/.test(text))continue
    if(!question&&!kept&&suggested.length===1&&places.length===1&&places[0]!==suggested[0])continue
    const row={first,last,where,subject,kept,reserved}
    for(let j=first;j<=last;j++)rows[j]=row
  }
  return rows
}

const ink='#173635',mint='#59e2b2',paper='#faf7ec',gold='#ffca68'
function point(place){
  if(place==='待定位')return [270,436]
  return [place[0]==='左'?147:393,place[1]==='上'?296:573]
}
function unit(t){return Math.max(0,Math.min(1,t))}
function ease(t){const u=unit(t);return u*u*(3-2*u)}
export function illustration(canvas,cue,layout,time,begin,end){
  const c=canvas.getContext('2d')
  const u=unit((time-begin)/(end-begin)),pct=ease((u-.13)/.53)
  const line=(x1,y1,x2,y2,stroke,size=2)=>{
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.strokeStyle=stroke;c.lineWidth=size;c.stroke()
  }
  const box=(x,y,w,h,r,fill,stroke,size=1)=>{
    c.beginPath();c.roundRect(x,y,w,h,r)
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=size;c.stroke()}
  }
  const label=(v,x,y,size,color,align='center',max=460)=>{
    c.font='bold '+size+'px "Microsoft YaHei","Noto Sans SC",sans-serif'
    c.fillStyle=color;c.textAlign=align;c.textBaseline='middle'
    c.fillText(v,x,y,max)
  }
  c.save()
  c.scale(canvas.width/540,canvas.height/960)
  c.fillStyle='#0c2121';c.fillRect(0,0,540,960)
  for(let j=0;j<540;j+=24)for(let k=0;k<940;k+=24){
    c.fillStyle='#25413d';c.fillRect(j+5,k+6,1.6,1.6)
  }
  c.lineJoin='round';c.lineCap='round'
  if(layout.type==='text'){
    typeDemo({box,line,label},layout,pct)
  }else{
    placeDemo({box,line,label,c},layout,pct)
  }
  box(35,774,470,80,16,'#071917')
  label(cue.text,270,813,27,'#ffffff','center',435)
  line(56,895,484,895,'#38524c',4)
  line(56,895,56+428*u,895,mint,4)
  c.restore()
}
function typeDemo({box,line,label},{sample,where,condition},pct){
  const initial=where==='检查可读性',larger=where==='放大字号',wrap=where==='长句分行'
  const split=where==='拆成两页'
  const paperCard=(top,height,title,active)=>{
    box(54,top+6,436,height,17,'#071816')
    box(51,top,438,height,17,active?paper:'#e5ebe6')
    box(74,top+20,12,12,3,active?'#138161':'#889f97')
    label(title,98,top+27,16,active?'#0b644d':'#526e65','left')
    line(74,top+50,466,top+50,'#ccd8cf',1.4)
  }
  box(45,64,111,34,16,mint)
  label('排版示意',100,81,17,ink)
  label('文字排版',493,81,18,paper,'right')
  label(initial?'这行字看得清吗？':where,44,147,33,paper,'left',448)
  if(initial){
    paperCard(205,251,'投影画面',true)
    label(sample.join(''),270,346,12,ink)
    line(270,456,270,488,'#cedbd4',4)
    line(221,488,319,488,'#cedbd4',5)
    for(let j=0;j<3;j++){
      const y=531+50*j
      for(let k=0;k<5;k++){
        const x=121+k*74
        const color=j===2?gold:'#68817c'
        box(x-9,y-9,18,18,9,color)
        box(x-20,y+13,40,11,5,color)
      }
    }
    line(89,664,89+362*pct,664,gold,3)
  }else if(split){
    const distance=30+215*pct
    for(const i of [1,0]){
      const top=300+distance*(i-.5)+18*pct
      paperCard(top,195,i?'第 2 页':'第 1 页',true)
      label(sample[i],270,top+120,33,ink,'center',377)
      line(74,top+171,74+319*pct,top+171,'#c2e9db',4)
    }
  }else{
    paperCard(202,168,'原排版',false)
    label(sample.join(''),270,309,larger?12:21,'#526b64','center',374)
    const y=389+12*pct
    line(260,y,270,y+10,mint,3);line(270,y+10,280,y,mint,3)
    paperCard(429,234,'调整后',true)
    if(wrap){
      label(sample[0],270,541-11*pct,24+7*pct,ink,'center',376)
      label(sample[1],270,579+12*pct,24+7*pct,ink,'center',376)
    }else label(sample.join(''),270,560,12+12*pct,ink,'center',379)
    line(77,632,77+(384*pct),632,'#159d75',4)
  }
  label(condition||(initial?'从远处检查文字大小':where),270,713,20,condition?gold:mint,'center',444)
}
function placeDemo({box,line,label,c},{subject,where,kept,reserved},pct){
  const [tx,ty]=point(where),[ox,oy]=[270,436]
  const x=ox+(tx-ox)*pct,y=oy+(ty-oy)*pct
  box(45,64,111,34,16,mint)
  label('位置示意',100,81,17,ink)
  label(subject,493,81,18,paper,'right',290)
  label(where==='待定位'?'放在哪里？':subject+'移到'+where,44,147,33,paper,'left',448)
  box(56,202,428,475,20,'#071816')
  box(51,196,438,475,20,paper)
  box(70,218,400,430,10,null,'#d3d8cf',1.5)
  c.save()
  c.setLineDash([5,7])
  line(270,218,270,648,'#c0cbc4',1.4)
  line(70,433,470,433,'#c0cbc4',1.4)
  c.restore()
  for(const p of ['左上角','右上角','左下角','右下角']){
    const [a,b]=point(p)
    const active=where===p
    box(a-54,b-54,108,108,9,active?'#dcf5e8':null,active?'#147757':'#d9ded7',active?2.2:1)
    if(p===reserved){
      box(a-50,b-21,100,42,7,'#ffe2b3','#c08436')
      label(kept,a,b,19,'#784304','center',90)
    }
  }
  if(where!=='待定位'){
    c.save()
    c.setLineDash([5,8]);line(ox,oy,tx,ty,'#298a6e',3);c.restore()
    box(tx-59,ty-59,118,118,11,null,'#197356',1.6)
  }
  c.save();c.translate(x,y)
  c.shadowColor='#0f372d44';c.shadowBlur=15;c.shadowOffsetY=6
  box(-44,-44,88,88,7,'#ffffff',ink,2)
  c.shadowColor='transparent'
  if(subject==='二维码'){
    // 非编码图标，无可访问地址。
    for(const [a,b] of [[-32,-32],[8,-32],[-32,8]]){
      box(a,b,24,24,2,ink);box(a+5,b+5,14,14,1,'#fff');box(a+9,b+9,6,6,1,ink)
    }
    for(const [a,b] of [[-4,-31],[-4,-17],[-28,-4],[-16,-4],[-5,-4],[7,-4],[24,-4],[6,8],[26,8],[16,16],[6,26],[25,26],[-4,17]]){
      box(a,b,7,7,1,ink)
    }
  }else label(subject,0,0,18,ink,'center',80)
  for(const a of [-44,44])for(const b of [-44,44])box(a-4,b-4,8,8,2,'#fff','#16805f',1.8)
  c.beginPath();c.moveTo(30,29);c.lineTo(37,62);c.lineTo(44,53);c.lineTo(53,69)
  c.lineTo(61,64);c.lineTo(51,49);c.lineTo(64,47);c.closePath()
  c.fillStyle='#103b32';c.fill();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.restore()
  if(reserved)label('保留'+reserved+'的'+kept,270,713,20,gold)
  else label(where==='待定位'?'先确认可用的空白区域':'目标位置 · '+where,270,713,19,mint)
}
