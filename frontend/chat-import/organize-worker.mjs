import {processArchiveTask} from './organize.mjs'

// 每次确认创建一次独立线程。取消时由页面直接终止，读取不产生任何网络请求。
self.onmessage=async event=>{
  try{
    if(event.data?.kind==='evidence'){
      const {extractAndVerify}=await import('/data-pipeline/extract.mjs')
      self.postMessage({result:extractAndVerify(event.data.input)})
      return
    }
    const result=await processArchiveTask(event.data,new AbortController().signal)
    self.postMessage({result})
  }catch(error){
    const generic='没有读到可用的聊天文字，请核对文件、群名和时间范围。'
    self.postMessage({error:error.constructor===Error?error.message:generic})
  }finally{self.close()}
}
