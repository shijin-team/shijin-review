// 只接受创作台列出的任务。模型名、提示模板和允许使用的工具由助手设置。
import {randomUUID,createHash} from 'node:crypto'
import {checkExtract} from '../../../shared/contract.mjs'
import {topicTask,scriptTask,MODEL,failure,clean} from '../../codex/tasks.mjs'
import {clean as cleanVisual} from '../../media/illustration.mjs'
import {boardTask} from '../../media/sequence-tasks.mjs'
import {chooseEvidence,verifyLesson} from '../../intake.mjs'
import {formProblem} from '../../draft.mjs'
import {ensureEffort} from '../../effort.mjs'
import {motionStore} from '../../media/motion-task.mjs'
import {filmDesk} from './film.mjs'
const guard=(ok,code='INVALID_INPUT')=>{if(!ok)throw failure(code)}
const fingerprint=record=>createHash('sha256').update(JSON.stringify(record)).digest('hex')
function review(data){
  const {teacherId,questions,quotes,confirmed,triggerType}=data
  guard(confirmed===true,'AI_CONSENT')
  const sharing=triggerType==='proactive'
  guard(Array.isArray(questions)&&Array.isArray(quotes)&&(sharing?!questions.length:questions.length)&&quotes.length,'AI_NO_MATCH')
  guard(questions.length<=60&&quotes.length<=80,'AI_SIZE')
  const messages=[...questions,...quotes]
  for(const row of messages){
    guard(row&&Object.keys(row).sort().join(',')==='at,id,speakerId,text')
    for(const s of [row.speakerId,row.id]){
      guard(typeof s==='string'&&/^[A-Za-z0-9][A-Za-z0-9:._-]{0,95}$/.test(s)&&!/wxid_|(^|\D)1\d{10}(\D|$)/i.test(s),'AI_PRIVATE')
    }
    guard(typeof row.at==='string'&&/^[\dTZ:+.-]{1,40}$/.test(row.at))
    clean(row.text)
  }
  const proof={questions,quotes,questionIds:questions.map(row=>row.id)}
  const input={teacherId,messages}
  checkExtract(input,proof)
  const fingerprints=messages.map(({id,at,speakerId,text})=>fingerprint([teacherId,sharing,id,at,speakerId,text]))
  return {input,proof,sharing,fingerprints}
}
export function workbench({ask,split,checked,say,render,preview}){
  let choices,active
  const film=filmDesk({render,preview,say})
  const motion=motionStore({checked,sensitive:value=>/wxid_|github_pat_|\b1\d{10}\b/i.test(value)})
  return async function run(action,data,signal=new AbortController().signal,progress=()=>{},level){
    signal.throwIfAborted()
    const effort=ensureEffort(data?.effort)
    async function send(task){
      const output=await ask({...task,effort},signal)
      signal.throwIfAborted()
      return output
    }
    if(action==='ai/topics'){
      guard(data.consent===true,'AI_CONSENT')
      const {proof,sharing,fingerprints}=review(data.reviewed)
      const task=topicTask(proof,data.preferences,sharing)
      const topics=await send(task)
      const grant=randomUUID()
      choices={grant,allowed:new Set(fingerprints)}
      film.clear()
      active=null
      return {grant,model:MODEL,topics,...(task.skipped?{skipped:task.skipped}:{})}
    }
    if(action==='script'){
      guard(data.aiGrant&&data.aiGrant===choices?.grant&&data.forVideo===true,'AI_CONSENT')
      const {proof,input,sharing,fingerprints}=review(data)
      guard(fingerprints.every(id=>choices.allowed.has(id)),'AI_CONSENT')
      const evidence=chooseEvidence(input,proof,{questionIds:proof.questionIds,quoteIds:proof.quotes.map(q=>q.id),
        confirmed:true,triggerType:sharing?'proactive':'qa',title:clean(data.title,22)})
      const id='web-'+randomUUID()
      const {draft,look}=await send(scriptTask(evidence,id,split))
      verifyLesson(evidence,draft)
      film.clear()
      active={id,evidence,renderable:true,topic:{id,title:evidence.title}}
      return {...draft,look,model:MODEL,renderable:true}
    }
    if(action==='art'||action==='motion'||action==='say'||action==='movie'){
      const {draft,hints,confirmed}=data
      guard(confirmed===true&&draft?.script?.topicId,'AI_CONSENT')
      // 网页重连后没有旧会话权限。仅当用户再次确认本版时，由当前稿件的原话重新建立核对范围。
      if((!active||active.id!==draft.script.topicId)&&data.reconfirm){
        const {input,proof,sharing}=review(data.reconfirm)
        const evidence=chooseEvidence(input,proof,{questionIds:proof.questionIds,quoteIds:proof.quotes.map(q=>q.id),
          confirmed:true,triggerType:sharing?'proactive':'qa',title:clean(draft.publication.title,22)})
        verifyLesson(evidence,draft)
        film.clear()
        active={id:draft.script.topicId,evidence,renderable:true,topic:{id:draft.script.topicId,title:evidence.title}}
      }
      guard(active&&active.id===draft.script.topicId,'AI_CONSENT')
      guard(Number.isSafeInteger(draft.script.revision)&&draft.script.revision>=1&&draft.publication?.revision===draft.script.revision)
      guard(!formProblem(draft))
      verifyLesson(active.evidence,draft)
      const title=clean(active.evidence.title,22)
      const script=draft.script.scenes.map(s=>clean(s.text,140)).join('\n')
      clean(script.replace(/\s/g,''),500)
      guard(Array.isArray(hints)&&hints.every(v=>typeof v==='string'&&v.length<=120))
      const shots=checked({script,hints,approved:true,mode:'rich',moves:action==='movie'?data.moves??[]:[]})
      guard(shots.length&&shots.length<=40)
      const marker={id:active.id,revision:draft.script.revision}
      if(action==='movie'){
        // 旧网页也能在配音前拒绝敏感字段，不消耗绘图额度。各批发出前仍按原规则复核。
        cleanVisual(title,44)
        cleanVisual(script.replaceAll('\n',''),500)
        for(const shot of shots)cleanVisual(shot.text,500)
        for(const hint of hints)cleanVisual(hint,120)
        cleanVisual(data.brief??'',120)
        cleanVisual(data.direction??'',120)
        return film({data,shots,draw:run,signal,progress,level})
      }
      if(action==='say'){
        const result=await say(shots.map(shot=>shot.text),signal)
        signal.throwIfAborted()
        return {...marker,...result}
      }
      guard(Array.isArray(data.numbers)&&data.numbers.length>0&&data.numbers.length<=3)
      if(action==='motion'){
        const task=motion.task({current:active,data:{topicId:active.id,script,consent:true,targets:data.numbers,
          look:{mode:'rich',film:data.film,hints,moves:[]},brief:data.brief??'',reference:data.reference??null}})
        const result=await send(task)
        guard(active?.id===marker.id,'AI_CANCELLED')
        return {...marker,...result,model:MODEL}
      }
      const task=boardTask({data:{topicId:active.id,script,hints,style:'scene',brief:'',consent:true,
        targets:data.numbers.map(n=>({n,direction:hints[n-1]||shots[n-1]?.text||''}))},
        current:{renderable:true,topic:{id:active.id,title}},kit:[],checked,draw:true,
        sensitive:value=>{try{clean(value,48000);return false}catch{return true}}})
      const {pictures}=await send(task)
      return {...marker,pictures,model:MODEL}
    }
    throw failure('INVALID_INPUT',400)
  }
}
