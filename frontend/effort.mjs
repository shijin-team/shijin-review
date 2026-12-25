// 只把用户本页选定的档位交给对应的模型请求。任务和临时授权不跨标签页共享。
export const efforts=Object.freeze({
  persistent:'Persistent · 持续思考（默认）',max:'Max · 最高',xhigh:'XHigh · 极高',
  high:'High · 高',medium:'Medium · 中',low:'Low · 低'
})
export function ensureEffort(value='persistent'){
  if(typeof value!=='string'||!Object.hasOwn(efforts,value))
    throw Object.assign(Error('AI_EFFORT'),{status:400})
  return value
}
let current='persistent'
export const getEffort=()=>current
export function setEffort(value){current=ensureEffort(value)}
export function modelTimeout(value,drawTimeout){
  const base=Number.isInteger(drawTimeout)&&drawTimeout>=120000&&drawTimeout<=360000?drawTimeout:120000
  return Math.max(base,{persistent:600000,max:420000,xhigh:300000,high:210000,medium:150000,low:120000}[ensureEffort(value)])
}
const routes=new Set(['/lessons/ai/topics','/lessons/ai/timing','/lessons/ai/video','/lessons/ai/wechat',
  '/lessons/motion','/lessons/board','/lessons/board-art','/lessons/reference-style'])
export function requestEffort(path,{method,body}={}){
  if(method!=='POST')return false
  if(routes.has(path))return true
  if(path!=='/lessons/script'&&path!=='/lessons/picture')return false
  try{
    const data=typeof body==='string'?JSON.parse(body):body
    return path==='/lessons/script'?!!data?.aiGrant:data?.provider==='gpt'
  }catch{return false}
}
// 每个 HTTP 请求创建自己的包装，不改变共享的 bridge，避免并行窗口互相改档。
export function selectAssistant(assistant,value){
  if(!assistant)return
  const effort=ensureEffort(value)
  return {...assistant,ask:(task,signal,images)=>assistant.ask({...task,effort},signal,images)}
}

const subscribers=new Set(),active=new Set()
function notify(){
  const item=[...active].at(-1)??null
  for(const fn of subscribers)fn(item)
}
export function observeEffort(fn){
  subscribers.add(fn)
  return ()=>subscribers.delete(fn)
}
// 进度条只能看见任务种类和当前档位，不携带任何请求内容。
export async function duringModel(path,effort,signal,send){
  const cancel=new AbortController()
  const item={path,effort,started:performance.now(),stop(){
    cancel.abort(Error('已停止这次等待。本页授权仍有效，已发出的请求可能消耗额度。'))
  }}
  active.add(item)
  try{
    notify()
    return await send(signal?AbortSignal.any([signal,cancel.signal]):cancel.signal)
  }finally{active.delete(item);notify()}
}
