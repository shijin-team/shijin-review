// A review is local and deterministic. No identifiers from the file are accepted as output metadata.
import {check,checkInput,checkExtract} from '../../shared/contract.mjs'
import {anonymizeRowsToShijinInput,speakers,toBeijingIso} from './normalize.mjs'
import {nameKey} from './query.mjs'

export function rankSpeakers(rows){
  return speakers(rows).sort((a,b)=>b.count-a.count)
}
export function searchSpeakers(people,term){
  const needle=nameKey(term.trim())
  return needle?people.filter(person=>[person.name,person.sender].some(name=>nameKey(name||'').includes(needle))):people
}
export function prepareEvidence(rows,target,limit=0,groups,maskNames){
  check([0,200,500,2000].includes(limit),'请选择有效的提取条数。')
  const {input:full,stats}=anonymizeRowsToShijinInput(rows,target,{sourceGroups:groups,maskNames})
  if(groups?.length>1)check(stats.uniqueSpeakers===1,'跨群查找时请指定同一位讲师，或先选一个群。')
  const selected=limit?full.messages.slice(-limit):full.messages
  check(selected.some(m=>m.speakerId===full.teacherId),'最近这些文字中没有目标讲师发言，请扩大提取范围或换讲师。')
  const ids=new Set(selected.map(m=>m.id))
  let unlinked=0
  const messages=selected.map(m=>{
    if(!m.replyTo||ids.has(m.replyTo))return m
    unlinked++
    const {replyTo,...plain}=m
    return plain
  })
  const input={teacherId:full.teacherId,messages}
  checkInput(input)
  const omitted=full.messages.length-messages.length
  let masked=stats.maskedMessages
  if(omitted){
    const chronological=rows.filter(r=>r.text?.trim()).map(r=>({at:toBeijingIso(r.at??r.time),text:r.text.trim()}))
    chronological.sort((a,b)=>a.at.localeCompare(b.at))
    masked=messages.filter((m,i)=>chronological[i+omitted].text!==m.text).length
  }
  return {input,stats:{...stats,masked,unlinked,omitted,people:new Set(messages.map(m=>m.speakerId)).size}}
}

export function evidenceBundle(input,result){
  const ids=checkInput(input)
  check(input.teacherId==='teacher-01'&&input.messages.every(m=>
    /^wx-(?:g\d+-)?\d+$/.test(m.id)&&/^(?:teacher-01|student-\d{4})$/.test(m.speakerId)&&
    (!m.replyTo||ids.has(m.replyTo)&&m.replyTo!==m.id)),'匿名编号或回复来源无效。')
  const quotes=checkExtract(input,result)
  const expected=input.messages.filter(m=>m.speakerId===input.teacherId)
  check(expected.length&&expected.length===quotes.size&&expected.every(m=>quotes.has(m.id)),'讲师原话不完整，请重新核对。')
  const copy=({id,speakerId,at,text})=>({id,speakerId,at,text})
  const messages=input.messages.map(m=>({...copy(m),...(m.replyTo?{replyTo:m.replyTo}:{})}))
  const extracted={quotes:result.quotes.map(copy),questions:result.questions.map(copy),questionIds:[...result.questionIds]}
  return {input:{teacherId:input.teacherId,messages},extracted}
}
