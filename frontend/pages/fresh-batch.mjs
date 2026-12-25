import {batchFor,parseShape} from '../media/motion.mjs'
import {getEffort} from '../effort.mjs'
import {drawBatches} from './draw-queue.mjs'
export const webBatchSize=level=>level==='max'?1:batchFor(level)

// 缓存只属于本次导出。换稿、改风格、改要求、退出本页即失效。
export function freshBatch(){
  let key='',generation=0
  const ready=new Map(),shapes=new Set()
  function clear(){generation++;key='';ready.clear();shapes.clear()}
  async function collect(data,{request,signal,update,target,override,parallel=1,finish}){
    const {draft,hints,brief,reference,film,count}=data
    const {topicId,revision}=draft.script
    if(!Number.isInteger(count)||count<1||count>40)throw Error('请保留 1 至 40 镜。')
    if(target!==undefined&&(!Number.isInteger(target)||target<1||target>count))throw Error('请选择当前稿件内的一镜。')
    const signature=JSON.stringify([draft.script,hints,brief,reference,film,count])
    if(key!==signature){clear();key=signature}
    const job=++generation
    const valid=()=>{
      signal.throwIfAborted()
      if(job!==generation)throw new DOMException('稿件已更新','AbortError')
    }
    const all=Array.from({length:count},(_,i)=>i+1)
    const gaps=target?[target]:all.filter(n=>!ready.has(n))
    await drawBatches(gaps,{parallel,signal,finish,width:()=>webBatchSize(getEffort()),run:async numbers=>{
      valid()
      update(ready.size,count,numbers,getEffort())
      const result=await request('motion',{draft,hints:target&&override?override:hints,brief,film,reference,confirmed:true,numbers,
        ...(data.reconfirm?{reconfirm:data.reconfirm}:{})},signal)
      valid()
      if(result?.id!==topicId||result?.revision!==revision||!Array.isArray(result.scenes))
        throw Error('收到的分镜不属于本稿，请重新核对。')
      const received=new Set()
      for(const n of numbers){
        const found=result.scenes.filter(s=>s?.n===n)
        if(found.length!==1)continue
        const scene=found[0]
        if(!Array.isArray(scene.groups)||!scene.groups.length||scene.groups.length>8)continue
        const hash=JSON.stringify(scene.groups.flatMap(g=>g.shapes.map(x=>parseShape(x).ops)))
        if(shapes.has(hash))continue
        ready.set(n,scene)
        shapes.add(hash)
        received.add(n)
      }
      update(ready.size,count,[],getEffort())
      const missing=numbers.filter(n=>!received.has(n))
      if(missing.length)throw Error('第 '+missing.join('、')+' 镜缺少有效画面或与另一镜重复。')
    }})
    valid()
    return all.map(n=>ready.get(n)??null)
  }
  return {clear,collect,get size(){return ready.size},ready:()=>[...ready.keys()].sort((a,b)=>a-b),
    snapshot:count=>Array.from({length:count},(_,i)=>ready.get(i+1)??null)}
}
