// 只识别显式的时间词。模型即使给出另一个日期，也只能填回待确认的表单。
const day=86400000
const iso=ms=>new Date(ms).toISOString().slice(0,10)
export const todayCN=(now=new Date())=>iso(now.getTime()+8*3600000)
export function dayNumber(x){
  const ms=Date.parse(x+'T00:00:00Z')
  if(typeof x!=='string'||!/^(?:19|20)\d\d-\d\d-\d\d$/.test(x)||!Number.isFinite(ms)||iso(ms)!==x)throw Error('请核对年月日。')
  return ms/day
}
const shift=(x,n)=>iso((dayNumber(x)+n)*day)
export function validScope({group,start,end}){
  if(typeof group!=='string'||!group.trim()||group.length>100||/[\p{Cc}\p{Cf}]/u.test(group))throw Error('请填写一个群名或群名关键词。')
  if(dayNumber(start)>dayNumber(end))throw Error('开始日期不能晚于结束日期。')
  return {group:group.trim(),start,end}
}
export const nameKey=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'')
export function matchName(full,part){
  const a=nameKey(full),b=nameKey(part)
  return !b?0:a===b?2:a.includes(b)?1:0
}
const absolute='(?:(?:19|20)\\d{2}[-/.年])?\\d{1,2}[-/.月]\\d{1,2}[日号]?'
const span='(?:最近|近|过去|这|前)\\s*(?:[零〇一二两三四五六七八九十百半]+|\\d+)\\s*(?:个)?(?:天|日|周|星期|月)'
const weekday='[一二三四五六日天]'
const week='(?:本|这|上上|上)(?:一?个|一)?(?:星期|周|月)'
const tail='(?:末|的?(?:工作日|周末)|'+weekday+'(?:到(?:星期|周)?'+weekday+')?)'
const relative='(?:大前天|前天|昨天|昨日|今天|今日)'
const expression=new RegExp('(?:从)?(?:'+absolute+'(?:\\s*(?:到|至|~|～|—)\\s*(?:'+absolute+'|\\d{1,2}[日号]|'+relative+'))?|'+relative+'(?:(?:到|和|至)'+relative+')?|'+span+'|'+week+tail+'?)','u')
const relativeDays={今天:0,今日:0,昨天:1,昨日:1,前天:2,大前天:3}
function number(text){
  if(/^\d+$/.test(text))return Number(text)
  const digits='零一二三四五六七八九'
  const unit=s=>digits.indexOf(s.replace('两','二'))
  if(/^[一二两三四五六七八九]?十[一二三四五六七八九]?$/.test(text)){
    const [a,b]=text.split('十')
    return (a?unit(a):1)*10+(b?unit(b):0)
  }
  return text.length===1?unit(text):-1
}
function specific(text,today,base=today){
  if(Object.hasOwn(relativeDays,text))return shift(today,-relativeDays[text])
  const parts=text.replace(/[日号]/g,'').split(/[-/.年月]/)
  const def=base.split('-')
  const value=def.slice(0,3-parts.length).concat(parts).map(s=>s.padStart(2,'0')).join('-')
  dayNumber(value)
  return value
}
function range(raw,today){
  const token=raw.replace(/^从/,'').replace(/\s/g,'')
  const kind=(new RegExp('^'+week).exec(token)||[token])[0]
  const suffix=token.slice(kind.length)
  let start=shift(today,-6),end=today
  if(!kind)return {start,end}
  if(/^\d/.test(kind)||Object.hasOwn(relativeDays,kind.split(/到|和|至/)[0])){
    const [a,b]=kind.split(/到|至|和|~|～|—/)
    start=specific(a,today)
    end=b?specific(b,today,start):start
  }else if(new RegExp('^'+span+'$').test(kind)){
    const count=kind.replace(/^(最近|近|过去|这|前)|个?(天|日|周|星期|月)$/g,'')
    const n=count==='半'&&kind.endsWith('月')?15:number(count)*(/月$/.test(kind)?30:/周$|星期$/.test(kind)?7:1)
    if(!(n>=1&&n<=366))throw Error('请将相对日期设为 1 到 366 天，或直接选起止日期。')
    start=shift(today,1-n)
    if(kind.startsWith('前')){start=shift(start,-1);end=shift(end,-1)}
  }else{
    const delta=kind.startsWith('上上')?2:kind.startsWith('上')?1:0
    if(kind.endsWith('月')){
      const [y,m]=today.split('-').map(Number)
      start=iso(Date.UTC(y,m-1-delta,1))
      end=delta?iso(Date.UTC(y,m-delta,0)):today
    }else{
      start=shift(today,-((dayNumber(today)+3)%7)-7*delta)
      end=delta?shift(start,6):today
    }
  }
  const which=suffix.replace(/^的/,'')
  if(which){
    const idx=s=>'一二三四五六日天'.indexOf(s)===7?6:'一二三四五六日天'.indexOf(s)
    const [a,b]=which.replace(/星期|周/g,'').split('到')
    const offsets=which==='工作日'?[0,4]:which.endsWith('末')?[5,6]:[idx(a),idx(b||a)]
    if(kind.endsWith('月'))throw Error('请指定一个连续的日期范围。')
    if(end===shift(start,6)||end===today&&((dayNumber(start)+3)%7===0)){
      end=shift(start,offsets[1])
      start=shift(start,offsets[0])
      if(end>today)end=today
    }
  }
  return {start,end}
}
export function parseRequest(raw,today=todayCN()){
  dayNumber(today)
  if(typeof raw!=='string'||raw.length>180||/[\p{Cc}\p{Cf}]/u.test(raw))throw Error('请用一句话指定一个群聊和日期。')
  const blocks=[...raw.matchAll(/[「“《"]([^」”》"]{1,100})[」”》"]/gu)]
  if(blocks.length>1)throw Error('每次只查一个群，请保留一对群名引号。')
  const [quoted]=blocks
  const source=(quoted?raw.replace(quoted[0],' '):raw).trim()
  const when=source.match(expression)?.[0]||''
  const location=source.match(/(?:从|用|到|在)?(电脑微信|微信窗口|导出目录|导出文件夹|已导出目录|已导出记录)(?:里面|中|里)?/u)
  const preference=location?(location[1].includes('微信')?'window':'folder'):'any'
  const rest=source.replace(when,' ').replace(location?.[0]||'',' ').trim()
  if(expression.test(rest))throw Error('请指定一个连续的时间段，群名中的日期用「」括起。')
  // 讲师提示只供本机人工选人，不自动丢掉学员问题。
  const focus=rest.match(/(?:^|(?<=[群班组里内中\s]))(?:只看|只要)?([^\s群里中内班组]{0,10}(?:老师|讲师|导师|教练))(?:的发言|的消息|说过的话|的回答|的聊天记录)[，。！？,.!?]*$/u)
  let group=quoted?.[1]??(focus?rest.slice(0,focus.index):rest).trim()
  if(!quoted){
    // 每次去掉一个完整口语词，避免多次「聊天记录」造成正则回溯。
    const prefix=/^(?:那个[，,]|嗯[，,]?|麻烦|请你|请|帮我|帮忙|给我|我要|我想要|我想|想要|想|能否|可以|把|为我|在|从|微信里?|群聊|查找|查询|看一看|看一下|看看|打开|找出|提取|调取|调出|导出|拉取|获取|读取|找|查|看|取|一下|一个|的)/u
    const suffix=/(?:的|里|里面|中|内|调出来|找出来|导出来|提取出来|给我|调出|导出|发言|聊天记录|聊天内容|聊天|消息|对话|记录|群聊|吧|吗|。|！|？|，|,|\?|!)$/u
    while(prefix.test(group))group=group.replace(prefix,'').trim()
    while(suffix.test(group))group=group.replace(suffix,'').trim()
  }
  return {...validScope({group,...range(when,today)}),when,source:preference,...(focus?{speaker:focus[1]}:{})}
}
// 群名框以原名为先。含口语请求、明确的日期后缀或引号时才用查找助手拆句。
export function parseImportRequest(raw,today=todayCN()){
  if(typeof raw==='string'&&raw.length<=100&&!/[\p{Cc}\p{Cf}「“《"」”》]/u.test(raw)){
    const text=raw.trim()
    const command=/^(?:请|帮我|帮忙|麻烦|从(?:电脑微信|微信窗口|导出目录)|我要|我想|打开|查找|调出|查询|提取|导出|读取|获取|找一下)|(?:的(?:聊天记录|聊天内容|发言|消息|对话)|说过的话|的回答)$/u
    const named=/(?:群(?:聊|组)?|班|组|同学们|学习营|团队|交流群|通知群)(?:[（(]\d+[）)])?$/u
    if(!command.test(text)&&(!expression.test(text)||named.test(text))){
      return {...validScope({group:text,...range('',today)}),when:'',source:'any'}
    }
  }
  return parseRequest(raw,today)
}
export function calendarRequest({when,source},today=todayCN()){
  dayNumber(today)
  if(!['window','folder','any'].includes(source))throw Error('来源偏好无效。')
  if(when==='')when='最近七天'
  if(typeof when!=='string'||!when||when.length>40||/[\p{Cc}\p{Cf}]/u.test(when)||
     expression.exec(when)?.[0]!==when||/\d{5,}/.test(when))throw Error('请先写明日期，例如「上周工作日」。无需发送群名。')
  return {when,today,source}
}
