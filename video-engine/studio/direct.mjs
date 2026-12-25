// Story and camera decisions are shared by Canvas, the voice server and the encoder.
export const movements={push:'缓推',pull:'拉远',slide:'横移',tilt:'上摇',follow:'跟拍',focus:'推近特写',drop:'下摇'}
export const places={coast:'海岸',city:'城市',hills:'山间',grove:'林间',room:'窗边',plain:'',street:'街道'}
export const props={streetlight:'路灯',signals:'红绿灯',list:'清单',battery:'电量',cup:'热饮',book:'书页',window:'窗',pen:'纸笔',cat:'小猫',dog:'小狗',leash:'牵绳',phone:'手机',
  camera:'相机',sun:'太阳',gull:'飞鸟',wave:'浪花',plant:'绿植',lamp:'灯光',screen:'电脑',clock:'时钟',
  umbrella:'雨伞',balloon:'气球',bike:'单车',headset:'耳机',flower:'花',paper:'纸飞机',notes:'音符',train:'列车',boat:'帆船',
  stars:'星空',money:'硬币',chart:'图表',food:'餐盘',bag:'背包',cloud:'云',heart:'心形',mail:'信封',target:'靶心',steps:'台阶',sand:'沙漏'}
export const extras={
 cloud:['云层流动','一朵白云在天空中随风飘动'],tasks:['逐项完成','完成待办事项，在任务清单上划掉一行，打勾'],
 battery:['电量变化','手机电量不足，快没电了，接上充电线恢复能量'],
 establish:['场景开场','天色渐亮，清晨的街景或自然风景'],gull:['飞鸟掠过','海鸥低飞掠过浪花，小鸟展开翅膀飞过天空'],
 camera:['举起相机','拿起照相机，双手举起相机准备构图'],snap:['快门定格','按下快门，记录此刻的景色，留下照片'],
 cycle:['骑行','骑着单车去上班，骑自行车兜风'],write:['落笔书写','用笔记下今天的计划，写日记，写字记录'],
 train:['列车驶入','火车或地铁沿铁轨进站'],boat:['扬帆','小船在水面航行'],ask:['暗脸特写','背光时怎样让脸亮一点'],
 mail:['展开信件','一封信从信封里展开'],target:['瞄准目标','确定一个目标，箭射中靶心'],steps:['一步一阶','逐级走上台阶，向上迈一步'],
 sand:['沙漏倒数','漏斗里细沙一点一点流下'],food:['准备早餐','餐桌上端来了早餐和鸡蛋']
}
export function clean(s){
  return s.replace(/(?:并没有|不需要|不喜欢|不要再|没有|不要|不再|不想|别|没|不)(?:一只|去|再|带着?|用|是|要|在|牵着?|拿着?|有)?(?:跑步|跑|下雨|下雪|打伞|撑伞|看书|读书|睡觉|看手机|玩手机|哭|担心|走路|焦虑|狗狗|小狗|狗|猫咪|小猫|猫|咖啡|手机|相机|气球|看消息|工作|喝茶|拍照|开车|雨伞|雨|雪|阳光|海浪|骑车|音乐|跳舞|月亮|太阳)/gu,'')
}
const nouns={
 signals:/红绿灯|信号灯|交通灯/,streetlight:/路灯|街灯/,battery:/电量|充电|没电|耗电|剩.*的电/,list:/待办|清单|一项项|逐个|打勾|划掉/,
 cup:/咖啡|喝水|热[水饮茶]|杯[子茶水]|喝茶|饮料|牛奶|奶茶|茶杯/,book:/书(?!桌|房|写|信)|课本|读物|阅读|小说|翻页|下一页|杂志/,
 window:/窗/,pen:/铅笔|钢笔|落笔|书写|写字|写下|日记|笔记(?!本电脑)|记下|纸上/,dog:/狗|犬/,cat:/猫|喵/,phone:/手机|短信|未读|弹窗|刷屏|通知|消息|来电/,
 camera:/相机|快门|照片|拍下|取景/,gull:/海鸥|飞鸟|小鸟|鸟儿|燕子|候鸟|鸽子|群鸟|鸟群|白鸽/,wave:/海[岸面边浪]|浪[花尖潮]|波浪|大海|潮汐|沙滩/,
 plant:/树苗|种子|绿[植叶]|发芽|盆栽|植物|浇水/,lamp:/台灯|灯光|开灯/,screen:/电脑|键盘|屏幕前|敲代码|加班|办公|打字|编程|剪辑/,clock:/时钟|钟表|闹[钟铃]|指针|秒针/,
 umbrella:/伞/,balloon:/气球/,bike:/骑[车行]|单车|自行车/,headset:/耳[机麦]/,flower:/花[开朵瓣丛]|鲜花|开花|玫瑰|向日葵/,paper:/纸飞机/,
 notes:/音乐|听歌|音符|旋律/,train:/列车|地铁|高铁|火车|车厢|站台/,boat:/小船|帆船|船只|游艇/,stars:/星星|夜空|流星|星空|星辰/,chart:/数据|趋势|上涨|下跌|业绩|曲线/,
 money:/钱|硬币|储蓄|财富|收入/,food:/早餐|早饭|煎蛋|面包|鸡蛋/,bag:/背包|书包/,cloud:/云朵|白云|乌云|云层/,heart:/心跳|爱心|爱情|心动/,mail:/书信|一封信|信封|邮件|信件/,
 target:/靶心|目标|射箭/,steps:/楼梯|阶梯|台阶/,sand:/沙漏/
}
function place(v){
  if(/窗|屋内|书桌|卧室|房间|桌[面上旁边]|书房|室内|家里|回家|客厅|教室|图书馆|办公室|咖啡[馆店]/.test(v))return 'room'
  if(/海[面边岸水浪湾上]|沙滩|海平|岸边|大海|海鸥|浪[花尖潮]|湖[畔面边]|江[边面]|码头|潮汐/.test(v))return 'coast'
  if(/树林|森林|树下|林[中间荫]|公园|草[坪地原]|田野|花园|树丛/.test(v))return 'grove'
  if(/山[丘间峰顶脚上谷]|登山|高山|爬山|群山/.test(v))return 'hills'
  if(/城市|都市|地铁|马路|街[头道上角]|路灯|车站|高楼|路边|斑马线|十字路口|红绿灯|信号灯/.test(v))return 'city'
}
const choices=[
 ['battery',nouns.battery],['tasks',/划掉|打勾|逐个.*完成|完成.*任务/],
 ['back',/背景.*白|过曝|曝光.*降|往回收/],['lift',/小太阳.*(上|拖)|向上滑|往上拖|调亮|上滑|提亮|拉高曝光/],
 ['tap',/点.{0,8}(脸|屏幕)|对焦|轻触人脸/],['ask',/(怎么|如何|能否).{0,5}脸.*(亮|暗)/],
 ['shoot',/背对太阳|逆光|拍人像|人脸.*暗/],['snap',/快门|合影|定格|拍下|拍了|拍张|留影|按下.*相机/],
 ['camera',/相机|照相|拍摄|取景|拍照/],['put',/(放下|收起|关掉|关闭|放到|远离|放在|扣[下在到]).{0,6}(手机|屏幕|通知|设备)|手机.{0,6}(放下|放在|关掉|丢开|扣[下在到]|收起|搁下)|锁屏|停止刷/],
 ['breathe',/呼吸|吸气|呼气|深吸|喘口气/],['peace',/安静|宁静|平静|冥想|放松|静下|平复/],
 ['worry',/焦虑|紧张|压力|慌|迷茫|内耗|失眠|担心|思绪.*乱|心里.*乱|乱糟糟/],
 ['rainbow',/雨.*停|收(?:起|好)?雨?伞|雨过天晴/],['cycle',nouns.bike],['train',nouns.train],['steps',nouns.steps],['sand',nouns.sand],['write',nouns.pen],
 ['read',/读.{0,3}书|读[书一完下]|看书|翻.*[书页]|书页|课本|阅读|小说|读第|读下一页/],['desk',/打字|办公|敲.*键盘|写代码|编程|剪辑|加班/],
 ['climb',/登山|爬山|攀登|登顶/],['run',/奔跑|飞奔|跑步|向.{0,3}跑|慢跑|跑起来|冲刺|跑过|奔向|跑向/],
 ['friend',/相遇|相逢|碰面|面对面|朋友.*聊|打招呼|握手/],['walk',/走一步|走了几步|向前走|踏出|迈出|漫步|散步|行走|步行|慢走|走过|走路|走向|走在|脚步|遛狗|牵.*狗|往[左右前]走|向[左右前]走/],
 ['sunrise',/日落|日出|朝阳|夕阳|落日|太阳|旭日/],['gull',nouns.gull],['boat',nouns.boat],
 ['mail',nouns.mail],['food',nouns.food],['target',nouns.target],['growth',/萌芽|长出|花开|开花|发芽|种子|浇水/],
 ['notify',/短信|未读|弹窗|消息|通知|来电|手机.*亮/],['coffee',nouns.cup],['music',/听歌|听音乐|戴上耳机/],
 ['cloud',/白云|云朵|云层|乌云/],['tasks',/清单|待办/],
 ['establish',/^(晚上|夜色下|夜里|午后|下午|上午|清晨|早晨|傍晚|黄昏|凌晨|天刚亮|深夜|夜幕降临|日暮|早上|黎明|夜晚)[。！？，、；,.!?; ]*$/]
]
export function lens(s,u){
  const p=u*u*(3-2*u),sign=s.left?-1:1,v=s.take%2?-1:1
  const strength=s.mode==='simple'?.76:1
  const [z,dx,dy]=({
    push:[.16*p,-7*p,12*p],pull:[.19*(1-p),8*(1-p),-9*(1-p)],
    focus:[.045+.22*p,10*p*v,17*p],slide:[.1+.033*p,sign*(23-46*p),5*p],
    follow:[.099+.024*p,sign*(19-38*p),-4*Math.sin(Math.PI*p)],
    tilt:[.116+.03*p,0,58*p-29],drop:[.125-.02*p,0,29-58*p]
  })[s.move]||[.15*p,0,0]
  return {z:1+strength*z,dx:strength*dx,dy:strength*dy}
}
function chooseMove(a,prev,forced,n){
  const track={establish:'push',walk:'follow',run:'follow',cycle:'follow',gull:'slide',camera:'focus',snap:'pull',
    sunrise:'tilt',put:'drop',notify:'push',worry:'focus',breathe:'push',peace:'pull',cat:'slide',read:'push',write:'drop',
    climb:'tilt',coffee:'focus',train:'slide',chart:'tilt',growth:'tilt',back:'pull',lift:'tilt',tap:'focus',fly:'slide',boat:'slide'}
  if(forced)return forced
  let m=track[a]||['push','slide','pull','tilt','focus','drop'][n%6]
  if(prev?.move===m||prev?.action===a)m=['pull','push','tilt','slide','focus','drop'].filter(x=>x!==prev.move)[n%5]
  return m
}
export function direct(rows,mode,moves,concepts){
  let prev,location='',light='',weather='',roomObjects=[],stock=[],seen={}
  const lines=rows.map(s=>clean(s.hint||s.text))
  return rows.map((s,i)=>{
    const v=lines[i],next=lines[i+1]||'',named=place(v)
    const found=choices.find(([,re])=>re.test(v))?.[0]
    let a=found||s.action
    if(!found&&prev?.items.includes('phone')&&/把它|放下|扣在|搁在|收起/.test(v))a='put'
    if(!found&&prev?.action==='back'&&/往回|调低|回调/.test(v))a='back'
    if(!found&&prev?.action==='camera'&&/记录|拍|按下/.test(v))a='snap'
    if(!found&&prev?.action==='shoot'&&/哪里|怎么办|如何/.test(v))a='ask'
    if(!found&&prev?.items.includes('book')&&/下一页|再翻|接着读/.test(v))a='read'
    if(!found&&a==='show'&&/雨/.test(v))a='rain'
    if(!found&&a==='show'&&named)a='establish'
    if(!found&&a==='show'&&nouns.screen.test(v))a='desk'
    if(!found&&/拿起|读|打开/.test(v)&&nouns.book.test(v))a='read'
    const indoor=['tasks','write','sleep','desk','read','coffee','food'].includes(a)
    const nextIndoor=/看书|读书|翻.*书|窗|桌[面上旁边]|教室|房间|打字|写字/.test(next)
    const outside=['walk','run','cycle','car','climb','gull','train','boat'].includes(a)
    if(s.hint||/换个地方|第二天|另一天|转场|与此同时/.test(v)){location=light=weather='';stock=[];roomObjects=[]}
    const here=named||(a==='establish'?place(next)||(nextIndoor?'room':''):'')||
      (indoor&&(!location||location==='plain'||['tasks','write','sleep','desk','food'].includes(a))?'room':'')||(outside&&location==='room'?'plain':'')||
      (a==='climb'?'hills':a==='car'||a==='train'?'city':a==='sea'||a==='boat'?'coast':'')||location||'plain'
    if(here!==location){roomObjects=[];stock=[];if(here==='room'||location==='room')weather=''}
    location=here
    const night=/深夜|夜|晚上|月亮|凌晨|星空|晚间/.test(v)
    light=night?'night':/清晨|晨光|早晨|日出|黎明|早上|旭日/.test(v)?'dawn':
      /黄昏|日落|夕阳|傍晚|落日/.test(v)?'dusk':/太阳|白天|晴天|午后|天亮/.test(v)?'day':light||'day'
    weather=/停雨|雨.*停|晴|收.*伞|雪.*停|没有雨|没有下雨/.test(s.hint||s.text)?'':
      /雪/.test(v)?'snow':/雨|撑伞|打伞/.test(v)?'rain':weather
    const items=new Set(Object.keys(nouns).filter(k=>nouns[k].test(v)))
    if(a==='tasks')items.add('list')
    if(a==='battery')items.add('battery')
    if(a==='put'||a==='notify'||(a==='worry'&&prev?.items.includes('phone')&&prev.action!=='put'))items.add('phone')
    if(a==='camera'||a==='snap')items.add('camera')
    if(a==='gull')items.add('gull')
    if(a==='sunrise')items.add('sun')
    if(a==='write')items.add('pen')
    if(a==='read')items.add('book')
    if(a==='coffee')items.add('cup')
    if(a==='desk')items.add('screen')
    if(a==='cycle')items.add('bike')
    if(a==='dog')items.add('dog')
    if(a==='cat')items.add('cat')
    if(['walk','run'].includes(a)&&/牵|遛狗/.test(v)&&(items.has('dog')||stock.includes('dog'))){items.add('leash');items.add('dog')}
    if(a==='rainbow')items.delete('umbrella')
    if(here==='room'){
      items.add('window')
      if(a==='rain'||a==='snow'||(a==='establish'&&!named))a='establish'
      for(const k of roomObjects)if(!/没有|不再|拿走|收起|换成|合上/.test(v))items.add(k)
      roomObjects=[...items].filter(k=>['cup','lamp','cat','clock','plant','book','screen'].includes(k)).slice(0,5)
    }
    if(here==='coast')items.add('wave')
    if(['walk','run','cycle'].includes(a)){
      if(!/没有|没带|放下|不再|松开|丢下|收起/.test(s.hint||s.text))for(const k of stock)items.add(k)
      if(weather==='rain'&&here!=='room'&&!/没.*伞|不.*伞/.test(s.hint||s.text))items.add('umbrella')
    }
    stock=[...items].filter(k=>['balloon','dog','leash','bag','umbrella','headset'].includes(k))
    const take=seen[a]||0;seen[a]=take+1
    const move=chooseMove(a,prev,moves[i],i)
    if(!weather&&a==='snow')weather='snow'
    if(!weather&&a==='rain'&&here!=='room')weather='rain'
    if(a==='sleep'&&!/白天|午睡|午后/.test(v))light='night'
    if(a==='rain'&&here!=='room')items.add('umbrella')
    const sky=weather||(here==='coast'?'sea':here==='hills'?'hill':here==='city'?'city':light==='night'?'night':light==='day'?'clear':'dawn')
    const prop=({put:'phone',notify:'phone',read:'book',coffee:'cup'})[a]||
      (a==='worry'&&items.has('phone')?'phone':items.has('umbrella')&&here!=='room'?'umbrella':items.has('balloon')?'balloon':'')
    const review=a==='show'||(!v.trim())||(!found&&a===s.action&&s.review&&!named)
    const reverse=a==='battery'?/没电|不足|剩|耗|降|低|耗尽/.test(v):s.reverse||/落山|沉下|落入|下沉|向下|降低/.test(v)
    prev={...s,prop,sky,action:a,reverse,mode,move,take,setting:here,light,weather,items:[...items],label:concepts[a][0],review,
      source:found||a!==s.action?'direct':s.source}
    return prev
  })
}
