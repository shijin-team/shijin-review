// 先等创作台挂载完毕。外观只装饰现有 DOM，不接触 studio、凭据或生成接口。
import '../app.mjs'
import { choices, initialChoice, resolveSkin, preferenceStore } from './prefs.mjs'

const root = document.documentElement
const find = selector => document.querySelector(selector)
const section = find('#start')
const practice = find('.demo select')
const bar = find('.bar')
const tools = find('.tools')
const stages = find('.steps')
const reviewLink = find('#switchReview')
const modelBar = find('.ai-bar')
const store = preferenceStore(window)
const system = matchMedia('(prefers-color-scheme: dark)')
const colors = find('meta[name=color-scheme]')
let committed = initialChoice(location.search, store.read())
let pending = committed

function node(tag, cls, ...children) {
  const item = document.createElement(tag)
  if (cls) item.className = cls
  item.append(...children)
  return item
}

const shapes = {
  palette:'M12 3a9 9 0 1 0 0 18h1a1.8 1.8 0 0 0 1.25-3.1c-1.06-1-1.15-3.1.98-3.1H18A3.9 3.9 0 0 0 22 11C22 6.8 17.3 3 12 3ZM7 12.8h.1M9 8.6h.1M13.4 7.4h.1M17.3 10.2h.1',
  close:'M6 6l12 12M6 18 18 6',
  arrow:'m5 12 14 0m-6-6 6 6-6 6',
  tick:'m4.5 12 5 5L20 6.5',
  file:'M6 3h8l4.5 4.5V21H6zM14 3v5h4M9 12h6m-6 4h4',
  paste:'M9 5H5v16h14V5h-4M9 3h6v4H9zm0 9h6m-6 4h4',
  chat:'M3 11a8.9 7.6 0 1 1 4.4 6.7L3 19l1.4-4.1A7 7 0 0 1 3 11zm5.5 0h.1m3.3 0h.1m3.3 0h.1',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  spark:'M12 1q1 10 11 11-10 1-11 11Q11 13 1 12 11 11 12 1Z',
  upload:'M12 16V3M6.8 8.2 12 3l5.2 5.2M4 14v5.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V14',
  exit:'M11 4H4v16h7m-1-8h11m-4-4 4 4-4 4',
  grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  edit:'m4 15 11-11 5 5L9 20l-6 1 1-6ZM12 7l5 5',
  done:'M5 4h14v16H5zM9 12l2 2 4-5',
  chevron:'m6 9 6 6 6-6'
}
function icon(type, cls='') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  const path = document.createElementNS(svg.namespaceURI,'path')
  for (const [name,value] of Object.entries({
    viewBox:'0 0 24 24', 'aria-hidden':'true', class:'sj-icon '+cls,
    fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'
  })) svg.setAttribute(name,value)
  path.setAttribute('d',shapes[type])
  svg.append(path)
  return svg
}
function action(cls, ...children) {
  const button = node('button',cls,...children)
  button.type='button'
  return button
}

// 记录静态控件原来的位置。切换外观时不移动工作区、输入框或视频。
function marker(element) {
  if (!element) return
  const spot = document.createComment('appearance')
  element.before(spot)
  return () => { if (spot.nextSibling !== element) spot.after(element) }
}
const restoreStages = marker(stages)

function decorate() {
  find('.brand').prepend(node('span','sj-symbol',icon('spark')))
  const exit = [...tools.querySelectorAll('button')].find(button=>button.textContent==='退出会话')
  if (exit) {
    exit.setAttribute('aria-label',exit.textContent)
    exit.title=exit.textContent
    exit.prepend(icon('exit','sj-extra'))
  }
  for (const [i,li] of [...stages.children].entries()) {
    li.prepend(icon(['upload','grid','edit','done'][i],'sj-step-icon'))
  }
  for (const [id,type] of [['fileTab','file'],['pasteTab','paste'],['chatTab','chat']]) {
    find('#'+id)?.prepend(icon(type,'sj-extra'))
  }
  find('.privacy span')?.prepend(icon('lock','sj-extra'))
  find('#drop').prepend(node('span','sj-drop-art',node('i',''),node('i',''),icon('upload')))
  if (!practice) return
  if (modelBar) section.before(modelBar)
  else if(find('#chatTab')&&document.body.dataset.mode!=='pages'){
    const note=node('section','ai-bar guide-model guide-offline',node('div','guide-body',
      node('div','ai-name',node('strong','','模型设置'),node('span','guide-version','GPT‑6.3 Astra'),node('span','ai-state','离线模式')),
      node('p','','如需连接 GPT，请双击运行包中的 Start-WeChat.cmd。在这里仍可本机读取和核对记录。')))
    note.setAttribute('aria-label','模型设置与连接')
    section.before(note)
  }
  if (reviewLink) find('.privacy').insertBefore(reviewLink,find('#format'))
  document.body.classList.add('sj-courses')
  const heading = node('div','sj-intro')
  heading.setAttribute('aria-hidden','true')
  heading.append(
    node('div','sj-folio-title',
      node('div','sj-kicker','讲师创作手帖'),
      node('div','sj-headline','把群聊里的好回答，',node('br'), '做成一支',node('em','','短片'),'。'),
      node('div','sj-sub','从讲师原话里找选题，改好口播，再导出视频和发布单。')),
    node('div','sj-studio-title',
      node('div','sj-kicker','创作工作台'),
      node('div','sj-headline','新建短片'),
      node('div','sj-sub','从讲师的群聊记录中提取选题，制作短片。')),
    node('div','sj-poster-title',
      node('div','sj-headline','好回答，',node('br'), node('em','','值得再讲一遍'), '。',node('i','sj-burst',icon('spark'))),
      node('div','sj-sub','从群聊里找选题，把讲师的原话做成短视频。')))
  find('.page-title').prepend(heading)
  const intro = node('div','sj-import-label',node('h2','','导入记录'),node('span','','核对脱敏后开始创作'))
  if(!find('#chatTab'))find('.import').prepend(intro)
  courses()
}

const covers = new Map([
  ['/intake/poster.json',['海报排版','二维码挡住了价格，放在哪儿合适？']],
  ['/intake/record.json',['录音底噪','录音有持续的底噪，怎么排查？']],
  ['/intake/sheet.json',['冻结表头','表格往下滚，怎么让表头留在原位？']],
  ['/same-name.json',['同名播客','室内录播客回声很大，怎么处理？']]
])

function courses() {
  const list = [...practice.options].map(option => {
    const meta = covers.get(option.value)
    return meta && {key:[...covers.keys()].indexOf(option.value), label:meta[0],question:meta[1]}
  })
  // 若上游增加未知课程，保留原下拉框和真实入口，不猜封面或关联。
  if (list.length !== covers.size || list.some(item=>!item) ||
      new Set(list.map(item=>item.key)).size !== covers.size) return
  const sample = find('.sample-copy')
  const title = node('strong')
  const order = node('span','sj-still-index')
  const picture = node('div','sj-still sj-pic',order,title)
  picture.setAttribute('aria-hidden','true')
  const group = node('div','sj-reel')
  group.setAttribute('role','radiogroup')
  group.setAttribute('aria-label','按封面选择合成练习')
  const inputs = list.map((course,i)=>{
    const input = node('input')
    input.type = 'radio'
    input.name = 'sj-cover'
    input.value = String(course.key)
    input.autocomplete='off'
    input.setAttribute('aria-label',course.label)
    input.addEventListener('change',()=>{
      if (!input.checked) return
      practice.selectedIndex = i
      practice.dispatchEvent(new Event('change',{bubbles:true}))
    })
    const print = node('span','sj-pic',node('b','',course.label),node('span','sj-pick-check',icon('tick')))
    print.dataset.shot=String(course.key)
    print.setAttribute('aria-hidden','true')
    const caption=node('span','sj-caption',node('span','','0'+(i+1)),course.label)
    const label = node('label','sj-pick',input,print,caption)
    label.title=course.question
    group.append(label)
    return input
  })
  function sync() {
    const i=practice.selectedIndex
    if (!list[i]) return
    picture.dataset.shot=String(list[i].key)
    order.textContent='合成练习 · 本机可出片   /   0'+(i+1)+'  —  0'+list.length
    title.textContent=list[i].question
    for (const [index,input] of inputs.entries()) input.checked=index===i
    if (picture.isConnected && picture.clientWidth && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      picture.animate([{opacity:.6,transform:'translateY(3px)'},{opacity:1,transform:'none'}],
        {duration:200,easing:'ease-out'})
    }
  }
  practice.addEventListener('change',sync)
  sample.classList.add('sj-illustrated')
  practice.after(picture,group)
  sync()
}

const toggle = action('sj-trigger',icon('palette'),node('span','','外观'),icon('chevron'))
toggle.id = 'appearanceToggle'
toggle.setAttribute('aria-haspopup','dialog')
toggle.setAttribute('aria-controls','appearancePanel')
const dialog = node('dialog','sj-dialog')
dialog.id='appearancePanel'
dialog.setAttribute('aria-labelledby','sj-theme-title')
const dismiss=action('sj-dismiss',icon('close'))
dismiss.setAttribute('aria-label','关闭并取消外观预览')
const title=node('h2','','网页外观')
title.id='sj-theme-title'
const menu=node('div','sj-menu')
menu.setAttribute('role','radiogroup')
menu.setAttribute('aria-label','选择网页外观')
const radios=choices.map(({id,label,detail})=>{
  const radio=node('input')
  radio.type='radio'
  radio.name='sj-appearance'
  radio.value=id
  radio.autocomplete='off'
  radio.setAttribute('aria-label',label)
  const thumb=node('span','sj-thumb',node('i'),node('i'),node('i'))
  thumb.setAttribute('aria-hidden','true')
  const row=node('label','sj-choice',radio,thumb,
    node('span','sj-name',node('strong','',label),node('small','',detail)),
    node('span','sj-check',icon('tick')))
  row.dataset.value=id
  radio.addEventListener('change',()=>{
    if (radio.checked) { pending=id; paint() }
  })
  menu.append(row)
  return radio
})
const cancel=action('sj-cancel','取消')
const apply=action('sj-apply','应用外观',icon('tick'))
const feedback=node('div','sj-feedback')
feedback.setAttribute('role','status')
feedback.hidden=true
let timer
dialog.append(node('div','sj-dialog-head',title,dismiss),
  node('p','sj-explain','点选试看。只改变网页，不改变稿件和视频画风。'),
  menu,node('div','sj-bottom',cancel,apply))
tools.insertBefore(toggle,find('#help'))
document.body.append(dialog,feedback)

function paint() {
  const active = resolveSkin(pending,system.matches)
  if (root.dataset.skin === active && root.dataset.sjReady) return
  root.dataset.skin=active
  root.dataset.sjReady='true'
  colors.content=active==='studio'?'dark':'light'
  if (active==='folio'||active==='poster') {
    if(stages.parentNode!==bar) tools.before(stages)
  } else restoreStages()
}
function open() {
  if (dialog.open) return
  pending=committed
  feedback.hidden=true
  const selected=radios.find(r=>r.value===pending)
  selected.checked=true
  dialog.showModal()
  selected.focus({preventScroll:true})
  selected.closest('label').scrollIntoView({block:'nearest'})
}
function close(save) {
  if (save) {
    committed=pending
    const persistent=store.save(committed)
    const url=new URL(location.href)
    if (url.searchParams.has('appearance')) {
      url.searchParams.delete('appearance')
      history.replaceState(history.state,'',url)
    }
    const label=choices.find(item=>item.id===committed).label
    feedback.textContent='已应用「'+label+'」'+(persistent?'':' · 浏览器未保存，下次需重新选择')
    feedback.hidden=false
    clearTimeout(timer)
    timer=setTimeout(()=>{feedback.hidden=true},3200)
  } else {
    pending=committed
    paint()
  }
  dialog.close()
  toggle.focus({preventScroll:true})
}
toggle.addEventListener('click',open)
cancel.addEventListener('click',()=>close(false))
dismiss.addEventListener('click',()=>close(false))
apply.addEventListener('click',()=>close(true))
dialog.addEventListener('cancel',event=>{event.preventDefault();close(false)})
dialog.addEventListener('click',event=>{
  if(event.target!==dialog) return
  const bounds=dialog.getBoundingClientRect()
  if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom) close(false)
})
system.addEventListener('change',()=>{ if (pending==='system') paint() })
decorate()
paint()
