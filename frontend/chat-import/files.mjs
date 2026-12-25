import {MAX_DB,MAX_TEXT,parseChat} from './normalize.mjs'
import {isChatTable,readDocument} from './documents.mjs'

function readDatabase(bytes,signal){
  const signature=new TextDecoder().decode(bytes.slice(0,16))
  if(signature!=='SQLite format 3\0')throw Error('请选择已导出的普通 SQLite 文件。无法读取微信原始库或加密库。')
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./sql-worker.mjs',import.meta.url))
    const cancel=()=>finish('已取消上一次读取。')
    const timeout=setTimeout(()=>finish('本机读取超时，请改用小范围的 TXT 或 JSON。'),12000)
    function finish(error,rows){
      clearTimeout(timeout)
      signal.removeEventListener('abort',cancel)
      worker.terminate()
      if(error)reject(Error(error))
      else resolve(rows)
    }
    signal.addEventListener('abort',cancel,{once:true})
    worker.onerror=e=>{e.preventDefault();finish('SQLite 读取组件不可用，请改用 TXT 或 JSON。')}
    worker.onmessage=e=>finish(e.data.error,e.data.rows)
    worker.postMessage(bytes,[bytes])
  })
}

export async function readChatFile(file,day,signal){
  if(isChatTable(file.name))return (await readDocument(file,signal,{day})).rows
  const db=/\.(?:db|sqlite3?)$/i.test(file.name)
  if(db&&typeof __SHIJIN_PAGES__!=='undefined'&&__SHIJIN_PAGES__)throw Error('浏览器版请改用脱敏 JSON、HTML、MD、CSV 或 TXT 文件。')
  if(!db&&!/\.(?:txt|json)$/i.test(file.name))throw Error('请选择 HTML、MD、CSV、TXT、JSON、DB 或 SQLite 聊天文件。')
  if(file.size>(db?MAX_DB:MAX_TEXT))throw Error(db?'导出库上限为 8 MB。':'文本或 JSON 上限为 1 MB。')
  let bytes
  try{bytes=await file.arrayBuffer()}catch{throw Error('文件无法读取，请重新选择。')}
  signal.throwIfAborted()
  if(db)return readDatabase(bytes,signal)
  let text
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{throw Error('请另存为 UTF-8 文件。')}
  return parseChat(text,day)
}
