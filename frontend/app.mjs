import {prepareDownload, decodePreview} from './media.mjs'
import {createAPI} from './api.mjs'
import {pageAccess,showAccess} from './page-access.mjs'
import {applyChanges, formProblem} from './draft.mjs'
import {localFlow, createReviewStudio, createStudio, readInput, readRecordFile} from './studio.mjs'
import {board,saveJSON} from './selection.mjs'
import {inputKey,recordSegments,maskImportedTerm} from './intake.mjs'

const $ = id => document.getElementById(id)
// 仅在独立静态构建中启用，桌面包仍由原有服务处理。
const web = document.body.dataset.mode==='pages' ? await import('./pages/browser.mjs') : null
const webDesk=web?.deskSession()
const mock = document.body.dataset.mode === 'mock'
const params = new URLSearchParams(location.search)
const localReview = params.has('local-review')
if (localReview && document.body.dataset.review !== 'enabled') {
  $('start').hidden = true
  $('lead').textContent = '此版本未提供本机核对，请打开新版离线包。'
  throw Error('本机核对未开启')
}
const extractOnly = localReview || new URLSearchParams(location.search).has('extract-only')
let sampleText
const enabled = document.body.dataset.review === 'enabled'
const localExtract = async (input,signal=new AbortController().signal) => {
  if(document.body.dataset.lessons==='enabled'&&input.messages.length>250){
    const {runArchiveTask}=await import('./chat-import/organize.mjs')
    return runArchiveTask({kind:'evidence',input},signal)
  }
  const {extractAndVerify} = await import('/data-pipeline/extract.mjs')
  signal.throwIfAborted()
  return extractAndVerify(input)
}
const d3=document.body.dataset.d3==='enabled'
const lessons=document.body.dataset.lessons==='enabled' && !localReview
const codex=lessons&&document.body.dataset.codex==='enabled'&&!extractOnly
const assistAPI=codex?createAPI({v4:true,d3:true,timeout:155000}):null
let aiPanel
const visuals=lessons?await import('./storyboard.mjs'):null
const api=createAPI({v4:document.body.dataset.mode === 'v4',d3})
const local = enabled && !localReview ? {sample:web?null:readInput(await sample()),extract:localExtract} : null
if(lessons&&web){
  local.codex=!extractOnly
  local.request=(name,data,signal)=>aiPanel?aiPanel.request(name,data,signal):web.request(name,data,signal)
  local.rules=await import('/content-rules/screen/screen.mjs')
}else if(lessons){
  local.codex=codex
  local.extra=[readInput(await readLesson('/same-name.json'))]
  local.rules=await import('/content-rules/screen/screen.mjs')
  local.request=async (name,data,signal)=>{
    if(name==='script'||name==='ai/topics')data={...data,inputKey:await inputKey(studio.state.input)}
    if((name==='ai/topics'||data?.aiGrant)&&!pageAccess.has('text'))
      throw Object.assign(Error('GPT 文字授权已撤销。本次未发送，可用离线规则或重新允许。'),{code:'AI_CONSENT',status:403})
    const send=codex&&(name.startsWith('ai/')||data?.aiGrant)?assistAPI:api
    return send('lessons/'+name,data,signal)
  }
  local.forget=grant=>api('lessons/forget',{grant}).catch(()=>{
    message('已在此页清除本轮同意。未确认本机服务已撤销，请退出会话后重试。')
  })
  local.retire=(topicId,revision)=>api('lessons/retire',{topicId,revision}).catch(()=>{
    message('旧任务撤销未确认，请退出会话后重试。')
  })
}
const studio = localReview ? createReviewStudio(localExtract,render) : createStudio({local,api, onChange: render, mode: document.body.dataset.mode,
  extractOnly})
if (document.body.dataset.review === 'enabled') {
  const link = el('a','secondary',localReview ? '返回主流程' : '只核对原话')
  if (!localReview) {
    $('scope').textContent = '仅用合成记录。标准 JSON 可在本机选题、改稿和导出稿件。包内摄影、字幕和折纸合成课可生成视频。'
    $('lead').textContent = '选择聊天 JSON 和讲师，按提问时间整理答复，再逐条核对原话。'
  }
  link.href = localReview ? '/' : '/?local-review=1'
  $('start').before(link)
  link.id = 'switchReview'
}
if (lessons) {
  showAccess({el,button})
  pageAccess.listen((scope,allowed)=>{if(scope==='text'&&!allowed)studio.revokeAI()})
  $('mode').textContent='本机离线 · 规则编排'
  $('scope').textContent='仅处理有权使用的记录。核对讲师和匿名原话后，可在本机写稿、改稿并生成有声 MP4。'
  $('lead').textContent='把讲师在群里的回答，整理成有出处、可改稿的短视频。'
  const options=el('select')
  options.setAttribute('aria-label','选择合成练习')
  const courses=[['海报排版 · 手选原话','/intake/poster.json'],['录音底噪 · 推荐选题','/intake/record.json'],
    ['冻结表头 · 改短标题','/intake/sheet.json'],['同名播客 · D3 网关','/same-name.json']]
  for (const [text,url] of courses)options.append(new Option(text,url))
  const demo=document.querySelector('.demo')
  const summaries=[
    ['手选出处','从同名发言里找出讲师的做法，别漏掉落款条件。',['提问 l1','操作 l3','条件 l4']],
    ['核对推荐','检查录音底噪的推荐依据，试着调整选题优先级。',['提问 rQ','操作 rT','条件 rC']],
    ['精简标题','改短选题标题，保留冻结首行和取消冻结的方法。',['提问 fQ','操作 fT','排除代答']],
    ['核对身份','两人昵称相同。先用编号区分讲师，再核对脚本和成片。',['同名播客','指定讲师','独立网关']]
  ]
  const tip=el('p')
  const keys=el('div','lesson-keys')
  const description=el('div','lesson-tip',tip,keys)
  description.setAttribute('aria-live','polite')
  options.onchange=()=>{
    const [,info,steps]=summaries[options.selectedIndex]
    tip.textContent=info
    keys.replaceChildren(...steps.map(text=>el('span','',text)))
  }
  options.onchange()
  demo.replaceChildren(el('div','sample-copy',el('div','eyebrow','合成练习 · 本机可出片'),
    el('h2','','先试一节课'),options,description,
    button('载入练习 →',()=>importText(()=>readLesson(options.value),options.selectedOptions[0].text))))
  const exit=button('退出会话',()=>leaveDraft(async()=>{
    try{
      ++loadId
      pageAccess.clear()
      stopMedia()
      chat?.reset()
      if(web){location.replace('/');return}
      const r=await fetch('/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})
      if(!r.ok)throw Error()
      location.replace('/')
    }catch{message('退出未完成，请关闭启动窗口以结束本机会话。')}
  }),'text-button')
  document.querySelector('.tools').append(exit)
  $('guide').querySelector('.actions a').href='/intake/poster.json'
  $('guide').querySelector('.actions a').download='poster.json'
  $('guide').querySelector('ol').replaceChildren(...[
    codex?'先登录电脑上的 Codex，点「连接我的 GPT」。检查登录不调用模型，「验证模型」用一次虚构日期请求确认 GPT‑6.3 会响应。':'如需 GPT‑6.3，请双击 Start-WeChat.cmd。此窗口可在本机识字、核对、试用。',
    '先允许本机查找，再输入群名，停顿后自动导入。可点「日期范围」调整时间，重名时选群。仅能读取已获准的可读记录，无法打开微信加密库。',
    '可读文件支持以群名命名的 TXT、JSON、CSV、普通 SQLite 或配套清单。微信加密数据库无法直接读取。JSON、粘贴和合成课在「其他方式」中。',
    '核对讲师、时间和匿名原话。自带记录可在本页授权，无需重开。用 GPT 须另行勾选同意，也可直接选离线规则。首次试用可选「其他方式 → 试用合成对话」，讲师选小禾。',
    '确认发送范围后提取选题，核对提问和讲师原话。定题后检查脚本、分镜和发布单，确认后在本机导出 MP4。字幕节奏可以另行请 GPT 复核。'
  ].map(text=>el('li','',text)))
}
if (localReview) {
  $('mode').textContent = '本机核对'
  $('scope').textContent = '只用合成数据。提取在浏览器内完成，不提交聊天内容，不生成视频。'
  $('lead').textContent = '导入标准 JSON，选择讲师，核对原话及可能相关的提问。'
  $('fileTab').textContent = '选择文件'
  const steps = document.querySelectorAll('.steps li')
  steps[1].lastChild.textContent = '核对原话'
  steps[2].remove()
  steps[3].remove()
  $('guide').querySelector('ol').replaceChildren(el('li','','导入标准 JSON，选择讲师，逐条核对提问和原话。'))
}
let filename = ''
let loadId = 0
let lastStep = 1
let chat,chatLoaded=false
if(lessons){
  const {chatPanel}=await import('./chat-import/panel.mjs')
  if(!extractOnly)visuals.directorHome?.({el,button})
  chat=chatPanel({el,button,codex,extract:localExtract,api:(path,data,signal)=>
    (codex&&path.startsWith('lessons/ai/')?assistAPI:api)(path,data,signal),open:kind=>tab(false,true,kind),accept:input=>{
    tab(false)
    filename='导入记录 · 已核对匿名讲师'
    chatLoaded=true
    $('raw').value=''
    studio.load(input)
    $('title').focus()
  }})
  $('fileTab').textContent='JSON 文件'
  $('pasteTab').textContent='粘贴 JSON'
  if(web&&!extractOnly){
    aiPanel=web.setup({el,button,studio})
  }else if(codex){
    const {mount}=await import('./codex/panel.mjs')
    aiPanel=mount({el,button,studio,api:assistAPI})
    $('mode').textContent='GPT‑6.3 可选'
    $('scope').textContent='导入不会自动联网。本页授权后，点击选题或写稿才会发送所需文字。关闭、退出或撤销后失效。MP4 在本机生成。'+(document.body.dataset.media?'分析参考片可选附四张缩略图，不发送原片或声音。':'成片抽帧单独授权。')
  }else{
    $('scope').append(' 需要 GPT‑6.3 协助时，请用 Start-Codex.cmd 打开同一创作台。')
  }
}

// 所有导入内容和服务回包均以文本节点展示。
function el(tag, cls, ...children) {
  const node = document.createElement(tag)
  if (cls) node.className = cls
  node.append(...children)
  return node
}

function button(text, action, cls = 'primary', disabled = false) {
  const node = el('button', cls, text)
  node.type = 'button'
  node.disabled = disabled
  node.onclick = action
  return node
}

function message(text = '', retry = null, tone = 'warn') {
  const notice = $('notice')
  notice.replaceChildren(el('span', '', text))
  if (retry) notice.append(button('重试', retry, 'text-button'))
  notice.className = tone
  notice.hidden = !text
}

async function sample() {
  if (!sampleText) {
    const res = await fetch('/sample', {signal: AbortSignal.timeout(10000)})
    if (!res.ok) throw Error('读取样例失败，请检查本地服务。')
    sampleText = await res.text()
  }
  return sampleText
}

async function readLesson(path) {
  const response=await fetch(path,{signal:AbortSignal.timeout(10000),redirect:'error'})
  if(!response.ok)throw Error('读取合成课失败，请检查离线包。')
  return response.text()
}

async function importText(getText, name) {
  chat?.reset()
  chatLoaded=false
  const id = ++loadId
  message('正在读取群聊…', null, 'info')
  try {
    const text = await getText()
    if (id !== loadId) return
    let input
    try { input = readInput(text) } catch (error) {
      message(error.message)
      return
    }
    filename = name
    $('raw').value = ''
    const saved=lessons?JSON.parse(text.trim()):null
    studio.load(input,saved?.cards?saved:undefined)
    $('title').focus()
  } catch (error) {
    if (id !== loadId) return
    message(error.name === 'TimeoutError' ? '读取超时，请重试。' : error.message,
      () => importText(getText, name))
  }
}

function chooseFile(file) {
  if (!file) return
  loadId++
  if (!file.name.toLowerCase().endsWith('.json')) return message('请选择 JSON 文件。')
  importText(() => readRecordFile(file), file.name)
}

function tab(paste,showChat=false,kind) {
  loadId++
  message()
  chatLoaded=false
  chat?.show(showChat,kind||(showChat?'group':paste?'text':'file'))
  if(showChat)$('raw').value=''
  $('fromFile').hidden = paste||showChat
  $('fromText').hidden = !paste
  $('fileTab').setAttribute('aria-pressed', String(!paste&&!showChat))
  $('pasteTab').setAttribute('aria-pressed', String(paste))
  if (paste) $('raw').focus()
}

$('fileTab').onclick = () => tab(false)
$('pasteTab').onclick = () => tab(true)
if(chat){
  document.querySelector('.steps li').lastChild.textContent='导入记录'
  document.querySelector('#guide li').textContent='按群名、日期和发言人查找，或拖入 HTML、Markdown、CSV、TXT 或微信分享 ZIP。先选单群，再选讲师就能保留学员提问。核对讲师和脱敏原话后再继续。JSON 在右上角「其他方式」。'
  tab(false,true)
  chat.startShare()
  web?.guide(el)
}
if($('sample'))$('sample').onclick = () => importText(sample, '摄影样例 A')
$('parse').onclick = () => importText(() => $('raw').value, '粘贴的记录')
$('drop').onclick = () => $('file').click()
$('file').onchange = () => {
  chooseFile($('file').files[0])
  $('file').value = ''
}
$('drop').ondragover = e => {
  e.preventDefault()
  $('drop').classList.add('over')
}
$('drop').ondragleave = () => $('drop').classList.remove('over')
$('drop').ondrop = e => {
  e.preventDefault()
  $('drop').classList.remove('over')
  chooseFile(e.dataTransfer.files[0])
}

async function guide() {
  $('guide').showModal()
  $('example').textContent = '正在读取示例…'
  try {
    const {teacherId, messages} = readInput(lessons ? await readLesson('/intake/poster.json') : await sample())
    $('example').textContent = JSON.stringify({teacherId, messages:lessons?messages:messages.slice(-1)}, null, 2)
  } catch {
    $('example').textContent = '消息字段为 id、speakerId、at、text。'
  }
}
$('format').onclick = $('help').onclick = guide

function leaveDraft(action) {
  if (studio.state.draft && !window.confirm('离开会清除当前稿件和导出状态，继续吗？')) return
  action()
  $('title').focus()
}
$('reset').onclick = () => leaveDraft(() => {
  loadId++
  tab(false,!!chat)
  studio.load(null)
})

function source(m, label) {
  return el('div', 'source',
    el('div', 'meta', el('strong', '', label + ' · ' + m.speakerId), el('code', '', m.id), el('time', '', m.at)),
    el('p', 'verbatim', m.text))
}

const slices=new WeakMap()
function preview(s) {
  const {messages, teacherId} = s.input
  const whole=slices.get(s.input)??messages
  const ids = new Set(whole.map(m => m.speakerId))
  function loadScope(teacherId,rows){
    const input={teacherId,messages:rows}
    if(whole!==rows)slices.set(input,whole)
    studio.load(input)
  }
  const select = el('select')
  select.append(new Option('选择说话人编号', ''))
  for (const id of ids) select.append(new Option(id, id))
  if (teacherId && !ids.has(teacherId)) select.append(new Option(teacherId + '（未出现）', teacherId))
  select.value = teacherId
  select.disabled = chatLoaded
  select.onchange = () => loadScope(select.value,messages)
  const list = el('div', 'messages')
  for (const row of messages) list.append(source(row, row.speakerId === teacherId ? '讲师' : '群成员'))
  const left = el('div', 'panel pad', el('div', 'section-title', el('h2', '', lessons?'核对脱敏内容':'原始记录'),
    el('span', 'muted', messages.length + ' 条消息')), list)
  const right = el('aside', 'panel pad stack', el('h2', '', '选择目标讲师'),
    el('div', 'file-label', filename), el('label', '', '讲师 ID', select),
    el('p', 'muted', chatLoaded?'已按发言人编号区分。更换讲师请重新导入记录。':'按说话人编号识别讲师。选择后，请核对原始记录中的发言。'),
    button(s.busy ? '正在提取…' : (localReview ? '提取原话 →' : '提取选题 →'), studio.analyze, 'primary', !teacherId || s.busy))
  if(lessons&&!extractOnly){
    const term=el('input')
    term.id='maskTerm'
    term.autocomplete='off'
    term.spellcheck=false
    term.maxLength=120
    term.placeholder='例如客户姓名或公司名'
    const info=el('p','muted','逐字隐藏整份记录正文中的相同文字，不改动原文件。恢复原文请重新导入。')
    info.setAttribute('role','status')
    const apply=button('隐藏匹配文字',()=>{
      try{
        const {rows,count}=maskImportedTerm(whole,term.value)
        const selected=new Set(messages.map(m=>m.id))
        const input={teacherId,messages:whole===messages?rows:rows.filter(m=>selected.has(m.id))}
        if(input.messages!==rows)slices.set(input,rows)
        term.value=''
        studio.load(input)
        message('已在 '+count+' 条消息中隐藏指定文字。请核对新内容后再选题。',null,'success')
      }catch(e){info.textContent=e.message;term.focus()}
    },'secondary',s.busy)
    apply.id='maskApply'
    const extra=el('details','chat-help',el('summary','','还有人名或隐私？补充脱敏'),
      el('div','stack',el('label','','要隐藏的原文',term),info,apply))
    extra.id='maskMore'
    term.disabled=s.busy
    term.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply.click()}}
    list.before(extra)
    right.addEventListener('click',event=>{
      if(!term.value.trim()||!event.target.closest('button'))return
      event.preventDefault()
      event.stopPropagation()
      extra.open=true
      info.textContent='请先点「隐藏匹配文字」，或清空输入框后再继续。'
      term.focus()
    },true)
    const segments=recordSegments(whole)
    const anchor=right.querySelector('button')
    if(segments.length>1){
      const range=el('select')
      range.id='courseRange'
      range.disabled=s.busy
      range.add(new Option('全部 '+whole.length+' 条','all'))
      let start=1
      segments.forEach((part,index)=>{
        const end=start+part.length-1
        range.add(new Option('第 '+start+'–'+end+' 条 · '+part[0].at.slice(5,16).replace('T',' '),String(index)))
        if(whole!==messages&&part[0]===messages[0]&&part.length===messages.length)range.value=String(index)
        start=end+1
      })
      range.onchange=()=>{if(range.value!=='picked')loadScope(teacherId,range.value==='all'?whole:segments[Number(range.value)])}
      anchor.before(el('label','','本次选题范围',range),el('p','muted','原文件不变。资料过长时可选一段，切换后请重新核对。'))
      if(web)anchor.before(web.rangeControls({el,button,whole,messages,range,busy:s.busy,choose:rows=>loadScope(teacherId,rows)}))
    }
    const count=messages.filter(m=>m.speakerId===teacherId).length
    if(count===messages.length)anchor.before(el('p','muted','只有讲师发言，将按「讲师主动分享」整理，不添加学员提问。'))
    if(!count&&teacherId)anchor.before(el('p','warn','这一段没有目标讲师，请换一段或检查讲师编号。'))
  }
  return el('div', 'columns preview', left, right)
}

function extractReview(s) {
  const quotes = s.extracted.quotes.map(row => source(row, '讲师原话'))
  const questions = s.extracted.questions.map(row => source(row, '提问人'))
  const left = el('section', 'panel pad stack',
    el('div', 'section-title', el('h2', '', '讲师原话'), el('span', 'muted', quotes.length + ' 条引用')),
    ...quotes)
  if (localReview) left.append(button('重选讲师', () => studio.load(s.input), 'secondary'))
  const right = el('aside', 'panel pad stack',
    el('div', 'section-title', el('h2', '', '提问来源'), el('span', 'muted', questions.length + ' 条提问')),
    ...questions)
  if (localReview && !questions.length) right.append(el('p','muted','没有找到相关提问，请人工核对上下文。'))
  return el('div', 'columns choices', left, right)
}

function quotes(s, topic) {
  const data = new Map(s.extracted.quotes.map(q => [q.id, q]))
  return topic.quoteIds.map(id => source(data.get(id), '讲师'))
}

function choices(s) {
  if(s.review)return board(s,studio,{el,button,source,aiPanel})
  const topics = el('div', 'stack')
  for (const topic of s.topics) {
    const details = el('details', 'proof', el('summary', '', '核对讲师原话 · ' + topic.quoteIds.join('、')),
      ...quotes(s, topic))
    const writing = s.phase === 'writing' && s.topic?.id === topic.id
    topics.append(el('article', 'panel pad stack', el('h2', '', topic.title),
      el('div', 'reason', el('strong', '', '推荐理由'), el('p', '', topic.reason)), details,
      button(writing ? '正在生成口播…' : '选用并生成脚本 →', () => studio.select(topic.id), 'primary', writing)))
  }
  const questions = s.extracted.questions
  const aside = el('aside', 'panel pad stack', el('h2', '', '提问来源'),
    el('p', 'muted', questions.length + ' 条提问 · ' + s.topics.length + ' 个选题'),
    ...questions.map(q => source(q, '提问人')),
    button('重选讲师', () => studio.load(s.input), 'secondary'))
  return el('div', 'columns choices', topics, aside)
}

function field(label, value, rows = 1) {
  const input = el(rows > 1 ? 'textarea' : 'input')
  if (rows > 1) input.rows = rows
  input.value = value
  input.oninput = () => {
    studio.dirty()
    const invalid = $('work').querySelector('[aria-invalid="true"]')
    if (invalid) {
      invalid.removeAttribute('aria-invalid')
      invalid.removeAttribute('aria-describedby')
      $('fieldError')?.remove()
    }
    $('saveText').textContent = '有未保存修改'
  }
  const initial = input.value
  return {input, change: () => input.value === initial ? undefined : input.value,
    label: el('label', '', label, input)}
}

function refreshReviewAction() {
  const review = $('review')
  if (!review || !studio.state.dirty) return
  const ready = !!web || $('mediaDesk')?.dataset.previewReady === 'true'
  review.disabled = !ready
  review.textContent = ready ? '保存并核对导出 →' : '核对并导出 →'
}

function editor(s) {
  const {script, publication} = s.draft
  const lines = script.scenes.map((scene, i) => field('分镜 ' + (i + 1) + '　' + scene.durationMs / 1000 +
    ' 秒　·　引用 ' + scene.quoteIds.join('、'), scene.text, 3))
  const shots=s.evidence && s.renderable?visuals.storyboard(s,lines,studio,{el,button}):null
  shots?.desk?.addEventListener('preview-ready-change', refreshReviewAction)
  const pub = {
    title: field('标题', publication.title),
    cover: field('封面文案', publication.cover),
    caption: field('简介', publication.caption, 3),
    tags: field('标签（至少一个，用顿号分隔）', publication.tags.join('、'))
  }
  if (s.evidence) {
    pub.title.input.readOnly=true
    pub.title.label.append(el('small','muted','标题已定，改题请返回选题。'))
  }
  function highlightProblem(changes) {
    const problem = formProblem(changes)
    if (problem) {
      const target = (lines[problem.field] || pub[problem.field]).input
      $('fieldError')?.remove()
      const warning = el('span', 'field-error', problem.message)
      warning.id = 'fieldError'
      warning.setAttribute('role', 'alert')
      target.after(warning)
      target.setAttribute('aria-invalid', 'true')
      target.setAttribute('aria-describedby', warning.id)
      $('saveText').textContent = '请检查标出的内容'
      target.focus()
      return true
    }
    return false
  }
  function persist(andReview) {
    if (!save.isConnected || studio.state.draft !== s.draft) return
    try {
      const fields = Object.fromEntries(Object.entries(pub).map(([key, entry]) => [key, entry.change()]))
      const changes = applyChanges(s.draft, lines.map(line => line.change()), fields)
      if (highlightProblem(changes)) return
      studio.save(changes,shots?.current())
      if (andReview) {
        showReview(studio.state)
        return
      }
      const version = studio.state.draft.script.revision
      message(version === script.revision ? '内容没有变化，已保留原版本。' :
        '已保存为 v' + version + '，请核对发布单和讲师原话。', null, 'info')
      $('review').focus({preventScroll: true})
    } catch (e) {
      $('saveText').textContent = e.message
      $('saveText').setAttribute('role', 'alert')
    }
  }
  const save = button('保存改稿', () => persist(false), 'secondary', true)
  save.id = 'save'
  const review = button('核对并导出 →', () => {
    if (studio.state.dirty) {
      if (web || shots?.desk?.dataset.previewReady === 'true') persist(true)
      return
    }
    if (!highlightProblem(studio.state.draft)) showReview(studio.state)
  })
  review.id = 'review'
  const saveText = el('span', 'muted', '已保存 v' + script.revision)
  saveText.id = 'saveText'
  const left = el('section', 'panel pad stack',
    el('div', 'section-title', el('h2', '', '口播脚本'), el('span', 'version', 'v' + script.revision)),
    el('div', 'proof open', ...(s.evidence?.questions.length?[el('h3','','提问与原话'),...s.evidence.questions.map(q=>source(q,'提问'))]:[el('h3','','讲师原话')]), ...quotes(s, s.topic)),
    ...lines.map(f => f.label))
  const right = el('aside', 'panel pad stack',
    el('div', 'section-title', el('h2', '', '发布单'), el('span', 'version', 'v' + publication.revision)),
    ...Object.values(pub).map(f => f.label))
  let rail=right
  if(web){
    const panel=webVideo(s,true)
    rail=web.editRail({el,button,shots,right,panel})
    const jump=button('去配图与预演 ↓',()=>{
      const target=rail.querySelector('.web-export,.web-unsaved')
      target?.scrollIntoView({block:'start',behavior:'smooth'})
    },'secondary web-jump')
    left.children[0].after(jump)
  }else if(shots)right.append(shots.panel)
  return el('div', '', ...(shots?.director?[shots.director]:[]),el('div', 'columns writing', left, rail),
    ...(shots?.desk?[shots.desk]:[]),
    el('div', 'bottom-bar', button('返回选题', () => leaveDraft(studio.backToTopics), 'text-button'),
      saveText, save, review))
}

function summary(s) {
  const {script, publication: p} = s.draft
  const selected=visuals?.materials?.(s,{el,button})
  const sections = script.scenes.map((scene, i) =>
    el('div', 'source', el('div', 'meta', '分镜 ' + (i + 1) + '　·　' + (selected?'':scene.durationMs / 1000 + ' 秒　·　') +
      scene.quoteIds.join('、')), el('p', 'verbatim', scene.text)))
  return el('section', 'panel pad stack',
    el('div', 'section-title', el('h2', '', '口播脚本'), el('span', 'version', 'v' + script.revision)),
      ...(selected?[selected]:[]),
    ...sections,
    el('details', 'proof', el('summary', '', '复核提问及讲师原话'), ...(s.evidence?.questions||[]).map(q=>source(q,'提问')), ...quotes(s, s.topic)),
    el('div', 'section-title', el('h2', '', '发布单'), el('span', 'version', 'v' + p.revision)),
    ...[['标题', p.title], ['封面', p.cover], ['简介', p.caption], ['标签', p.tags.join('、')]]
      .map(([label, value]) => el('div', 'pair', el('strong', '', label), el('span', 'verbatim', value))))
}

const progress = {submitting: '正在提交确认稿…', checking: '正在查询任务…',
  queued: '任务已排队', running: '正在生成视频…'}

let activeMedia
function stopMedia() {
  webDesk?.clear()
  activeMedia?.abort()
  activeMedia = undefined
}

async function localFiles(s,signal) {
  const flow=localFlow(s)
  const reply=await fetch('/local-video',{method:'POST',redirect:'error',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:flow.script.revision,flow})})
  if (reply.status===422) throw Error('只支持包内合成课及其确认改稿，每镜最多 80 字。')
  if (!reply.ok || reply.headers.get('content-type')!=='video/mp4') throw Error('本机渲染未完成，请检查语音、时长和渲染任务。')
  const blob=await reply.blob()
  signal.throwIfAborted()
  const video=URL.createObjectURL(blob)
  const publication=URL.createObjectURL(new Blob([JSON.stringify(flow.publication,null,2)],{type:'application/json'}))
  signal.addEventListener('abort',()=>{ URL.revokeObjectURL(video); URL.revokeObjectURL(publication) },{once:true})
  return {video,publication,bytes:blob.size,stem:'shijin-'+flow.script.topicId+'-v'+flow.script.revision}
}

function showDownloads(panel,s,version,local=false) {
  const operation = new AbortController()
  activeMedia = operation
  const {signal} = operation
  const output = el('div','stack',el('p','progress','正在核对成片文件…'))
  output.setAttribute('aria-live','polite')
  panel.append(output)
  const video = el('video','video')
  video.controls = true
  video.playsInline = true
  const wide=['cinema','comic'].includes(s.look?.film?.id)
  if(wide)video.classList.add('film-wide')
  video.setAttribute('aria-label',(wide?'横屏成片 ':'竖屏成片 ') + version)
  function failed(error) {
    if (signal.aborted) return
    stopMedia()
    output.replaceChildren(el('p','warn media-error',error.message),
      local ? button('返回核对',()=>render(s),'secondary') : button('重新查询此任务',() => studio.submit(true),'secondary'))
  }
  async function load() {
    const files = local ? await localFiles(s,signal) : await prepareDownload(s.result,{signal})
    signal.throwIfAborted()
    output.replaceChildren(el('p','progress','正在检查视频能否播放…'),video)
    const duration = await decodePreview(video,files.video,signal,15000,wide)
    signal.throwIfAborted()
    const link = el('a','primary','下载 MP4 · ' + version)
    link.href = files.video
    link.download = files.stem + '.mp4'
    const sheet = el('a','secondary','下载发布单 · ' + version)
    sheet.href = files.publication
    sheet.download = files.stem + '.json'
    video.addEventListener('error',() => failed(Error('播放中断，请重新查询。')),{once:true,signal})
    output.replaceChildren(el('strong','success','成片已就绪 · ' + version),video,
      el('span','muted',(wide?'16:9 横屏 · ':'9:16 竖屏 · ') + duration + ' · ' + (files.bytes / 1048576).toFixed(2) + ' MB'),link,sheet)
  }
  load().catch(failed)
}

function webVideo(s,editing){
  try{
    return webDesk.get(s,(signal,settings)=>web.exportPanel(s,{el,button,saveJSON,localFlow,signal,settings,
      back:()=>showEditor(studio.state),link:aiPanel})).show(editing)
  }catch{
    const error=el('section','panel pad stack web-unsaved',el('h2','','画面与声音'),
      el('p','warn','这版口播无法分镜。请核对标点并缩短到 40 个短句以内，再保存。'))
    if(!editing)error.append(button('返回改稿',()=>showEditor(studio.state),'secondary'))
    return error
  }
}

function exportPanel(s) {
  if(web)return webVideo(s,false)
  const version = 'v' + s.draft.script.revision
  const panel = el('aside', 'panel pad stack', el('h2', '', '导出状态'))
  if(s.evidence && s.renderable)panel.append(el('p','muted',visuals.themes[s.look.mode]+' · 本机配音 · 成片时长按实际朗读调整'))
  if (s.evidence && !s.renderable) {
    panel.append(el('p','warn','这份记录还没有出片授权，可下载稿件。要生成 MP4，请返回选题，核对原话并确认本机出片。'))
  } else if (studio.localDraft && !s.evidence) {
    const checkbox = el('input')
    checkbox.type = 'checkbox'
    const save = button('下载本机稿件 '+version, () => {
      if (!checkbox.checked) return
      try {
        const link = el('a')
        link.href = URL.createObjectURL(new Blob([JSON.stringify(localFlow(s),null,2)],{type:'application/json'}))
        link.download = 'shijin-local-'+s.topic.id+'-'+version+'.json'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      } catch (e) { message(e.message) }
    }, 'primary', true)
    const generate = button('生成本机 MP4 '+version,()=>{
      if (!checkbox.checked) return
      generate.disabled = true
      checkbox.disabled = true
      generate.textContent = '本机合成中，请稍候…'
      generate.hidden = true
      showDownloads(panel,s,version,true)
    },'primary',true)
    checkbox.onchange = () => {save.disabled = generate.disabled = !checkbox.checked}
    panel.append(el('p','muted','稿件含所选提问和讲师原话、时间、编号、分镜及发布单。包内字幕和折纸合成课可在此电脑生成有声视频，其他记录仅下载稿件。'),
      el('label','check',checkbox,'已核对问题、出处、操作步骤和限制条件'),generate,save)
  } else if (s.phase === 'mock') {
    panel.append(el('strong', 'success', '模拟提交完成 · ' + version),
      el('p', '', '已核对回传的口播与发布单。本次没有生成视频。'))
  } else if (s.phase === 'succeeded' && !mock && !s.busy) {
    showDownloads(panel,s,version)
  } else if (s.phase === 'conflict') {
    panel.append(el('p', '', '这个版本已提交过不同内容。请另存为新版本，再次核对。'),
      button('另存为 v' + (s.draft.script.revision + 1), studio.bump))
  } else if (s.busy) {
    panel.append(el('p', 'progress', progress[s.phase] || '正在处理…'))
  } else if (s.blocked) {
    panel.append(el('p','muted','当前会话无法再提交。请先保存带出处的稿件，再核对会话和额度。'))
  } else if (s.phase === 'error' && s.retry) {
    panel.append(el('p', '', s.job ? '可以继续查询原任务。' : '可重试已确认的同一份稿件。'))
  } else {
    const checkbox = el('input')
    checkbox.type = 'checkbox'
    const submit = button(s.phase === 'error' ? '重新提交 ' + version : '确认提交 ' + version,
      () => studio.submit(checkbox.checked), 'primary', true)
    checkbox.onchange = () => { submit.disabled = !checkbox.checked }
    panel.append(el('p', 'muted', mock ? '本次仅模拟提交，不生成视频。' : '确认后将按此版本生成竖屏视频与发布单。'),
      el('label', 'check', checkbox, '我已核对原话、口播和发布单 ' + version), submit)
  }
  const visibleJob = s.job || s.failedJob
  if (s.evidence && !s.busy) {
    panel.append(button('下载含出处的稿件 · '+version,()=>saveJSON(localFlow(s),'shijin-source-'+version+'.json'),'secondary'))
  }
  if (visibleJob) panel.append(el('small', 'job', (s.failedJob ? '原任务编号 ' : '任务编号 ') + visibleJob.jobId))
  panel.append(button('返回编辑', () => showEditor(studio.state), 'secondary'))
  return panel
}

let reviewing = false
function showReview(s) {
  reviewing = true
  render(s)
}

function showEditor(s) {
  reviewing = false
  render(s)
}

let editorDraft
function render(s) {
  if(web)webDesk.sync(s)
  else stopMedia()
  aiPanel?.refresh(s)
  if (!s.draft) reviewing = false
  if (s.dirty) {
    // 保留正在输入的 DOM 和光标，任何编辑立即令旧结果与确认失效。
    $('save').disabled = false
    $('saveText').textContent = '有未保存修改'
    refreshReviewAction()
    message()
    return
  }
  const extractReviewing = extractOnly && s.extracted && s.phase === 'extracted'
  const step = extractReviewing ? 2 : s.draft ? (reviewing ? 4 : 3) : s.review||s.topics.length ? 2 : 1
  const title = step === 1 ? (s.input ? '核对群聊记录' : lessons?'导入记录':'导入群聊记录')
    : step === 2 ? (extractReviewing ? '核对提取结果' : '选择一个选题')
    : step === 3 ? '编辑口播与发布单' : '核对并导出'
  const lead = step === 1 ? (s.input ? '核对记录和目标讲师后，提取有原话依据的选题。'
    : '从讲师的答疑和分享中，找到值得做成短视频的选题。')
    : step === 2 ? (extractReviewing ? '逐条核对讲师原话、时间、消息编号和提问来源。当前不会请求选题服务。'
      : '展开出处核对讲师原话，选用一条生成脚本。') : s.topic.title
  if (local) $('mode').textContent = studio.localDraft ? '本机规则草稿' : '离线联调'
  if(lessons)$('mode').textContent=s.input && !studio.localDraft?'D3 网关 · 离线模拟':'本机离线 · 规则编排'
  if(web&&lessons)$('mode').textContent=aiPanel?.connected?
    (s.model?'GPT‑6.3 · 本机稿件':s.assist?'GPT‑6.3 · 选题':'已连接 · GPT‑6.3'):'浏览器版 · 规则编排'
  if(codex)$('mode').textContent=s.model?'GPT‑6.3 初稿':s.assist?'GPT‑6.3 选题':s.aiRequested&&s.busy?'GPT‑6.3 处理中':s.review?'本机离线':'GPT‑6.3 可选'
  $('title').textContent = title
  $('lead').textContent = s.review && step===2 ? (s.review.questions.length?'按原始编号核对问题、做法和条件，核对后再生成脚本。':'讲师主动分享 · 选择有出处的原话，保留适用条件。') : localReview
    ? '在浏览器内提取。提问可能与答复无关，请按时间和原文核对。' : lead
  if ($('switchReview')) $('switchReview').hidden = !!s.input
  $('start').hidden = !!s.input
  $('reset').hidden = !s.input
  Array.from(document.querySelectorAll('.steps li')).forEach((item, i) => {
    item.classList.toggle('done', i + 1 < step)
    if (i + 1 === step) item.setAttribute('aria-current', 'step')
    else item.removeAttribute('aria-current')
  })
  message(localReview && s.phase === 'empty' ? '没有找到有效讲师原话，请核对讲师编号。' : s.phase === 'empty' ? '没有可用选题。请换一位讲师或导入含有效答复的记录。' : s.error,
    s.retry ? studio.retry : null)
  if (step === 3 && editorDraft === s.draft) return
  editorDraft = step === 3 ? s.draft : undefined
  if (s.input) {
    const page = step === 1 ? preview(s) : extractReviewing ? extractReview(s) : step === 2 ? choices(s) : step === 3 ? editor(s) :
      el('div', 'columns review', summary(s), exportPanel(s))
    $('work').replaceChildren(page)
    if(aiPanel){
      if(step===1&&!s.busy)aiPanel.preview(page.querySelector('aside'),s)
      if(step===3&&s.model)aiPanel.editor(page,s)
      if(step===4&&!s.busy&&(s.model||s.look?.preview)&&s.phase==='succeeded')aiPanel.audit(page.querySelector('aside'),s)
    }
  } else $('work').replaceChildren()
  if (lastStep !== step) {
    $('title').focus({preventScroll: true})
    window.scrollTo(0, 0)
    lastStep = step
  }
}
