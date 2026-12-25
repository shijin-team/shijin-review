import {check,checkInput,checkDraft,checkTopics,checkExtract} from '../../shared/contract.mjs'
import {chooseEvidence,verifyLesson} from '../intake.mjs'
import {formProblem} from '../draft.mjs'

// 只读取旧版「下载稿件与出处」中的内容，绝不从文件恢复许可、模型、个人设置或历史媒体。
export function restoreDraft(text){
  let file
  try{file=JSON.parse(text.trim())}catch{throw Error('请选拾金「下载稿件与出处」保存的 JSON 文件。')}
  const {input,extracted,topics,script,publication}=file||{}
  check(input&&extracted&&topics?.length===1&&script&&publication,'请选择含口播、出处和发布单的拾金稿件。原始聊天请从「导入记录」打开。')
  checkInput(input)
  checkExtract(input,extracted)
  checkTopics(extracted,topics)
  const [row]=topics
  checkDraft(row,script,publication)
  check(/^[A-Za-z0-9._:-]{1,96}$/.test(row.id)&&Array.isArray(row.questionIds),'稿件编号或提问不完整。')
  const topic={id:row.id,reason:row.reason,title:row.title,questionIds:row.questionIds,quoteIds:row.quoteIds}
  const evidence=chooseEvidence(input,extracted,{...topic,confirmed:true,triggerType:topic.questionIds.length?'qa':'proactive'})
  const draft={script:{revision:script.revision,topicId:script.topicId,
    scenes:script.scenes.map(({id,text,durationMs,quoteIds})=>({id,text,durationMs,quoteIds}))},
    publication:Object.fromEntries(['title','cover','caption','tags','revision'].map(k=>[k,publication[k]]))}
  verifyLesson(evidence,draft)
  const issue=formProblem(draft)
  check(!issue,issue?.message)
  const take=({id,speakerId,text,at})=>({id,speakerId,text,at})
  const selected=new Set([...topic.questionIds,...topic.quoteIds])
  const source={teacherId:input.teacherId,messages:input.messages.filter(m=>selected.has(m.id)).map(take)}
  const proof={quotes:evidence.quotes.map(take),questions:evidence.questions.map(take),questionIds:topic.questionIds}
  checkExtract(source,proof)
  return {input:source,extracted:proof,topic,draft,evidence:chooseEvidence(source,proof,{
    ...topic,confirmed:true,triggerType:evidence.triggerType})}
}
