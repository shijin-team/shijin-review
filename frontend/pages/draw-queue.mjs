import {drawLimit} from './companion/protocol.mjs'

const slots=value=>Math.max(1,Math.min(drawLimit,Math.trunc(value)||1))
// 按本次缺镜总数分组。少量缺镜也能分配到多路，最后一组不重复取号。
export function batchWidth(remaining,parallel,preferred){
  return Math.max(1,Math.min(3,preferred,Math.ceil(remaining/slots(parallel))))
}
export async function drawBatches(gaps,{parallel=1,signal,width,run,finish}){
  const lanes=slots(parallel)
  let cursor=0,failed
  async function worker(){
    while(!failed&&!signal?.aborted&&cursor<gaps.length){
      const size=batchWidth(gaps.length,lanes,width())
      const numbers=gaps.slice(cursor,cursor+size)
      cursor+=numbers.length
      try{await run(numbers)}
      catch(error){failed??=error}
      finally{finish?.(numbers,failed)}
    }
  }
  await Promise.all(Array.from({length:Math.min(lanes,gaps.length)},worker))
  signal?.throwIfAborted()
  if(failed)throw failed
}
