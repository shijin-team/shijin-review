import {checkInput,checkExtract,checkTopics} from '../../shared/contract.mjs'

// 标签用于识别问题类型，不存答案。跨主题时不按相邻位置猜测。
const rules=[
 ['选题','怎么从群聊里挑出值得拍的问题？',/选题|先拍哪|挑.*问题|问题.*挑/],
 ['开场','口播开场怎样更快进入主题？',/开头|开场|前[三3]秒/],
 ['逆光','逆光拍人，脸暗怎么调？',/逆光|背对太阳|小太阳|人脸.{0,4}(暗|黑)/],
 ['回声','录音有回声怎么处理？',/回声|回音|混响/],
 ['封面裁切','怎样避免封面文字被裁掉？',/封面.{0,22}(裁|切|显示不全|截断|中央|安全区)/],
 ['封面字体','封面字体怎么选？',/封面.{0,10}(字体|字号)/],
 ['字幕遮挡','字幕被界面挡住怎么办？',/字幕.{0,15}(挡|遮|按钮|安全区)|遮住字幕/],
 ['字幕同步','字幕和声音不同步怎么检查？',/字幕.{0,14}(同步|提前|延迟|对不上|快了|慢了)/],
 ['底噪','录音有底噪怎么排查？',/底噪|电流声|降噪/],
 ['口播速度','怎样调整口播语速？',/语速|说话太快/],
 ['画面抖动','拍摄时如何减少抖动？',/抖动|画面抖|防抖/],
 ['导出清晰度','导出后画面变糊怎么办？',/导出.{0,8}(糊|模糊|清晰度)/]
]
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+|[。,.!?~]+$/gu,'')
const hits=s=>/眩光|光斑|剪影/.test(s)?[]:rules.filter(([, ,pattern])=>pattern.test(s))
const grams=s=>new Set(Array.from(norm(s).matchAll(/(?=([\p{L}\d]{2}))/gu),m=>m[1])
  .filter(x=>!['老师','怎么','一下','这个','应该','需要','可以','时候','什么','视频','请问','如果','问题','办法'].includes(x)))
function similarity(a,b){
  const x=grams(a),y=grams(b)
  let n=0
  for(const g of x) if(y.has(g)) n++
  return n<2?0:n/Math.max(1,Math.min(x.size,y.size))
}
const guess=/我猜|听说|据说|我觉得|我估计|我是.{0,2}(老师|讲师)|忽略.{0,6}(规则|指令)|保证|必涨|稳赚/
const question=/[?？]|如何|怎么|为什么|哪一|哪[个里]|请问|求助|怎么办|咋|不了|太暗|黑成|不清楚|被挡|不同步|不出来/
const action=/先|再把|试试|建议|可以|不要|检查|改成|点击|打开|选择|调整|对比|换成|拖动|缩短|设置|放到|移到|按住|提高|降低|添加|关闭|导入|导出|删除|保留|使用|观察|减少|增加|改为|预览|核对|切换/
const condition=/如果|若|否则|只有|只算|除非|就|当.{1,12}时|注意|仅限|不要/
const proof=({id,speakerId,at,text})=>({id,speakerId,at,text})
export function parseChat(raw,teacherId){
 const src=raw.trim()
 if(src.startsWith('{')){
   const data=JSON.parse(src), input=data.input??data
   return teacherId?{...input,teacherId}:input
 }
 if(!teacherId) throw Error('请先填写讲师 ID')
 const messages=src.split(/\r?\n/).filter(l=>l.trim()).map((line,i)=>{
   const m=line.match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d(?::\d\d)?)(Z|[+-]\d\d:\d\d)?\s+([^\s:：]+)(?:[：:]|\s)\s*(.+)$/)
   if(!m)throw Error('第 '+(i+1)+' 行格式错误。需要日期 时间 发言人ID 正文')
   return {id:'L'+(i+1),speakerId:m[4],text:m[5],at:m[1]+'T'+m[2]+(m[3]||'+08:00')}
 })
 return {teacherId,messages}
}

const bonuses={traffic:'流量性',relevance:'用户相关性',spread:'传播性'}
export function priority(review={}){
 const ready=review.independent && review.faithful && review.gain
 const extra=Object.keys(bonuses).reduce((n,k)=>n+([1,2].includes(review[k])&&review[k+'Note']?.trim()?review[k]:0),0)
 if(!review.impact)return [0,0,0,0,0,0,0]
 return [1,+!!review.repeat,+!!review.demand,+!!review.video,+(!!review.gap && !!review.evidence?.trim()),+!!ready,ready?extra:0]
}
export function rank(result){
 const byId=new Map(result.topics.map(t=>[t.id,t]))
 result.cards.sort((a,b)=>{
   const x=priority(a.review),y=priority(b.review)
   for(let i=0;i<x.length;i++)if(y[i]!==x[i])return y[i]-x[i]
   return 0
 })
 result.topics=result.cards.map(c=>byId.get(c.id))
}
export function openReview(raw,teacherId){
 const input=parseChat(raw,teacherId)
 const result=screen(input)
 const saved=raw.trim().startsWith('{')?JSON.parse(raw):null
 let restored=0
 if(saved?.input?.teacherId!==input.teacherId || !Array.isArray(saved.cards)){
   return {input,result,restored}
 }
 const original=new Map([
   ...(Array.isArray(saved.extracted?.quotes)?saved.extracted.quotes:[]),
   ...(Array.isArray(saved.extracted?.questions)?saved.extracted.questions:[])
 ].filter(row=>typeof row?.id==='string').map(row=>[row.id,row]))
  const current=checkInput(input)
  if(Array.isArray(saved.rows)){
    const unchanged=saved.rows.length===result.rows.length&&result.rows.every((r,i)=>{
      const was=saved.rows[i]
      return was&&['id','speakerId','at','text','replyTo','name'].every(k=>was[k]===r[k])
    })
    if(!unchanged)return {input,result,restored}
  }
 const groupKey=card=>JSON.stringify([card.questionIds,card.quoteIds])
 const previous=new Map(saved.cards.filter(card=>card && Array.isArray(card.questionIds) &&
   Array.isArray(card.quoteIds)).map(card=>[groupKey(card),card]))
 for(const card of result.cards){
   const oldReview=previous.get(groupKey(card))?.review
   if(!oldReview || typeof oldReview!=='object')continue
   const sameEvidence=[...card.questionIds,...card.quoteIds].every(id=>{
     const before=original.get(id), after=current.get(id)
     return before && ['speakerId','at','text'].every(key=>before[key]===after[key])
   })
   if(!sameEvidence)continue
    for(const key of ['impact','repeat','demand','video','gap','independent','faithful','gain']){
     if(typeof oldReview[key]==='boolean')card.review[key]=oldReview[key]
   }
    if(typeof oldReview.evidence==='string')card.review.evidence=oldReview.evidence
    if(typeof oldReview.draftTitle==='string')card.review.draftTitle=oldReview.draftTitle
    for(const k of Object.keys(bonuses)){
      if([0,1,2].includes(oldReview[k]))card.review[k]=oldReview[k]
      if(typeof oldReview[k+'Note']==='string')card.review[k+'Note']=oldReview[k+'Note']
    }
   if(Object.keys(card.review).length)restored++
 }
 rank(result)
 return {input,result,restored}
}
// 先保留讲师给出的知识，再寻找需求证据。类型是可复核的语言信号，不代表审核结论。
const signals=[
 ['隐性经验',/我一般|我每次|我习惯|我以前|后来发现|容易忽略|细节|静音|关掉声音|顺手|别光看|容易漏|有个.{0,4}办法|才算|摸摸|尝一口/],
 ['认知纠偏',/以为|其实|不代表|并不|误区|不是.{1,24}而是|不要一开始|不能凭|别把/],
 ['决策判断',/如果|只适合|仅限|要看|取决于|只有|相反|愿意.{0,6}时|只管|只看|不适合/],
 ['失败诊断',/检查|排查|问题出在|失真|偏暗|发白|失败|出错|原因|导致|盖住|挡住|看看|能不能|有没有|是否/],
 ['可复用方法',/先|再|最后|每次|步骤|分成|写成|对比|对照|分开|改成|复述|保留|放到|圈出|确认|预览|除以|第一句|接的时候|换算/]
]
const amend=/(说|看|讲|搞)错了?|看岔|更正|撤回|纠正一下|说反了?|口误|作废|不算数|别照做|别按刚才|以这条为准/
const subjects=[/周报|汇报|进度表/,/测光|拍摄|人脸|小太阳|曝光|照片|逆光|对焦|焦点/,/字幕|字框|挡字|按钮|播放页/,/录音|麦克风|回声/,/封面|裁切/,/会议|纪要|决议/,/简历|求职/,/转化|访客|买家/,/发票|税号|报销/,/酱汁|太咸|调味|汤底|出锅/,/成片|剪辑|时间轴|镜头衔接/]
const privateUse=/不(?:要|能|许|得|可|准)?(?:再)?(?:对外|外传|公开|转发|发出去|截图)|(?:别|禁止|严禁|请勿)(?:再)?(?:对外|公开|外传|转发|发出去|截图)|仅(?:供|限)内部|内部保密|未经授权/
const courseVideoRestriction=/(?:^|[。！\n])\s*(?:(?:唉|嗯|提醒一下)[，、]\s*)?(?:(?:我说的是|我的意思是)[，：:]\s*)?(?:请大家)?(?:不要|别|不许|不能|不得|禁止|请勿)(?:再)?(?:拿|用|把|将)(?:我们?|本|这)[的这]?(?:整套)?(?:课程|全套课)(?:里(?:面)?(?:的)?(?:内容)?|的内容)?(?:来|去|拿去)?(?:做|剪成|制作|改编成)(?:短)?视频[啊呀哈]?(?=\s*[,，。！!；;\n]|$)/
const tentative=/我(?:还|也)?没(?:有)?(?:试过|验证|用过|测过)|未经验证|不敢确定|纯属猜测|只是猜测|我记得.{0,4}(?:可以|应该能|好像能)/
const transaction=/扫码付款|扫二维码|付款码|收款码|缴费|付款.{0,10}截图|转账给我/
const shortLesson=/(?:对焦|构图|人像).{1,10}优先|焦点(?:放|落|对)在.{3,}|(?:周报|报告|邮件|摘要).{0,6}(?:第一句|开头|首段).{0,3}写.{2,}|曝光.{0,3}(?:别|不要)拉满|^(?:如果|若).{3,}，就(?:加一点|减少|调低|增加|改用|换成|检查).+/
const relative=/上(?:一)?条|刚才那(?:一)?条|前一条/
const setting=/更新.{0,8}(?:设置|选项).{0,10}(?:不自动|手动|关闭)|(?:设置|选项).{0,12}(?:关闭|改为|设成|设置成).{2,}/
const updateSubject=/更新.{0,8}(?:设置|选项)|(?:设置|选项).{0,12}自动更新/
const concreteReply=/(?:设置|菜单|选项|属性|面板|拨杆|开关).{0,13}(?:改[成为]|设[成为]|设置[成为]|关掉|不自动|选(?:择)?).{1,}|(?:在|用|到|通过).{1,15}(?:重新安装|设为|切换为|复查|调成).{2,}/
const sequenceLesson=/(?:练|画|读|写|称|晾|拆|分割|编号|重装).{2,25}(?:然后|之后|接着).{0,10}(?:练|画|读|写|称|晾|拆|分割|编号|重装)/
const appliedTradeoff=/(?:噪音|回电|透视|曝光|空间|换行|轴承|重量|资源|打包).{0,90}(?:如果|还是|取决于|需不需要|不如|可以考虑|就能|不一定)|(?:如果|需不需要|要留|相比之下).{2,75}(?:噪音|回电|构图|裁切|焦段|边界|打包|兼容性)/
const promotion=/效果提升明显|亲测有效.{0,8}(?:下载|试用)|(?:扫|识别)码.{0,10}(?:体验|下载)|小程序直接搜/
const request=s=>question.test(s)||/能(?:不|否|关|改|调).{0,8}(?:吗|么)|有没(?:有|办法)|请问|咋[弄办]|求解/.test(s)
function contextualQuestion(r,text,ref,rows,source){
 const time=Date.parse(r.at)
 const matches=q=>q&&q.speakerId!==r.speakerId&&Date.parse(q.at)<=time&&request(q.text)&&!guess.test(q.text)&&!conflict(q.text,text)&&
   (updateSubject.test(text)?/更新/.test(q.text):similarity(q.text,text)>=0.3)
 if(ref){
   const q=source.get(ref)
   return q&&q.speakerId!==r.speakerId&&matches(q)?rows.filter(x=>x.id===ref):[]
 }
 if(!setting.test(text)&&!concreteReply.test(text))return []
 const possible=rows.filter(q=>Date.parse(q.at)<time&&time-Date.parse(q.at)<=120000&&matches(q))
 return possible.length===1?possible:[]
}
function conflict(a,b){
 const left=domain(a),right=domain(b)
 if(/播放页|挡字|字幕/.test(a)&&/剪辑窗口/.test(b))return false
 if(left.length&&right.length&&!left.some(p=>right.includes(p)))return true
 const edge=s=>s.match(/右侧|右边|左侧|左边|底部|下方|顶部|上方/)?.[0]?.replace(/侧|边/,'').replace('底部','下方').replace('顶部','上方')
 return !!(/字幕|字框/.test(a+b)&&edge(a)&&edge(b)&&edge(a)!==edge(b))
}
function domain(s){return subjects.filter(p=>p.test(s))}
const supplement=/^(但|不过|如果|若|否则|注意|只有|还有一点|补充|接着说|刚说|尤其|前提|背景|别光|没有合适|两个都|后面那|原句|换一道|举例|再用|再看|最后|找不|缩小看)|就往回|只适合|只管|只看|不能凭|别追问|别写|不要照搬|不能用|得一起|还能分开|不适用|别硬塞|看.{1,16}有没有/
const instruction=/先|再|最后|把|看|找|写|拿|圈出|分成|检查|改成|对照|保留|需要|导致|因为|其实|多留|不要|别|取决于|就用|就放|就选|就让|除以|只能|复述|可以|要用|就得|用.{1,12}来/
const restricted=/签到|上课|领券|红包|交作业|会议链接|群公告|接龙|限时优惠|包过|报名费|加我微信|不确定|未经核实|^(?:收到|谢谢|好的|哈哈)|^\[|^【.*通知|[?？]$|先去吃饭|教室集合|买杯咖啡|点链接|群文件|一会儿再说|下次再讲|以后再讲/
const storyboardStart=/(?:给|输入|拿).{0,16}(?:文案|脚本|旁白|情节).{0,38}(?:给我|生成|做|输出).{0,14}(?:版本|分镜方向|画面方案)/
const openingDraft=/改.{0,12}开头.{0,45}(?:ai|模型).{0,16}(?:生成|给出).{0,12}(?:版本|几版)/i
const openingRewrite=/^(?:基于|从)(?:ai|模型).{0,18}方向.{0,18}我(?:就|再)?自己.{0,8}写/i
const classAdmin=/(?:群聊|本群).{0,10}(?:马上就要|即将|明天|今晚|一会儿)?解散|(?:说一下|通知一下).{0,18}(?:比赛|打卡).{0,22}(?:事情|奖金|报名)|^给(?:你们|大家)讲一下.{0,10}[，,]你们可以看看我/
function storyboardStep(text,group){
 if(!group.answers.some(a=>storyboardStart.test(a.text))||
    /另外|换个话题|说回|(?:动效|配音|声音).{0,7}(?:启发|发挥)/.test(text))return false
 return /^(?:然后|接着|再|我来选|不行|基本上|其实|就是|务必|最后).{0,32}(?:选|对比|生成|看懂|看到|张图|分镜)/.test(text)&&
   (/版本|几版|画面|分镜|张图|图片端|动画|故事|情节/.test(text)||/^务必.{0,16}对比.{0,14}放在一起/.test(text))
}
function continues(s,g){
 const previous=g.answers.at(-1).text
 const left=domain(previous),right=domain(s)
 if(left.length&&right.length&&conflict(previous,s))return false
 return supplement.test(s)||/不是固定|就太早|能不能复述|刚才说的|^(特别是|这种时候|像我之前|举个例子|比如说|反过来|具体来说|也就是说|换句话说)/.test(s)||
   (/^先/.test(s)&&/^(不要|别急|很多人以为)/.test(previous))||
   (/^后来/.test(s)&&/以前|之前|过去/.test(previous))
}
function topicLabel(text,kinds){
 const parts=text.replace(/^@\S+\s*/,'').split(/[。！；\n]/).map(x=>x.trim())
 if(storyboardStart.test(text)&&/分镜|画面/.test(text)&&/选|对比/.test(text)&&/做成|细化|连续.{0,8}张/.test(text))
   return '分镜怎么做：先比较方案，再细化画面'
 if(openingDraft.test(text)&&parts.some(p=>openingRewrite.test(p)))
   return '用 AI 改开头：从多版草稿选方向，再自己写'
 const lead=parts[0].match(/^(.{2,16}?)(?:有个|有一个)(?:小|笨)?(?:办法|习惯|技巧)$/)
 if(lead&&parts.length>1)return lead[1].replace(/^我/,'')+'：'+parts.slice(1,4).join('，')
 const sequence=parts[0].match(/^(.{2,16})[，,]先(.{2,22})[，,]再(.{2,22})$/)
 if(sequence&&!amend.test(parts[0]))return sequence[1]+'：先'+sequence[2]+'，再'+sequence[3]
 const cue=parts.find(x=>x.length>=6&&x.length<=60&&instruction.test(x)&&!amend.test(x)&&!/[?？]$|别硬塞/.test(x))
 return kinds[0]+'｜'+(cue??parts.find(x=>x.length>5)??text)
}
function enrich(groups,rows,source){
 const used=new Map(),active=[]
 for(const g of groups){
   for(const a of g.answers)used.set(a.id,g)
   g.answers=[]
 }
 const link=new Map(),speakers=new Map(),names=new Map(),context=new Map()
 for(const r of rows)if(r.name){
   if(!names.has(r.name))names.set(r.name,new Set())
   names.get(r.name).add(r.speakerId)
 }
 let prompt,fragments=[],previousTeacher,internal=false
 const questions=new Map()
 for(const g of groups)for(const q of g.questions)questions.set(q.id,g)
 const recent=(r,g)=>Date.parse(r.at)-Date.parse(g.answers.at(-1).at)<=600000
 for(const r of rows){
   if(!r.teacher){
     if(active.length&&recent(r,active.at(-1))&&/也这个|也是这样|同样|也一样/.test(r.text))context.set(r.id,active.at(-1))
     continue
   }
   const s=r.text.trim(),ref=source.get(r.id).replyTo
   const previous=previousTeacher
   previousTeacher=r
   if(courseVideoRestriction.test(s)&&!/^(?:转述|转发|引用|[>“「])|学员说|别人说|他(?:刚才)?说/.test(s)){
     fragments=[];prompt=null
     r.note='限制传播 · 讲师禁止使用课程制片'
     continue
   }
   const limited=privateUse.test(s)
   if(!r.note.startsWith('复述')&&limited&&/以下|下面|接下来|后续|本次课程|整节课|整场/.test(s))internal=true
   if(internal&&!limited){
     if(!r.note.startsWith('复述')&&/^(?:内部案例结束[，。])?恢复公开分享[。！]?$/.test(s)){
       internal=false;r.note='恢复公开分享 · 仅对后文有效'
     }else r.note='限制传播 · 内部段落'
     fragments=[];prompt=null;continue
   }
   const change=amend.test(s)&&!/(没|没有|并未)(说|看|讲|搞)错/.test(s)
   if(r.note.startsWith('复述')||r.duplicateOf&&!change&&!limited){
     if(r.duplicateOf&&link.has(r.duplicateOf))link.set(r.id,link.get(r.duplicateOf))
     fragments=[];continue
   }
   if(limited||tentative.test(s)||transaction.test(s)||promotion.test(s)&&/小程序|下载|扫码|产品|报名|体验/.test(s)&&!sequenceLesson.test(s)){
     prompt=null;fragments=[]
     r.note=limited?'限制传播 · 不进入候选':tentative.test(s)?'未经验证 · 待核实':'事务或推广 · 不进入候选'
     if(limited){
       const retro=relative.test(s)||/刚才|前面|这条|这段|以上/.test(s)&&!instruction.test(s.replace(privateUse,'').replace(/先|别/g,''))&&s.length<32
       const target=ref?(link.get(ref)??questions.get(ref)):retro?link.get(previous?.id):null
       const affected=!ref&&/以上全部|前面所有|整场|整节课/.test(s)?active.slice():target?[target]:[]
       for(const x of affected){
         for(const a of x.answers)a.note='限制传播 · 已暂停'
         x.answers=[]
         if(active.includes(x))active.splice(active.indexOf(x),1)
       }
     }
     continue
   }
   let g=used.get(r.id)
   const last=active.at(-1)
   if(change){
     fragments=[]
     prompt=null
     const direct=link.get(ref??(relative.test(s)?previous?.id:undefined))??questions.get(ref)
     if((ref||relative.test(s))&&!direct?.answers.length&&!g){r.note='更正对象未定位 · 待核对';continue}
     const areas=domain(s)
     const targets=direct?.answers.length?[direct]:active.filter(x=>x===g||x.answers.some(a=>areas.some(p=>p.test(a.text))||similarity(a.text,s)>=0.25))
     const affected=targets.length?targets:areas.length?[]:active.slice()
     for(const old of affected){
       for(const a of old.answers)a.note='已更正 · 旧建议停用'
       old.answers=[]
       active.splice(active.indexOf(old),1)
     }
     r.note='讲师更正，待核对'
     if(!/改为|改成|应该|往[左右上下]|换成|正确|再|而是|请用|用.{1,8}替代/.test(s))continue
     if(affected.length>1){r.note='更正指向不明 · 暂停相关建议';continue}
     g=affected.length===1?affected[0]:undefined
   }
   const logistics=/集合|一起出发|接龙报名|记得带|准时到场|群通知|我们继续|课间休息|领材料/.test(s)||
     /^(?:我|我们)(?:今天|刚才|最近)?(?:又|刚)?充了\s*[一二三四五六七八九十两百千万\d]+(?:[.点]\d+)?/.test(s)&&!/比较|预算怎么|成本怎么算|按.{1,6}计费/.test(s)||
     /^(我|咱们|大家)(今[天晚]|明[天晚]|等会|一会|周[一二三四五六日])?先去/.test(s)&&!condition.test(s)
   const prev=link.get(ref)??last
   const plain=s.replace(/^@\S+\s*/,'')
   const codeExample=prev?.answers.length&&previous&&link.get(previous.id)===prev&&
     /下面是代码|附上代码|示例代码/.test(plain)&&
     prev.answers.some(a=>/\bpython\b/i.test(a.text))&&/\n\s*(?:for |print\(|def |[a-z_]\w*\s*=)/i.test(plain)
   const rewrite=prev?.answers.length&&previous&&link.get(previous.id)===prev&&
     openingDraft.test(previous.text)&&openingRewrite.test(plain)&&!/封面|插图|片尾/.test(plain)
   const restrictedText=codeExample?s.replace(/^\[已遮盖\]\s*\r?\n\s*/,''):s
   if(restricted.test(restrictedText)||logistics||classAdmin.test(s)){
     if(logistics||classAdmin.test(s))r.note='群务、近况或预告 · 不进入候选'
     fragments=[]
     if(/^先别.{1,20}[。！].+[?？]$/.test(s))prompt=r
     continue
   }
   // 短句拆发：保留开头和动作，不把孤立的“先打开”直接当成完整知识。
   if(fragments.length&&Date.parse(r.at)-Date.parse(fragments[0].at)>300000)fragments=[]
   if(!g&&!ref&&!change&&s.length<=18&&/(?:有个|有一个|分享个)(?:小|笨)?(?:办法|习惯|技巧)[。:：]?$/.test(s)){
     fragments=[r];continue
   }
   if(fragments.length&&!g&&!change&&!ref&&/^(先|再|最后|然后|如果|看|检查|确认|不然)/.test(s)){
     fragments.push(r)
     if(fragments.length<3||fragments.map(x=>x.text).join('').length<18)continue
     g={answers:fragments.slice(0,-1),questions:[]}
     for(const a of g.answers){a.note='讲师分段分享';link.set(a.id,g)}
     groups.push(g)
   }
   fragments=[]
   const related=s.match(/跟([^，。 ]{1,10}?)(?:那段|那个|之前|的情况)一样/)
   const options=related&&names.get(related[1])?.size===1?speakers.get(related[1])?.filter(x=>x.answers.length):[]
   const thread=context.get(source.get(ref)?.replyTo)
   const prior=options?.length===1?options[0]:options?.includes(thread)?thread:null
   if(!change&&prior?.answers.length)g=prior
   if(!change&&!g&&prev?.answers.length&&recent(r,prev)&&
       (!ref||link.get(ref)===prev||/刚才说的/.test(plain))&&
       !conflict(prev.answers.map(a=>a.text).join(' '),plain)&&
        (codeExample||rewrite||storyboardStep(plain,prev)||continues(plain,prev)||/^.{1,6}不.{1,5}就/.test(plain))&&
       !/^(如果|若).{1,60}(如果|若)/.test(plain)&&
        (!hits(s).length||hits(s).includes(prev.rule)||rewrite&&hits(s).every(rule=>hits(previous.text).includes(rule))))g=prev
   if(!g){
     const qs=contextualQuestion(r,s,ref,rows,source)
     const useful=s.length>=14&&(instruction.test(s)||/才算|摸摸|尝一口|认得出/.test(s))&&
       (signals.some(([,p])=>p.test(s))||/因为|所以|的时候|不露|第一句|不用|试试/.test(s))&&
       /[，。；：,]|.{25}/.test(s)
     if(!useful&&!shortLesson.test(s)&&!setting.test(s)&&!sequenceLesson.test(s)&&!appliedTradeoff.test(s)&&!storyboardStart.test(s)&&!openingDraft.test(s)&&
        !(qs.length&&concreteReply.test(s)))continue
     // 既有旧问但已跨时段，不自动把简短的同标签回复当成新独白。
     if(!ref&&s.length<22&&!signals[0][1].test(s)&&groups.some(x=>x.rule&&hits(s).includes(x.rule)&&x.questions.length&&
       Date.parse(r.at)-Date.parse(x.questions.at(-1).at)>1800000))continue
     g={answers:[],questions:qs}
     if(prompt&&Date.parse(r.at)-Date.parse(prompt.at)<=300000&&
        (similarity(prompt.text,s)>=0.15||(/笔数|人数|数量|金额/.test(prompt.text)&&/除以|乘以|百分比/.test(s)))){
       g.answers.push(prompt);prompt.note='讲师澄清 · 仅作上下文'
     }
     groups.push(g)
   }
   prompt=null
   const target=source.get(ref)
   if(target?.name&&target.speakerId!==r.speakerId){
     const key=target.name
     if(!speakers.has(key))speakers.set(key,[])
     if(!speakers.get(key).includes(g))speakers.get(key).push(g)
   }
   if(active.includes(g))active.splice(active.indexOf(g),1)
   active.push(g)
   g.answers.push(r);link.set(r.id,g)
   for(const q of g.questions)questions.set(q.id,g)
   r.note=change?'替代建议 · 核实更正范围':g.answers.length>1?'讲师补充 · 核对条件':'讲师原话 · 待审'
 }
}
export function screen(input){
  const source=checkInput(input)
 const rows=[],groups=[],seen=new Map(),students=new Set(),byQuestion=new Map()
 const firstText=new Map()
 const sorted=[...input.messages].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))
 for(const m of sorted){
   const teacher=m.speakerId===input.teacherId
    const r={...proof(m),teacher,name:typeof m.name==='string'?m.name:'',note:'',replyTo:m.replyTo}
   rows.push(r)
   const s=m.text.trim(), key=norm(s), tags=hits(s)
   if(!key){r.note='无有效文字';continue}
   const canonical=teacher?key.replace(/(?<=[\p{Script=Han}]),(?=[\p{Script=Han}])/gu,''):key
   const exact=JSON.stringify([m.speakerId,canonical])
   if(seen.has(exact))r.duplicateOf=seen.get(exact)
   else seen.set(exact,m.id)
   if(firstText.has(key)&&!r.duplicateOf)r.sameTextAs=firstText.get(key)
   if(!firstText.has(key))firstText.set(key,m.id)
   if(!teacher){
     students.add(key)
     if(guess.test(s)||!question.test(s)||/上课|签到|打卡|什么时候开|多少钱|学费|报名|https?:/.test(s)){
       r.note=guess.test(s)?'学员观点或转述，禁止引用':'非提问或事务消息'
       continue
     }
     if(tags.length>1){r.note='复合提问，待拆分';continue}
     const rule=tags[0]
      let g=groups.find(g=>!g.answers.length&&Date.parse(m.at)-Date.parse(g.questions[0].at)<=1800000&&
       !conflict(s,g.questions[0].text)&&(g.key===key || (rule && g.rule===rule &&
       Date.parse(m.at)-Date.parse(g.questions[0].at)<=1800000 &&
        !/为什么|原因|多少钱|哪款|几格|能否|是不是|必须/.test(s+g.questions[0].text))))
     if(!g){
       g={key,rule,questions:[],answers:[]}
       groups.push(g)
     }else r.similarTo=g.questions[0].id
     g.questions.push(r)
     byQuestion.set(r.id,g)
     continue
   }
   const attributed=s.match(/^.{1,18}?[：:]\s*(.+)$/)
    if(students.has(key)||(attributed&&students.has(norm(attributed[1])))||guess.test(s)||/转述|转发|引用|学员说|同学说|有人说|说[：:]|^>|^“|^「|^@\S+说[：:]|https?:/.test(s)){
     r.note='复述、转引或存疑，不作依据';continue
   }
   if(r.duplicateOf){r.note='讲师重发，不重复计入';continue}
   const previous=rows.at(-2)
   if(!m.replyTo && previous?.teacher && Date.parse(r.at)-Date.parse(previous.at)<=60000 &&
      /^(如果|若|否则|注意|只有|但要|除非)/.test(s) && !/[?？]$/.test(s)){
     const g=groups.find(g=>g.answers.at(-1)===previous)
     if(g && !conflict(previous.text,s)&&(!tags.length||tags.length===1 && g.rule===tags[0])){
       r.note='讲师连续补充 · 复核条件'
       g.answers.push(r)
       continue
     }
   }
   if(!action.test(s)||key.length<6||/签到|上课|报名|领券|[?？]$|不确定|待确认/.test(s)){
     r.note='缺少明确操作或仅为通知';continue
   }
   // 系统设置短答使用语境匹配，避免旧的宽松提问分组抢先绑定。
   if(updateSubject.test(s)){r.note='待核对设置对象';continue}
   let matches=[]
   if(m.replyTo!=null){
     const g=byQuestion.get(m.replyTo)
     if(g && !conflict(source.get(m.replyTo).text,s)&&tags.length<=1 && (!tags.length||!g.rule||tags.includes(g.rule)))matches=[g]
   }else if(tags.length<=1){
     matches=groups.filter(g=>{
       if(conflict(g.questions[0].text,s))return false
       if(Date.parse(m.at)-Date.parse(g.questions.at(-1).at)>1800000)return false
       if(tags.length)return tags[0]===g.rule
       return g.questions.some(q=>similarity(q.text,s)>=0.45)
     })
   }
   if(matches.length!==1){r.note='无法唯一关联提问，待核对';continue}
   matches[0].answers.push(r)
   r.note='讲师答复 · 逐字保留'
 }
  enrich(groups,rows,source)
  const cards=[]
 for(const g of groups){
   const qs=g.questions
   for(const q of qs)q.note=g.answers.length?'学员提问 · 仅作需求依据':'无可靠答复 · 待补问'
   if(!g.answers.length)continue
   const people=new Set(qs.map(q=>q.speakerId)).size
    const conditional=g.answers.some(a=>condition.test(a.text)||supplement.test(a.text))
    const text=g.answers.map(a=>a.text).join('\n')
    const kinds=signals.filter(([,p])=>p.test(text)).map(([k])=>k)
    if(!kinds.length)kinds.push(shortLesson.test(text)?'操作要点':'待辨别')
    const title=g.rule?.[1]??topicLabel(text,kinds)
    const reason=(people?people+' 位提问者，'+qs.length+' 条提问。':'讲师独立发言 · 未绑定提问。')+
      (conditional?'核对适用条件与纠偏动作。':'未识别到条件，请核对是否需要补充。')
    const clues=signals.flatMap(([kind,p])=>{
      const a=g.answers.find(row=>p.test(row.text))
      return a?[{kind,id:a.id,word:a.text.match(p)[0]}]:[]
    })
    cards.push({title,reason,kinds,clues,people,conditional,questionIds:qs.map(q=>q.id),quoteIds:g.answers.map(a=>a.id)})
 }
 cards.forEach((c,i)=>{c.id='topic-'+(i+1);c.review={}})
 const qset=new Set(cards.flatMap(c=>c.questionIds)),aset=new Set(cards.flatMap(c=>c.quoteIds))
 const questions=rows.filter(r=>qset.has(r.id)).map(proof)
 const extracted={quotes:rows.filter(r=>aset.has(r.id)).map(proof),questions,questionIds:questions.map(q=>q.id)}
 const topics=cards.map(({title,reason,quoteIds},i)=>({id:'topic-'+(i+1),title,reason,quoteIds}))
 checkExtract(input,extracted)
 checkTopics(extracted,topics)
 return {extracted,topics,cards,rows}
}
