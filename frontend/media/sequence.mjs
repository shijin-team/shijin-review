// 整稿计划与当前稿件分开。只有统一采用时，调用方才会替换已选图层。
import {ensure,recommendMedia} from './common.mjs'
export const groupSize=8
export const freshSize=3
// 同一份时限同时用于服务端和页面。页面等待另留出网络传输时间。
export const drawTimeoutMs=size=>120000+30000*size
function duration(ms){
  const seconds=Math.max(0,Math.floor(ms/1000))
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
}
export function waitLabel(batch,elapsed){
  const spent='已等 '+duration(elapsed)
  if(!batch)return spent
  const prefix='第 '+batch.number+'/'+batch.total
  if(batch.local)return prefix+' 镜 · 本机补绘 · '+spent
  return prefix+' 批 · '+batch.size+' 镜'+(batch.size>1?'一起返回':'')+' · '+spent+' · 模型限时 '+duration(batch.limit??drawTimeoutMs(batch.size))
}
export const visual=item=>['image','video','animation'].includes(item?.kind)
const words=s=>s.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
export const reviewed=(lines,hints,title)=>[...lines,...hints,title].flatMap(words)
const unique=xs=>[...new Set(xs)]
function overlap(item,content){
  // 仅从已核对的文案里摘录连续词。个人文件名、路径、文件摘要都不能成为返回值。
  const key=words((item.label||item.name.replace(/\.[^.]+$/,'')).slice(0,200)).join(' ')
  const hits=[]
  for(const text of content){
    for(let start=0;start+1<text.length;start++){
      for(let len=Math.min(10,text.length-start);len>=2;len--){
        const term=text.slice(start,start+len)
        if(!key.includes(term)||!/[\p{L}]/u.test(term))continue
        hits.push(term)
        start+=len-1
        break
      }
    }
  }
  const sorted=unique(hits).sort((a,b)=>b.length-a.length)
  return sorted.filter((v,i)=>!sorted.slice(0,i).some(term=>term.includes(v))).slice(0,4)
}
export function privateList(items,lines,hints,title){
  const content=reviewed(lines,hints,title)
  const refs=new Map(),personal=[]
  const found=items.filter(v=>visual(v)&&!v.known&&v.id.startsWith('local-'))
    .map(item=>({item,terms:overlap(item,content)})).filter(v=>v.terms.length)
    .sort((a,b)=>b.terms[0].length-a.terms[0].length)
  for(const {item,terms} of found.slice(0,120)){
    personal.push({kind:item.kind,words:terms})
    refs.set('P'+personal.length,item.id)
  }
  return {personal,refs}
}

export function seedBoard(lines,hints,art,items,protect=true){
  return lines.map((line,index)=>{
    const layer=slot=>art.find(v=>v.index===index&&v.slot===slot)??art.find(v=>v.index===-1&&v.slot===slot)
    const primary=layer('cutaway')||layer('background')
    const original=primary&&items.some(v=>v.id===primary.id)?primary.id:''
    const locked=!!(original&&protect&&!primary.auto)
    return {index,line,hint:hints[index]||'',original,originalSlot:primary?.slot,locked,status:locked?'keep':'pending',asset:original,
      direction:hints[index]||'',why:locked?'保留已选主画面':'等待选图'}
  })
}
// 本稿按讲师确认后的内容逐镜绘制。手选层保留，其余镜头不查素材库。
export function freshPicks(rows){
  return rows.filter(r=>!r.locked).map(r=>({n:r.index+1,asset:'DRAW',
    why:r.hint||r.line,direction:r.hint||r.line}))
}
export function localPicks(rows,items){
  const offered=items.filter(visual)
  const used=new Set(rows.filter(v=>v.locked).map(v=>v.asset))
  const candidates=rows.filter(v=>!v.locked).map(r=>{
    const query={line:r.line,hint:r.hint}
    const content=reviewed([r.line],[r.hint],'')
    const action=/放大|缩小|加粗|调大|调小|换行|分行|分成.{0,3}行|拆成|分成.{0,3}页|分页|[左右][上下](?:角|方|空白)|拖到|移到|对齐|前后对照|对比|遮住|挡住/.test(r.line+r.hint)
    // 位置和版式需要能说明操作的图。仅仅出现纸张、电脑或鼠标并不充分。
    const weight=item=>item.id.startsWith('local-')&&!item.known?(overlap(item,content)[0]?.length||0):0
    const targets=recommendMedia(offered,query).filter(v=>!action||weight(v)>=3||
      (weight(v)>=2&&/示意|分行|换行|对照|位置|分成|放大|缩小/.test(v.label||v.name)))
    return {r,targets,rank:Math.max(0,...targets.map(weight))}
  }).sort((a,b)=>b.rank-a.rank)
  return candidates.map(({r,targets})=>{
    const item=targets.find(v=>!used.has(v.id))
    if(item)used.add(item.id)
    return {n:r.index+1,asset:item?.id||'DRAW',why:item?'本机按口播和画面提示匹配':'本机未找到合适画面',direction:r.hint||r.line}
  })
}
export function resolvePlan(rows,picks,refs=new Map()){
  const choices=new Map(picks.map(v=>[v.n,v]))
  ensure(choices.size===picks.length&&picks.length===rows.filter(v=>!v.locked).length,'镜头数不符，请重新匹配。')
  return rows.map(r=>{
    if(r.locked)return {...r}
    const next=choices.get(r.index+1)
    ensure(next?.asset,'缺少镜头，请重新匹配。')
    const gap=next.asset==='DRAW'
    const asset=gap?'':/^P\d+$/.test(next.asset)?refs.get(next.asset):next.asset
    ensure(gap||asset,'本页的素材已变更，请重新匹配。')
    return {...r,status:gap?'gap':'match',asset,why:next.why,intent:next.why,direction:next.direction}
  })
}
export function artAfter(art,rows){
  const entries=rows.filter(v=>v.status!=='keep')
  const indices=new Set(entries.map(v=>v.index))
  ensure(indices.size===entries.length&&entries.every(v=>v.asset&&['match','drawn','manual','restored'].includes(v.status)),'请先补图或保留原镜头。')
  return [...art.filter(v=>v.slot!=='cutaway'||!indices.has(v.index)),
    ...entries.map(v=>({index:v.index,id:v.asset,slot:'cutaway',...(v.status!=='manual'?{auto:true}:{})}))]
}

export const needsArt=r=>r.status==='gap'||r.status==='failed'
export const waitingForNew=(method,row)=>method==='fresh'&&needsArt(row)
export function currentArt(items,art){
  const used=new Set(art.map(v=>v.id))
  return items.filter(v=>used.has(v.id))
}
export async function fillGaps(rows,{signal,generate,decode,local=false,fresh=false,reserved=[],update=()=>{}}){
  const queue=rows.filter(needsArt),size=local?1:fresh?freshSize:groupSize
  const used=fresh?new Set([...reserved,...rows.map(r=>r.asset).filter(Boolean)]):null
  const message=e=>e?.name==='TimeoutError'?'制图超时，未自动重试':e?.message||'没有得到有效画面'
  for(let i=0;i<queue.length;i+=size){
    signal.throwIfAborted()
    const group=queue.slice(i,i+size)
    update(group,{number:i/size+1,total:Math.ceil(queue.length/size),size:group.length,local})
    let result
    try{result=await generate(group)}
    catch(e){
      signal.throwIfAborted()
      // 已知全局错误不再逐组向同一不可用模型发送稿件。
      const stop=e?.stop||['AI_LIMIT','AI_BUSY','AI_CLI','AI_LOGIN','AI_PRIVATE','STALE','AI_CONSENT','AI_CONNECTION','AI_TIMEOUT','AI_IMAGE'].includes(e?.code)||e.name==='TimeoutError'
      for(const r of stop?queue.slice(i):group){r.status='failed';r.why=message(e)}
      update([])
      if(stop)return
      continue
    }
    signal.throwIfAborted()
    for(const row of group){
      try{
        const part=result.find(x=>x.n===row.index+1)
        ensure(part,'该镜头未返回可用图，请补绘或手选。')
        const picked=await decode(part,row)
        signal.throwIfAborted()
        if(used){
          ensure(picked.asset&&!used.has(picked.asset),'与已有画面重复，请只补这一镜或手选。')
          used.add(picked.asset)
        }
        Object.assign(row,picked,{status:'drawn',why:row.intent||row.direction})
      }catch(e){
        signal.throwIfAborted()
        row.status='failed';row.why=message(e)
      }
    }
    update([])
  }
}
