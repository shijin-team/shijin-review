export const production='https://shijin-creator.pages.dev'
export const port=47620
export const endpoint='http://127.0.0.1:'+port
export const legacyEndpoint='http://127.0.0.1:47619'
export const drawLimit=3
export function jobTag(action,data){
  const {draft,confirmed,numbers,hints,film,brief,reference}=data||{}
  if(!['art','motion'].includes(action)||!draft?.script?.topicId||!Number.isInteger(draft.script.revision)||
    confirmed!==true||!Array.isArray(numbers)||!numbers.length||numbers.length>3||
    !numbers.every(n=>Number.isInteger(n)&&n>=1&&n<=40)||new Set(numbers).size!==numbers.length)return {action}
  return {action,numbers,signature:JSON.stringify([draft,hints,film,brief,reference])}
}
export function allowsJob(pending,tag,limit=1){
  if(!pending.size)return true
  if(!tag.signature||!Number.isInteger(limit)||pending.size>=Math.min(drawLimit,limit))return false
  for(const active of pending.values()){
    if(active.action!==tag.action||active.signature!==tag.signature||active.numbers.some(n=>tag.numbers.includes(n)))return false
  }
  return true
}
export const title='拾金 · 本机 GPT 并行助手'
export function canPair(event,opener,allowed){
  return !!opener&&event.origin===allowed&&event.source===opener&&
    event.data?.type==='shijin-link-1'&&event.ports?.length===1
}
export const actions=['ai/topics','script','art','motion','say','movie']
export const validID=id=>typeof id==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
