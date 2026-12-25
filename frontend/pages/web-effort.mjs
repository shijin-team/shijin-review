import {getEffort,setEffort,efforts,modelTimeout} from '../effort.mjs'
import {motionLimit} from '../media/motion.mjs'

// 同一个标签页的两处设置互相同步，已开始的请求仍使用当时的档位。
export function forAssistant(action,data,effort=getEffort()){
  if(action==='say')return {data,budget:85000,label:''}
  // 完整制作任务按最近一次本机进度刷新看门时间。具体每组仍由助手逐次控制限时。
  if(action==='movie')return {data:{...data,effort},budget:680000,label:''}
  const drawing=action==='motion'?motionLimit(data.numbers.length):action==='art'?360000:undefined
  const modelBudget=modelTimeout(effort,drawing)
  return {data:{...data,effort},modelBudget,budget:modelBudget+35000,label:efforts[effort].split(' · ')[0]}
}
export function effortField(el,onchange){
  const select=el('select'),note=el('span','ai-effort-note')
  select.id='aiEffort'
  select.autocomplete='off'
  note.id='aiEffortNote'
  select.setAttribute('aria-describedby',note.id)
  note.setAttribute('aria-live','polite')
  for(const [value,label] of Object.entries(efforts))select.append(new Option(label,value))
  const update=value=>{
    if(typeof value!=='string'||!Object.hasOwn(efforts,value))return
    setEffort(value)
    select.value=value
    note.textContent=value==='persistent'?'动画每组一镜，可并行绘制。赶时间可选 Low。':'下次模型调用生效。换文件保留，刷新重置。'
    document.dispatchEvent(new Event('shijin-effort-change'))
  }
  select.onchange=()=>{update(select.value);onchange(select.value)}
  update(getEffort())
  return {node:el('div','ai-effort',el('label','','思考强度',select),note),update}
}
