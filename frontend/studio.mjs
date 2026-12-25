import {check, checkInput, checkExtract, checkTopics, checkDraft} from '../shared/contract.mjs'
import {saveDraft, formProblem} from './draft.mjs'
import {mediaAddress} from './media.mjs'
import {collectReview,rankCards,chooseEvidence,verifyLesson,reviewedRows} from './intake.mjs'

export async function readRecordFile(file) {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  } catch {
    throw Error('文件编码有误，请将原文件另存为 UTF-8 JSON 后重新选择。')
  }
}

export function readInput(text) {
  check(text.trim(), '内容为空，请载入群聊记录。')
  let data
  try { data = JSON.parse(text.trim()) } catch { throw Error('请提供有效的 UTF-8 JSON 文件。') }
  const input = data?.input ?? data
  const messages = Array.isArray(input) ? input : input?.messages
  const teacherId = input?.teacherId ?? ''
  check(Array.isArray(messages), '请提供含 messages 的记录或消息数组。')
  check(typeof teacherId === 'string', '请检查讲师编号。')
  checkInput({teacherId: teacherId || '未选择', messages})
  return {teacherId, messages: messages.map(({id, speakerId, at, text,replyTo,name}) => ({
    id,speakerId,at,text,...(typeof replyTo==='string'?{replyTo}:{}),...(typeof name==='string'?{name}:{})
  }))}
}

function validateResult(data, job, draft) {
  check(data?.jobId === job.jobId && data.revision === draft.script.revision, '任务编号或版本不匹配，请重新查询。')
  if (data.status === 'failed') throw Object.assign(Error(data.error?.message || '视频生成失败'), {failed: true})
  if (['queued', 'running'].includes(data.status)) return
  check(['succeeded', 'mock'].includes(data.status), '无法识别任务状态。')
  const pub = draft.publication
  check(['title', 'cover', 'caption', 'revision'].every(k => pub[k] === data.publication?.[k]) &&
    JSON.stringify(pub.tags) === JSON.stringify(data.publication?.tags), '返回的发布单与确认稿不一致。')
  if (data.status === 'mock') {
    check(data.videoUrl === null && data.script?.topicId === draft.script.topicId &&
      data.script.revision === draft.script.revision &&
      JSON.stringify(data.script.scenes) === JSON.stringify(draft.script.scenes), '模拟回传稿件与确认稿不一致。')
    return
  }
  mediaAddress(data.videoUrl)
}

function blank(input = null) {
  return {input, phase: input ? 'ready' : 'start', error: '', extracted: null, topics: [],review:null,
    assist:null,model:null,aiRequested:false,errorCode:'',
    topic: null, draft: null, evidence:null, renderable:false,lookChosen:false, look:{mode:'classic',hints:[],moves:[]},
    dirty: false, job: null, failedJob: null, result: null, retry: false, busy: false,blocked:''}
}

function pause(ms, signal) {
  signal.throwIfAborted()
  return new Promise(resolve => {
    const timer = setTimeout(finish, ms)
    function finish() {
      clearTimeout(timer)
      signal.removeEventListener('abort', finish)
      resolve()
    }
    signal.addEventListener('abort', finish, {once: true})
  })
}

export function createStudio({api, local, onChange = () => {}, mode, extractOnly = false, interval = 1500, maxPolls = 100, maxWait = 180000}) {
  const serviceSamples = local && new Set([local.sample,...(local.extra||[])].map(s=>JSON.stringify(s)))
  const useLocal = input => !!local && !!input && (state.aiRequested||!serviceSamples.has(JSON.stringify(input)))
  let savedReview
  let state = blank()
  let current
  let retryAction

  function update(patch) {
    state = {...state, ...patch}
    onChange(state)
  }

  function cancel() {
    current?.abort()
    current = undefined
    retryAction = undefined
  }

  function load(input, saved) {
    if(state.assist?.grant)local.forget?.(state.assist.grant)
    if(state.evidence) local.retire?.(state.topic.id)
    cancel()
    savedReview=saved
    update(blank(input))
  }

  // 仅公网版初始页提供。核对后的稿件直接进入编辑，生成仍需本页重新授权与勾选。
  function continueDraft({input,extracted,topic,draft,evidence}){
    check(mode==='pages'&&!state.input&&!state.busy&&!extractOnly,'当前正在编辑，请在新页面打开已有稿件。')
    checkExtract(input,extracted)
    checkTopics(extracted,[topic])
    checkDraft(topic,draft.script,draft.publication)
    verifyLesson(evidence,draft)
    const review=collectReview(input,extracted,local.rules)
    cancel()
    savedReview=undefined
    update({...blank(input),phase:'editing',topics:review.topics,review,extracted,topic,draft,evidence,
      look:{mode:'rich',hints:[],moves:[]},renderable:true})
  }

  function revokeAI(){
    if(state.assist?.grant)local.forget?.(state.assist.grant)
    if(!state.assist&&!state.aiRequested&&state.phase!=='suggesting')return
    if(state.draft){
      state={...state,assist:null,aiRequested:false}
      return
    }
    cancel()
    update({assist:null,aiRequested:false,busy:false,error:'',errorCode:'',retry:false,phase:state.review?'choices':'ready'})
  }

  async function run(phase, action, retry) {
    cancel()
    const op = new AbortController()
    current = op
    update({phase, error: '',errorCode:'', retry: false, busy: true, result: null})
    const call = async (name, data, signal = op.signal) => {
      signal.throwIfAborted()
      let response
      if (!useLocal(state.input)) response = await api(name, data, signal)
      else if (name === 'extract') response = await local.extract(data,signal)
      else if (local.rules) response = await local.request(name,data,signal)
      else if (name === 'topics') response = groupReplies(data)
      else if (name === 'script') response = quoteDraft(state)
      else throw Error('本机稿件不能提交摄影演示服务。')
      signal.throwIfAborted()
      return response
    }
    try {
      await action(call, op.signal)
    } catch (err) {
      if (op.signal.aborted) return
      const conflict = phase === 'submitting' && !state.job &&
        (err.code === 'REVISION_CONFLICT' || err.status === 409)
      const missing = !!state.job && err.status === 404
      const error = missing ? '找不到原任务，请核对后重新提交。' : err.message
      retryAction = conflict || missing || err.failed || [400,401,403,413,422,429].includes(err.status) ? undefined : retry
      update({phase: conflict ? 'conflict' : 'error', error,errorCode:err.code??'', retry: !!retryAction,
        blocked: state.evidence && [401,403,429].includes(err.status) ? error : '',
        job: missing || err.failed ? null : state.job,
        failedJob: err.failed ? state.job : (missing || conflict ? null : state.failedJob)})
    } finally {
      if (current === op) {
        current = undefined
        update({busy: false})
      }
    }
  }

  async function requestTopics(call,input,extracted,preferences,prior){
    const reviewed=reviewedRows(input.teacherId,extracted)
    const result=await call('ai/topics',{consent:true,reviewed,...(preferences?{preferences}:{})})
    check(result?.model==='gpt-6.3-astra'&&result.grant&&Array.isArray(result.topics),'模型结果缺少来源。')
    for(const item of result.topics)chooseEvidence(input,extracted,{...item,confirmed:true})
    return {...result,preferences,round:(prior?.round??0)+1,
      previous:prior?{round:prior.round,topics:prior.topics,preferences:prior.preferences,skipped:prior.skipped}:null}
  }

  async function recommend(preferences,consent){
    if(consent!==true||!local?.codex||!state.review||state.busy||state.draft)return
    const {input,extracted,assist}=state
    await run('suggesting',async(call,signal)=>{
      const next=await requestTopics(call,input,extracted,preferences,assist)
      signal.throwIfAborted()
      update({assist:next,phase:'choices',aiRequested:true})
    })
  }
  async function analyze(withAI=false,preferences=null) {
    const {input} = state
    if (state.busy || !input) return
    const cachedExtracted = state.extracted
    if (!cachedExtracted) load(input,savedReview)
    const aiRequested=withAI===true&&local?.codex===true
    update({aiRequested,assist:null})
    if (!input.teacherId) return update({phase: 'error', error: '请选择讲师。'})
    if (!input.messages.some(m => m.speakerId === input.teacherId)) return update({phase: 'empty'})
    await run('extracting', async (call, signal) => {
      checkInput(input)
      const extracted = cachedExtracted || await call('extract', input)
      signal.throwIfAborted()
      const quotes = checkExtract(input, extracted)
      if (!quotes.size) return update({phase: 'empty'})
      if (extractOnly) return update({extracted, phase: 'extracted'})
      update({extracted, phase: 'analyzing'})
      if (useLocal(input) && local.rules) {
        const review=collectReview(input,extracted,local.rules,savedReview)
        const assist=aiRequested?await requestTopics(call,input,extracted,preferences):null
        signal.throwIfAborted()
        return update({review,assist,topics:review.topics,phase:'choices'})
      }
      const {topics} = await call('topics', extracted)
      signal.throwIfAborted()
      checkTopics(extracted, topics)
      update({extracted, topics, phase: topics.length ? 'choices' : 'empty'})
    },aiRequested?()=>analyze(true,preferences):analyze)
  }

  function backToTopics() {
    if (!state.topics.length && !state.review) return
    if(state.evidence) local.retire?.(state.topic.id)
    cancel()
    const {input, extracted, topics,review,assist,aiRequested} = state
    update({...blank(input), extracted, topics,review,assist,aiRequested, phase: 'choices'})
  }

  function assess(id,values) {
    if(!state.review || state.busy || state.draft)return
    const review=structuredClone(state.review)
    const card=review.cards.find(c=>c.id===id)
    check(card,'选题已变更，请重新核对。')
    Object.assign(card.review,values)
    const next=rankCards(review,local.rules)
    update({review:next,topics:next.topics,error:''})
  }

  async function select(id) {
    if(state.review)return
    const topic = state.topics.find(t => t.id === id)
    if (!topic || (state.phase === 'writing' && state.topic?.id === id)) return
    backToTopics()
    update({topic})
    await run('writing', async (call, signal) => {
      const {script, publication} = await call('script', {topicId: id})
      signal.throwIfAborted()
      checkDraft(topic, script, publication)
      check(script.scenes.length <= 40 && script.scenes.reduce((sum, s) => sum + s.durationMs, 0) <= 300000,
        '本次模板最多支持 40 镜、5 分钟，请生成更短的脚本。')
      update({draft: {script, publication}, phase: 'editing'})
    }, () => select(id))
  }

  async function choose(selection) {
    const {input,extracted,review,busy}=state
    if(!review || busy || state.draft)return
    let evidence
    try { evidence=chooseEvidence(input,extracted,selection) }
    catch(error){return update({phase:'choices',error:error.message,retry:false})}
    await run('writing',async(call,signal)=>{
      const assist=state.assist
      const request={...evidence,...reviewedRows(input.teacherId,evidence),forVideo:selection.forVideo===true}
      const {script,publication,renderable,model,look}=await call('script',assist?{...request,aiGrant:assist.grant}:request)
      signal.throwIfAborted()
      if(assist)check(model===assist.model&&look?.mode==='rich'&&renderable===true,'未收到指定模型的完整稿件。')
      const sharing=evidence.triggerType==='proactive'
      const topic={id:script.topicId,title:evidence.title,reason:sharing?'人工核对讲师主动分享':'人工核对提问和讲师答复',
        questionIds:evidence.questions.map(q=>q.id),quoteIds:evidence.quotes.map(q=>q.id)}
      checkTopics(extracted,[topic])
      checkDraft(topic,script,publication)
      const draft={script,publication}
      verifyLesson(evidence,draft)
      update({topic,evidence,renderable:renderable===true,draft,phase:'editing',
        ...(assist?{model,look}:sharing?{look:{mode:'simple',hints:[],moves:[]}}:mode==='pages'?{look:{mode:'rich',hints:[],moves:[]}}:{})})
    },()=>choose(selection))
  }

  function dirty() {
    if (!state.draft || state.dirty) return
    if (state.evidence && (state.job || state.failedJob || state.phase==='submitting' || state.retry))
      local.retire?.(state.topic.id,state.draft.script.revision)
    cancel()
    update({phase: 'editing', error: '', dirty: true, busy: false, result: null, job: null, failedJob: null, retry: false})
  }

  function save(edits,look=state.look) {
    const draft = saveDraft(state.topic, state.draft, edits)
    if(state.evidence)verifyLesson(state.evidence,draft)
    if(state.evidence && draft.script.revision===state.draft.script.revision && JSON.stringify(look)!==JSON.stringify(state.look)){
      draft.publication.revision=++draft.script.revision
    }
    cancel()
    update({phase: 'editing', error: '', dirty: false, busy: false, draft, look:structuredClone(look), lookChosen:true, result: null, job: null, failedJob: null, retry: false})
  }

  function bump() {
    if (state.phase !== 'conflict') return
    const next = structuredClone(state.draft)
    next.script.revision++
    next.publication.revision = next.script.revision
    checkDraft(state.topic, next.script, next.publication)
    update({phase: 'editing', error: '', draft: next})
  }

  async function poll(call, parent) {
    const {job, draft} = state
    const deadline = new AbortController()
    const signal = AbortSignal.any([parent, deadline.signal])
    const timer = setTimeout(() => deadline.abort(), maxWait)
    const timeout = '查询超时，可继续查询此任务。'
    try {
      for (let n = 0; n < maxPolls; n++) {
        const data = await call('renders/' + encodeURIComponent(job.jobId), undefined, signal)
        signal.throwIfAborted()
        validateResult(data, job, draft)
        if (data.status === 'succeeded' || data.status === 'mock') {
          check(!mode || (mode === 'mock') === (data.status === 'mock'), '服务模式不匹配，请核对运行配置。')
          return update({phase: data.status, result: data})
        }
        update({phase: data.status})
        if (n + 1 < maxPolls) await pause(interval, signal)
      }
      throw Error(timeout)
    } catch (error) {
      if (deadline.signal.aborted) throw Error(timeout)
      throw error
    } finally {
      clearTimeout(timer)
    }
  }

  const resume = () => run('checking', poll, resume)
  async function submit(confirmed) {
    const {topic, draft, input, extracted, dirty, busy} = state
    if (!draft || confirmed !== true || dirty || busy || state.blocked || state.phase === 'conflict' ||
        (state.evidence && !state.renderable)) return
    const issue = formProblem(draft)
    if (issue) return update({phase: 'error', error: issue.message, retry: false, result: null})
    if (state.job) return resume()
    await run('submitting', async (call, signal) => {
      checkExtract(input, extracted)
      checkTopics(extracted, [topic])
      checkDraft(topic, draft.script, draft.publication)
      const job = await call('renders', state.evidence ? {draft,look:state.look,confirmed:draft.script.revision} : draft)
      signal.throwIfAborted()
      check(typeof job?.jobId === 'string' && job.jobId.trim() && job.revision === draft.script.revision,
        '任务编号或版本与确认稿不匹配。')
      const previous = state.failedJob
      if (previous && job.jobId !== previous.jobId && mode!=='v4') {
        // 后端同稿重交应复用任务。拒绝取新号的文件，重试只查询原号。
        update({job: previous, failedJob: null})
        throw Error('同稿重试返回了不同的任务编号。请核对服务，点重试仅查询原任务。')
      }
      update({job, failedJob: null, phase: 'checking'})
      await poll(call, signal)
    }, () => state.job ? resume() : submit(true))
  }

  return {
    get state() { return state },
    get localDraft() { return useLocal(state.input) },
    offline:()=>{
      const input=state.input
      if(state.busy||state.draft||!input)return
      load(input)
      return analyze()
    },
    load, continueDraft, analyze, recommend, select, choose, assess, backToTopics, dirty, save, bump, submit,revokeAI,
    teacher: teacherId => load({...state.input, teacherId}),
    retry: () => retryAction?.()
  }
}
export function createReviewStudio(extract, onChange) {
  return createStudio({extractOnly:true, onChange, api(name,input) {
    if (name !== 'extract') throw Error('本机核对不支持此操作。')
    return extract(input)
  }})
}

// 问题和答复只按相邻时间分组，相关性留给用户核对。
function groupReplies({questions,quotes}) {
  const teachers = new Set(quotes)
  const topics = []
  let pending = [], current, last
  const windowMs = 600000
  for (const row of [...questions,...quotes].sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))) {
    const at = Date.parse(row.at)
    if (!teachers.has(row)) {
      pending.push(row)
      current = null
      continue
    }
    if (!current || at-last > windowMs) {
      const near = pending.filter(q=>at-Date.parse(q.at)<=windowMs)
      pending = []
      current = near.length ? {
        id:'local-'+(topics.length+1), title:near[0].text, quoteIds:[],
        questionIds:near.map(q=>q.id),
        reason:'按时间匹配提问 '+near.map(q=>q.id).join('、')+'。请核对答复是否对应，尤其是补充条件。'
      } : null
      if (current) topics.push(current)
    }
    if (current) current.quoteIds.push(row.id)
    last = at
  }
  return {topics}
}

function quoteDraft({topic,extracted}) {
  const byId = new Map(extracted.quotes.map(q=>[q.id,q]))
  const scenes = topic.quoteIds.map((id,i)=>{
    const text = byId.get(id).text.replace(/[\u0000-\u001f]+/gu,' ')
    check(text.length<=500,'单条原话超过 500 字，请拆分后重试。')
    return {id:'scene-'+(i+1), text, quoteIds:[id], durationMs:Math.max(2200,300*text.length)}
  })
  return {script:{topicId:topic.id,revision:1,scenes},
    publication:{revision:1,title:topic.title,cover:topic.title,caption:scenes.map(s=>s.text).join(' '),tags:['课堂答疑']}}
}

export function localFlow({input,extracted,topic,draft,dirty}) {
  check(!dirty && topic && draft,'请先保存并核对稿件。')
  const ids = new Set([...topic.questionIds,...topic.quoteIds])
  const flow = {input:{teacherId:input.teacherId,messages:input.messages.filter(m=>ids.has(m.id))},
    extracted:{quotes:extracted.quotes.filter(q=>topic.quoteIds.includes(q.id)),
      questions:extracted.questions.filter(q=>topic.questionIds.includes(q.id)),questionIds:topic.questionIds},
    topics:[topic],...draft}
  checkExtract(flow.input,flow.extracted)
  checkTopics(flow.extracted,flow.topics)
  checkDraft(topic,draft.script,draft.publication)
  check(!formProblem(draft),'请检查口播和发布单。')
  return flow
}
