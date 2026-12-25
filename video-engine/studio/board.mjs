import {direct,clean,movements,extras} from './direct.mjs'

// Each row supplies both a drawing verb and short descriptions for local semantic retrieval.
export const concepts={
 ...extras,
 car:['路上行车','道路上驶过一辆汽车，车流穿梭在城市街道','开车出门，坐车通勤，交通拥堵'],
 snow:['雪花飘落','冬日下起大雪，雪花漫天飞舞'],
 cat:['小猫相伴','小猫安静趴着，猫咪甩尾巴'],
 dog:['小狗作伴','小狗在身边摇尾巴，遛狗'],
 ball:['拍球运动','男孩在球场打篮球，运球健身'],
 butterfly:['蝴蝶飞舞','蝴蝶拍打翅膀，飞向花丛'],
 notify:['消息涌入','手机不停地震动，不断收到新通知和未读信息','聊天消息一条接着一条，屏幕弹窗不断'],
 worry:['思绪打结','他很焦虑，心里烦躁混乱，想法纠缠在一起','工作压力使人不堪重负，脑子里乱糟糟的'],
 put:['放下手机','收起手机关掉屏幕，断开与社交网络的联系','远离电子设备，不再被屏幕分散注意力'],
 breathe:['深呼吸','吸气呼气，胸口起伏，缓慢调整呼吸','做一次呼吸练习，空气进入身体'],
 peace:['回归安静','大脑逐渐放松下来，内心变得平静，享受独处','独自在宁静的自然中冥想，重新找到安宁'],
 read:['翻开书','一个人翻开书本阅读，学习新知识','坐下看小说，在图书馆学习'],
 run:['奔跑','穿上运动鞋开始奔跑锻炼，向前冲刺','在跑道上快速运动，赶时间飞奔'],
 walk:['行走','一个人走路，悠闲散步，慢慢前进','一步一步朝前走，出发踏上旅途'],
 clock:['时间流逝','钟表的指针飞速转动，时间一分一秒过去','等待很久，倒计时，时间不够用，拖延'],
 growth:['萌芽生长','种子破土长成小苗，绿叶逐渐展开','一点点积累，每天进步，坚持和成长，收获成果'],
 climb:['攀登高峰','翻山越岭，登上高山的山顶','努力克服困难，挑战目标，向上攀登'],
 idea:['灵光一闪','突然明白了，找到解决办法，有了灵感和创意','头顶灯泡亮了，豁然开朗，恍然大悟'],
 desk:['桌前工作','坐在电脑前工作打字，写代码，办公','用笔记本电脑制作视频，剪辑和设计'],
 sleep:['夜晚休息','躺在床上闭眼入睡，困了就休息','晚上睡觉，关灯做好梦'],
 coffee:['热饮冒气','捧着热饮喝一口咖啡，一杯茶冒着热气','坐下慢慢喝水，享受温暖的饮品'],
 rain:['雨中撑伞','下起了雨，撑开一把雨伞遮雨','暴雨倾盆，打伞漫步在雨里'],
 rainbow:['雨后彩虹','雨过天晴，乌云散开，看见了彩虹','穿过阴霾重新见到希望'],
 love:['心跳与关爱','感到幸福、温暖和爱，心跳加速','爱上一个人，感恩关心别人'],
 friend:['彼此陪伴','两个人相遇交谈，朋友互相陪伴，面对面沟通','有人伸手帮助别人，一起合作'],
 fork:['路口选择','面对两条不同方向的路，需要作出选择','人生面临抉择，是向左还是向右'],
 money:['积少成多','一枚枚硬币积攒起来，储蓄财富','工资收入、存钱、理财和开支'],
 chart:['趋势变化','数据变化，增长上升或者下降的折线图','业绩效率和进度出现变化，趋势明显'],
 fly:['纸飞机','放飞纸飞机，在空中划出弧线','自由飞翔，追逐梦想，飞机起飞'],
 balloon:['气球升空','牵着红气球，松手让气球飘向天空','漂浮的气球随风上升'],
 music:['音乐节拍','听音乐，音符随旋律跳动','戴耳机听歌，跟着节奏摇摆'],
 sea:['海边浪花','站在海边看大海和波浪','沙滩潮汐，海水拍岸'],
 stars:['仰望星空','抬头仰望星星和月亮，欣赏星空','深夜的天空里有一颗流星'],
 sunrise:['太阳升落','太阳从地平线上升起，早晨阳光照亮世界','落日夕阳，太阳慢慢落山'],
 think:['思考提问','面对问题思考和观察，感到困惑，为什么','疑惑和好奇，需要想一想'],
 shoot:['逆光拍照','拍照时背对太阳脸太暗，逆光人像如何补光'],
 tap:['点按人脸','手机相机轻触人物面部对焦，点一下脸'],
 lift:['调亮画面','拖动相机的小太阳向上滑动，提高曝光'],
 back:['收回曝光','背景过曝发白，向下回调亮度'],
 show:['人物讲述','向大家讲解一个道理，人物伸手演示']
}
const patterns=[
 ['car',/车水马龙|汽车|打车|开车|轿车|电车|车流|驾车|堵车|车辆/],
 ['cat',/猫|喵/],['dog',/小狗|狗狗|狗[儿在向追]|犬|遛狗/],['ball',/篮球|拍球|运球/],
 ['butterfly',/蝴蝶|飞蛾/],['clock',/光阴|闹铃|岁月/],['read',/上课|课外读物|上学|图书/],
 ['put',/(放下|收起|关掉|关闭|放到|丢开|远离|放一边|放在).{0,6}(手机|屏幕|通知|设备)|手机.{0,6}(放下|放在|关掉|丢开|扣在|收起|搁下)|锁屏|停止刷/],
 ['breathe',/呼吸|吸气|呼气|吐气|深吸|喘口气/],
 ['peace',/安静|宁静|平静|松弛|放松|静下|静心|冥想|静了|心安|自在|平复|静谧/],
 ['worry',/乱|焦虑|慌|纠结|压[力迫]|崩溃|烦|紧张|痛苦|迷茫|不安|一团麻|一锅粥|辗转反侧|失眠|担心|内耗|难过|低落/],
 ['notify',/消息|聊天|通知|提示音|弹窗|未读|震动|刷屏|短信|手机|社交媒体/],
 ['back',/背景.*白|回收|过曝|曝光.*降/],['lift',/上拖|上滑|提亮|调亮|拉高曝光/],
 ['tap',/点.{0,6}(脸|屏幕)|对焦/],['shoot',/逆光|背对太阳|拍照|拍人|脸.*(亮一点|太暗)/],
 ['rainbow',/彩虹|雨过天晴|雨.{0,3}停|收(起|好)?伞|天晴/],
 ['sleep',/睡|床上|做梦|入梦|晚安/],['read',/读书|书本|看书|翻.{0,3}书|阅读|书页|课本|小说/],
 ['coffee',/咖啡|热茶|喝水|茶杯|饮料|喝茶|热饮/],['desk',/电脑|办公|工位|打字|加班|写代码|编程|键盘|剪辑|工作/],
 ['climb',/爬山|山顶|登.{0,3}山|攀登|跨越|登顶|山峰/],['run',/跑|冲刺|飞奔|向前冲/],
 ['walk',/走路|迈步|散步|向前走|行走|脚步|走向|漫步|走在/],
 ['clock',/钟|时[间光]|倒计时|秒针|拖延|分秒/],['idea',/灵感|灯泡|想通|想明白|恍然|点子|主意|顿悟/],
 ['snow',/雪|严冬/],
 ['rain',/雨伞|下雨|雨天|撑.{0,3}伞|暴雨|大雨|雨滴|雨中|雨.{0,2}下/],
 ['growth',/种子|发芽|浇水|长大|成长|小树|幼苗|花开|开花|生长|一点点积累|坚持/],
 ['love',/心跳|爱心|爱情|拥抱|喜欢|关爱|心动/],['friend',/朋友|两个人|同伴|陪伴|交谈|握手|团队|合作/],
 ['fork',/路口|选择|方向|抉择|岔路/],['money',/存钱|钱|收入|财富|硬币|储蓄|积蓄/],
 ['chart',/上涨|下跌|下降|趋势|曲线|数据|增长|效率|业绩/],
 ['fly',/飞机|飞翔|放飞|翅膀|自由/],['balloon',/气球/],['music',/音[乐符]|耳机|节拍|听歌|旋律/],
 ['sea',/海边|海浪|沙滩|大海|海面|海岸/],['stars',/星星|星空|月亮|夜空|星辰|流星/],
 ['sunrise',/日出|夕阳|落日|朝阳|黎明|太阳|日落|天亮/],['think',/怎么|为什么|思考|疑问|好奇|困惑|想一想|[?？]/]
]
export function split(script){
  if(typeof script!=='string'||script.length>500)throw Error('请输入不超过 500 字的文案')
  const lines=script.split(/\r?\n/).filter(v=>v.trim()).map(v=>v.trim())
  const parts=[]
  for(const line of lines){
    const groups=line.match(/[^，。！？；,!?;\r\n]+[，。！？；,!?;]*/gu)||[]
    if(groups.join('')!==line)throw Error('请检查标点位置')
    for(let clause of groups){
      while(Array.from(clause).length>14){
        const units=Array.from(clause),pivot=Math.ceil(units.length/Math.ceil(units.length/14))
        const cuts=Array.from({length:10},(_,j)=>j+5).filter(n=>units.length-n>=4)
        const score=n=>{
          const right=units.slice(n).join(''),left=units.slice(0,n).join('')
          const boundary=/^(然后|接着|后来|接下来|再把|但是|最后|同时|突然|慢慢|于是|而是|并且|就把|却又|从此|直到)/.test(right)?20:
            /^(我|他|她|我们|让|在|拿起|打开|举起|沿着|继续|发现|开始|轻轻|走进|闭上|看见|听到|想起)/.test(right)?7:0
          return boundary-Math.abs(n-pivot)-(/[一的了在着向和把与]$/.test(left)?3:0)
        }
        const cut=cuts.sort((a,b)=>score(b)-score(a))[0]
        parts.push(units.slice(0,cut).join(''))
        clause=units.slice(cut).join('')
      }
      parts.push(clause)
    }
  }
  if(parts.some(p=>!p.trim()))throw Error('请检查分句')
  // Preserve spaces inside a clause, including at a camera cut.
  if(!parts.length||parts.length>40)throw Error('请输入 1 到 40 个短句')
  return parts
}
export function planShots(script,hints=[],matches=[],{mode='rich',moves=[]}={}){
  const rows=split(script).map((text,i)=>{
    const hint=hints[i]?.trim()||''
    const visual=clean(hint||text)
    const picked=patterns.find(([,re])=>re.test(visual))?.[0]
    const match=mode==='simple'?null:matches[i]
    const ok=visual===(hint||text)&&match&&Object.hasOwn(concepts,match.action)&&
      ((match.score>=.56&&match.margin>=.045)||(match.score>=.66&&match.margin>=.02))
    const action=picked||(ok?match.action:'show')
    const s={text,hint,action,label:concepts[action][0],review:!picked&&!ok,
      source:picked?'direct':ok?'semantic':'fallback',
      reverse:/下降|下跌|日落|夕阳|黄昏|暮色|松开|松手|落下|减少/.test(visual),
      left:/向左|往左|朝左/.test(visual),slow:/慢|缓/.test(visual)}
    return s
  })
  const shots=direct(rows,mode,moves,concepts)
  if(!rows.some(s=>s.hint))return shots
  const original=planShots(script,[],matches.map((m,i)=>rows[i]?.hint?null:m),{mode,moves})
  return original.map((s,i)=>rows[i].hint?shots[i]:s)
}
export function checked({script,hints=[],matches=[],approved,mode='rich',moves=[]}){
  if(!['rich','simple'].includes(mode)||!Array.isArray(moves)||moves.length>40||
    !moves.every(m=>typeof m==='string'&&(m===''||Object.hasOwn(movements,m))))throw Error('请检查模板或运镜')
  if(approved!==true)throw Error('请确认本次稿件')
  if(!Array.isArray(hints)||hints.length>40||!hints.every(h=>typeof h==='string'&&h.length<=120))throw Error('请检查画面描述')
  if(!Array.isArray(matches)||matches.length>40||!matches.every(m=>!m||
    (Object.hasOwn(concepts,m.action)&&Number.isFinite(m.score)&&Number.isFinite(m.margin))))throw Error('分镜类型错误')
  return planShots(script,hints,matches,{mode,moves})
}
