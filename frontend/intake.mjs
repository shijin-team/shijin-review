import {check,checkInput,checkExtract,checkTopics} from '../shared/contract.mjs'

const same = (a,b) => JSON.stringify(a) === JSON.stringify(b)
const message = ({id,speakerId,at,text,replyTo,name}) => ({id,speakerId,at,text,replyTo,name})
// 暂时只屏蔽单纯试音问候，不屏蔽「试音时听不见怎么办」等课程提问。
export const soundCheck=q=>/^(?:老师|大家|同学们)?(?:好)?(?:我在|我来|正在)?(?:试音|试一下音)(?:能听见吗|听得见吗|听得到吗|有声音吗)$/u.test(q.text.replace(/[\p{P}\s]/gu,''))
const idsOK=(ids,allowed)=>Array.isArray(ids) && new Set(ids).size===ids.length && ids.every(id=>allowed.has(id))

function restoreChoice(file,extracted,questions,cards,rows) {
  const choice=file?.selection
  if(!choice || typeof choice.title!=='string' || choice.title.length>1024 ||
    !same(file.extracted,extracted) || !same(file.rows,rows) ||
    !idsOK(choice.questionIds,questions) || !idsOK(choice.quoteIds,new Set(extracted.quotes.map(q=>q.id))) ||
    (choice.cardId!==undefined && !cards.some(c=>c.id===choice.cardId)))return
  return snapshot(choice)
}

function snapshot({title,cardId,questionIds,quoteIds}) {
  return {title,questionIds:[...questionIds],quoteIds:[...quoteIds],...(cardId?{cardId}:{})}
}

// 只在用户主动授权后取出问答。文件中同名的字段、昵称、引用指针及无关记录均不会带入。
export function reviewedRows(teacherId,{questions,quotes}){
  const row=({id,speakerId,at,text})=>({id,speakerId,at,text})
  const prompts=questions.filter(q=>!soundCheck(q)).map(row)
  return {confirmed:true,teacherId,questions:prompts,quotes:quotes.map(row),...(!prompts.length?{triggerType:'proactive'}:{})}
}

// 用户自己识别的单位、人名等只在浏览器里按字面遮盖，不接收替换文案或正则。
export function maskImportedTerm(rows,term){
  const word=String(term??'').trim(),placeholder='【已隐藏】'
  check(word&&word.length<=120&&!placeholder.includes(word),'请填写要隐藏的原文，最多 120 个字符。')
  let count=0
  const masked=rows.map(row=>{
    if(!row.text.includes(word))return row
    count++
    return {...row,text:row.text.replaceAll(word,placeholder)}
  })
  check(count,'在消息正文中未找到这段文字，请检查后重试。')
  return {rows:masked,count}
}

// 文件分段只是给使用者的备选范围。默认仍保留全部，分段边界不会改动消息和原编号。
export function recordSegments(messages){
  const parts=[],encoder=new TextEncoder()
  let rows=[],size=0
  for(const m of messages){
    const bytes=encoder.encode(JSON.stringify(m.text)).length+2
    if(rows.length&&(rows.length>=50||size+bytes>11000)){
      parts.push(rows)
      rows=[]
      size=0
    }
    size+=bytes
    rows.push(m)
  }
  if(rows.length)parts.push(rows)
  return parts
}

// 不上传整份聊天。摘要只在本机绑定输入，服务端还会校验选中的每一条证据。
export async function inputKey({teacherId,messages}) {
  const data=JSON.stringify([teacherId,messages.map(message)])
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data))
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}

// 筛选只负责提出候选。能进入脚本的证据必须同时经过讲师提取与共享契约校验。
export function collectReview(input,extracted,rules,saved) {
  const quotes=checkExtract(input,extracted)
  const questionRows=extracted.questions.filter(q=>!soundCheck(q))
  const questions=new Set(questionRows.map(q=>q.id))
  let result, restored=0, file
  const before=saved?.input
  if (before?.teacherId===input.teacherId && Array.isArray(before.messages) &&
      before.messages.every(m=>m && typeof m==='object') &&
      same(before.messages.map(message),input.messages.map(message)) && Array.isArray(saved.cards)) {
    ;({result,restored}=rules.openReview(JSON.stringify(saved),input.teacherId))
    file=saved
  } else result=rules.screen(input)
  checkExtract(input,result.extracted)
  const byId=checkTopics(result.extracted,result.topics)
  const cards=[], topics=[], used=new Set()
  for (const card of result.cards) {
    const topic=byId.get(card.id)
    check(topic && same(topic.quoteIds,card.quoteIds),'初筛引用和原话不一致。')
    if (!card.questionIds.length || !card.questionIds.every(id=>questions.has(id)) ||
        !topic.quoteIds.every(id=>quotes.has(id))) continue
    cards.push(structuredClone(card))
    topics.push({...topic,questionIds:[...card.questionIds]})
    for(const id of topic.quoteIds) used.add(id)
  }
  checkTopics(extracted,topics)
  return {cards,topics,restored,questions:questionRows,rows:result.rows,
    selection:restoreChoice(file,extracted,questions,cards,result.rows),
    pending:extracted.quotes.filter(q=>!used.has(q.id))}
}

export function rankCards(review,rules) {
  const next=structuredClone(review)
  rules.rank(next)
  return next
}

export function reviewFile(input,extracted,review,selection) {
  return structuredClone({input,extracted,cards:review.cards,rows:review.rows,
    ...(selection?{selection:snapshot(selection)}:{})})
}

export function titleIssue(value) {
  if(typeof value!=='string' || !value.trim()) return '请先给这条选题起一个标题。'
  if(/[\u0000-\u001f]/u.test(value) || [...value.trim()].length>22)
    return '标题最多 22 字，请手动改短并保留原意。'
  return ''
}

export function conditions(quotes) {
  const lines=quotes.flatMap(q=>q.text.split(/(?<=[。！？；])/u).map(s=>s.trim()).filter(Boolean))
  return [...new Set(lines.filter(s=>/如果|假如|^若|否则|只有|只要|除非|当.{1,20}时|注意|仅限|不要|若要|不想|仍然|^想让|^想要|不足时|不够时|^要是|^一旦|^没有|^遇到|就改|再试/u.test(s)))]
}

export function chooseEvidence(input,extracted,selection) {
  const all=checkInput(input)
  checkExtract(input,extracted)
  const {title,questionIds,quoteIds,confirmed}=selection
  check(confirmed===true,'请先核对问题、操作与适用条件。')
  const issue=titleIssue(title)
  check(!issue,issue)
  function pick(ids,allowed,why) {
    check(Array.isArray(ids) && ids.length && new Set(ids).size===ids.length &&
      ids.every(id=>allowed.includes(id)),why)
    return ids.map(id=>all.get(id))
  }
  const sharing=selection.triggerType==='proactive'
  if(sharing)check(Array.isArray(questionIds)&&!questionIds.length&&!extracted.questions.some(q=>!soundCheck(q)),'存在有效提问，请按问答模式核对。')
  const questions=sharing?[]:pick(questionIds,extracted.questionIds,'请勾选有依据的提问，不能用猜测或无答复的问题代替。')
  check(!questions.some(soundCheck),'试音问候不能作为课程提问。')
  const quotes=pick(quoteIds,extracted.quotes.map(q=>q.id),'请勾选目标讲师原话，操作和补充条件都要保留。')
  return {teacherId:input.teacherId,confirmed,title:title.trim(),questions,quotes,
    theme:'landscape',triggerType:sharing?'proactive':'qa',conditionsOrLimits:conditions(quotes)}
}

export function verifyLesson(evidence,draft) {
  const {script,publication}=draft
  check(publication.title===evidence.title,'请沿用定稿标题。需要改题时，请返回选题重新确认。')
  const sharing=evidence.triggerType==='proactive'
  const answers=sharing?script.scenes:script.scenes.slice(1)
  if(sharing)check(!answers.some(s=>/(?:学员|同学|学生)(?:们|在群里|刚才)?(?:提问|问道|问我|问了|问[，：:])/u.test(s.text)),'讲师主动分享没有学员提问，请移除虚构的提问身份。')
  const compact=s=>s.normalize('NFKC').replace(/[\p{P}\s]/gu,'')
  for(const q of evidence.quotes) {
    const linked=answers.filter(scene=>scene.quoteIds.includes(q.id))
    check(linked.length>0,'答复分镜缺少所选讲师原话。')
    for(const condition of conditions([q])) {
      check(linked.some(scene=>compact(scene.text).includes(compact(condition))),
        '请在对应答复镜保留原话条件「'+condition+'」')
    }
  }
  check(script.scenes.length<=8 && script.scenes.reduce((n,s)=>n+s.text.length,0)<=160 &&
    script.scenes.reduce((n,s)=>n+s.durationMs,0)<=60000,'请把本题缩短至 8 镜、160 字、60 秒以内。')
  check(JSON.stringify(publication).length<=1024,'发布单过长，请缩短。')
}
