import {parseChat,reviewCollection} from './normalize.mjs'
import {rankSpeakers,searchSpeakers,prepareEvidence,evidenceBundle} from './data-preview.mjs'
import {evidenceView} from './evidence-view.mjs'
import {readChatFile} from './files.mjs'
import {practice} from './example.mjs'
import {saveJSON} from '../selection.mjs'
import {maskImportedTerm} from '../intake.mjs'
import {directPanel} from './direct.mjs'
import {isChatTable} from './documents.mjs'
import {documentView} from './document-view.mjs'
import {sharePanel} from '../wechat-share/panel.mjs'

export const approvalLauncher=codex=>codex===true?'Start-Codex.cmd':'Open-Approved.cmd'

function collectionView(el,rows,groups,maskNames){
  const entries=reviewCollection(rows,groups,maskNames)
  const usable=entries.filter(r=>r.usable).length
  const totals=el('div','record-counts')
  for(const [count,title] of [[rows.length,'已导入'],[usable,'可用文字'],[rows.length-usable,'仅核对']])
    totals.append(el('div','',el('strong','',String(count)),el('span','',title)))
  const group=el('select'),type=el('select')
  group.setAttribute('aria-label','核对哪个群')
  type.setAttribute('aria-label','核对哪类消息')
  group.append(new Option('全部群聊',''))
  const counts=el('div','record-groups')
  for(const [i,name] of groups.entries()){
    const count=entries.filter(r=>r.group===name).length
    counts.append(el('span','',name+' · '+count))
    group.append(new Option(name,String(i)))
  }
  type.append(new Option('全部类型',''),new Option('仅供核对','other'))
  for(const t of new Set(entries.map(r=>r.type)))type.append(new Option(t,'type:'+t))
  const list=el('div','chat-list')
  list.id='wxRecordList'
  list.tabIndex=0
  const showing=el('p','muted')
  showing.setAttribute('role','status')
  const details=el('details','record-ledger',el('summary','','查看全部 '+rows.length+' 条记录'),
    el('div','record-selects',group,type),showing,list)
  function refresh(){
    const visible=entries.filter(r=>(group.value===''||r.group===groups[Number(group.value)])&&
      (!type.value||(type.value==='other'?!r.usable:type.value==='type:'+r.type)))
    showing.textContent='显示 '+visible.length+' 条 · 仅筛选本机核对列表'
    const cards=document.createDocumentFragment()
    for(const row of visible){
      const source='G'+(groups.indexOf(row.group)+1)+' · #'+row.id
      const card=el('article','',el('div','chat-by',el('strong','',row.group),el('span','',source),
        el('time','',row.at.slice(0,19).replace('T',' '))),
        el('small','',row.type+(row.usable?'':' · 仅核对')),el('p','verbatim',row.text))
      cards.append(card)
    }
    list.replaceChildren(cards)
    list.scrollTop=0
  }
  group.onchange=type.onchange=refresh
  details.ontoggle=()=>{if(details.open)refresh();else list.replaceChildren()}
  if(!usable)details.open=true
  return el('div','record-summary',totals,counts,
    el('p','muted','只把纯文本送入选题。引用、链接、图片和语音等保留导出说明，不读取附件。'),details)
}
// 仅本机创作台挂载。原文、姓名和发言人映射只在当前面板存活。
export function chatPanel({el,button,open,accept,codex=false,api,extract}) {
  const named=(id,node)=>Object.assign(node,{id})
  const start=document.querySelector('#start')
  const tab=named('chatTab',button('导入记录',()=>{
    if(start.dataset.record!=='group')open()
    const first=document.getElementById('wxRequest')||document.getElementById('wxDocument')
    first?.focus()
  },'record-tab'))
  tab.setAttribute('aria-controls','fromChat')
  const tabs=start.querySelector('.tabs')
  const privacy=start.querySelector('.privacy')
  const more=named('moreImports',button('其他方式',()=>menu(options.hidden),'text-button'))
  more.setAttribute('aria-controls','importOptions')
  const options=named('importOptions',el('div','record-options'))
  options.setAttribute('role','group')
  options.setAttribute('aria-label','其他导入方式')
  const name=named('importName',el('span','muted'))
  const corner=el('div','record-corner',more,options)
  const heading=el('div','record-heading',tab,name,corner)
  tabs.before(heading)
  function menu(visible){
    options.hidden=!visible
    more.setAttribute('aria-expanded',String(visible))
  }
  menu(false)
  options.addEventListener('click',e=>{if(e.target.closest('a,button'))menu(false)})
  document.addEventListener('click',e=>{if(!corner.contains(e.target))menu(false)})
  document.addEventListener('focusin',e=>{if(!corner.contains(e.target))menu(false)})
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!options.hidden){e.preventDefault();menu(false);more.focus()}
  })
  const demo=document.querySelector('.demo')
  const left=named('fromChat',el('section','chat-input'))
  const right=el('aside','panel chat-preview')
  privacy.before(left)
  demo.after(right)

  const pick=named('chatPick',button('导入聊天文件',()=>choose(),'text-button'))
  function pasteNow(){open('manual');raw.focus()}
  function demoNow(){open('manual');load(null,practice,null,'内置示例 · 投影答疑群 · 2026-12-25 · '+parseChat(practice).length+' 条文字')}
  const paste=named('chatPaste',button('粘贴对话',pasteNow,'text-button'))
  const sample=named('chatDemo',button('试用合成对话',demoNow,'text-button'))
  const courses=named('showCourses',button('选择合成课',()=>{open('courses');demo.querySelector('select')?.focus()},'text-button'))
  options.append(tabs,el('div','record-group',pick,paste),el('div','record-group',sample,courses))
  if(codex){
    const model=named('showModel',button('模型设置',()=>{
      const panel=document.querySelector('.ai-bar')
      if(panel){
        start.toggleAttribute('data-model',true)
        panel.scrollIntoView({block:'nearest'})
        panel.querySelector('button:not(:disabled),input:not(:disabled)')?.focus({preventScroll:true})
      }
    },'text-button'))
    options.append(model)
  }
  options.append(privacy)
  const raw=named('chatRaw',el('textarea'))
  raw.rows=5
  raw.spellcheck=false
  raw.autocomplete='off'
  raw.placeholder='学员 2026-12-25 09:01\n投影时后排看不清，怎么调整？\n讲师 2026-12-25 09:02\n先放大正文，把长句分成两行。'
  const date=named('chatDay',el('input'))
  date.type='date'
  date.autocomplete='off'
  const parse=named('chatParse',button('识别发言人',()=>{
    if(raw.value.trimStart().startsWith('·'))useFile(new File([raw.value],'已粘贴.txt'),'粘贴的微信记录')
    else load(null,raw.value)
  }))
  const clear=named('wxEdit',button('重新查找',()=>{
    const saved=lookup
    open()
    if(saved)direct.restore(saved)
  },'text-button'))
  const status=named('chatStatus',el('p','muted'))
  status.setAttribute('role','status')
  const teacher=named('chatTeacher',el('select'))
  const search=named('chatPersonSearch',el('input'))
  Object.assign(search,{type:'search',autocomplete:'off',spellcheck:false,placeholder:'昵称或记录中的编号',maxLength:128})
  const searchLabel=el('label','','查找发言人',search)
  const count=named('chatPeopleCount',el('p','muted'))
  count.setAttribute('role','status')
  const limit=named('chatLimit',el('select'))
  for(const n of [0,200,500,2000])limit.append(new Option(n?'最近 '+n+' 条文字':'全部可用文字',String(n)))
  const windowSize=el('label','','提取范围',limit)
  const identity=el('label','','选择讲师 · 仅在本机显示',teacher)
  const chooseHint='请选讲师，再核对右侧或下方的匿名原话。同名时请先确认编号，只有昵称时请确保没人重名。'
  const hint=el('p','muted',chooseHint)
  const fields=el('div','chat-identity',searchLabel,count,identity,windowSize,hint)
  const format=el('details','chat-help',el('summary','','可用的记录格式'),
    el('p','','HTML、HTM、MD 和 Markdown 支持静态消息表格和带日期、时间、发言人的对话。CSV 可用「时间、群聊、发送者、消息类型、内容」表头。使用 UTF-8，最大 8 MB。网页里的脚本不会运行。'),
    el('p','','单个群，最多 5000 条。文本、JSON 用 UTF-8，最大 1 MB。时间按北京时间读取，有时区时自动换算。'),
    el('p','','TXT 用下方示例，或每行写「日期 时间 姓名：正文」。同一天且仅有时分可补填日期。'),
    el('p','','JSON 数组或 messages 内每条需有 id、sender、text、time。支持标准 speakerId 和 at。普通 SQLite 导出表 messages 需有这四列，最大 8 MB。'))
  const source=el('div','chat-source',
    el('label','','粘贴对话',raw),el('div','chat-day',el('label','','仅有时分时补填日期',date),parse))
  const loaded=el('div','actions',el('strong','','已读取对话'),clear)
  const sheet=named('wxSheet',el('div',''))
  const legacy=el('div','actions wx-other',button('选择聊天文件',()=>choose(),'secondary'))
  const origin=named('wxOrigin',el('p','muted'))

  const title=el('h2','','核对脱敏结果')
  const badge=el('div','eyebrow','本机预览')
  const meta=el('p','muted')
  const evidence=evidenceView({el,button})
  const consent=named('chatConsent',el('input'))
  consent.type='checkbox'
  consent.autocomplete='off'
  const next=named('chatNext',button('导入并继续 →',()=>{
    if(result&&consent.checked)accept(result.input)
  }))
  const download=named('chatDownload',button('保存脱敏 JSON',()=>{
    if(result&&consent.checked)saveJSON(result.input,'shijin-chat.json')
  },'secondary'))
  download.title='只保存标准 input，可再次导入拾金。'
  const bundle=named('chatBundle',button('下载完整提取结果',()=>{
    if(result&&consent.checked)saveJSON(result,'shijin-extracted.json')
  },'secondary'))
  bundle.title='包含标准 input、讲师原话和关联提问。'
  const terms='我已确认资料获准使用、讲师身份无误，且没有残留的个人信息。'
  const confirmation=el('span','',terms)
  const maskWord=named('chatMaskText',el('input'))
  maskWord.placeholder='例如姓名、客户或项目名'
  maskWord.autocomplete='off'
  maskWord.spellcheck=false
  maskWord.maxLength=120
  const maskInfo=el('p','muted','仅修改本次预览、导入和下载的正文。更换讲师、时段或重新导入后，请重新检查。')
  maskInfo.setAttribute('role','status')
  const maskApply=named('chatMaskApply',button('隐藏匹配文字',applyMask,'secondary'))
  const maskBox=named('chatMask',el('details','chat-help',el('summary','','还有隐私？补充脱敏'),
    el('div','stack',el('label','','要隐藏的原文',maskWord),maskInfo,maskApply)))
  const approve=el('div','chat-approve',maskBox,
    el('label','check',consent,confirmation),
    next,el('div','actions chat-downloads',download,bundle))
  const note=el('details','chat-note',el('summary','','隐私与导出说明'),el('p','','请先移除正文中的个人信息。导入后直接在页面上选题，确认原话即可在本机制作视频。保存 JSON 只为备份，无需重启。'+(codex?'本页只需授权一次 GPT 文字处理。点击选题或写稿才会发送。':'')))
  const standard=el('div','wx-stack',badge,title,meta,evidence.root,approve,note)

  let rows,people,result,active,lookup,groups,maskNames,reviewJob,mode='group',generation=0,inspection=0
  const direct=directPanel({el,button,api,codex,onDemo:demoNow,onPaste:pasteNow,onDocument:useFile,onRevoke:()=>open(),begin:()=>{
    discard()
    raw.value=date.value=''
  },receive:(data,summary,details)=>load(null,null,data,summary,details)})
  const doc=documentView({el,button,choose:()=>choose(true),quit:()=>{open();drop.focus()},
    edit:()=>{discard();layout('document')},
    receive:(rows,summary,details)=>load(null,null,rows,summary,details)})
  const drop=named('wxDocument',button('',()=>choose(true),'doc-drop'))
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg')
  icon.setAttribute('viewBox','0 0 24 24')
  icon.setAttribute('aria-hidden','true')
  const line=document.createElementNS(icon.namespaceURI,'path')
  line.setAttribute('d','M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10l-7-7ZM13 3v7h7M8 12h2M8 16h8')
  icon.append(line)
  drop.append(icon,el('span','','选择或拖入聊天文件'),el('small','','JSON / HTML / MD / CSV / TXT / ZIP'))
  drop.title='只在本机识别。默认读取文件全部日期，已填写的筛选条件会保留。'
  const transfer=sharePanel({el,button,pick:()=>choose(true),paste:pasteNow,receive:file=>useFile(file,'系统分享的聊天记录')})
  // 评审源码独立提供合成样例与说明，不分发外部聊天导出器。
  const sampleLink=el('a','wx-helper-download','下载合成示例')
  sampleLink.href='/intake/poster.json'
  sampleLink.setAttribute('download','poster.json')
  const guideLink=el('a','wx-helper-guide','查看使用说明 ↗')
  guideLink.href='https://larkcommunity.feishu.cn/docx/SW9AdgLrKo5cthxhdyOcXyQYn8d'
  guideLink.target='_blank'
  guideLink.rel='noopener noreferrer'
  guideLink.referrerPolicy='no-referrer'
  const exportTools=el('section','wx-helper',el('strong','','还没有聊天文件？'),
    el('p','','下载合成示例，拖到上方即可核对原话。也可以选择自己有权使用的脱敏文件。'),
    el('div','wx-helper-actions',sampleLink,guideLink))
  exportTools.setAttribute('aria-label','合成样例与说明')
  direct.root.querySelector('.record-help').before(drop,exportTools,transfer.root)
  const canDrop=e=>['group','document','manual','loaded'].includes(start.dataset.record)&&
    Array.from(e.dataTransfer?.types||[]).includes('Files')
  left.addEventListener('dragover',e=>{
    if(!canDrop(e))return
    e.preventDefault()
    e.dataTransfer.dropEffect='copy'
    left.classList.add('doc-drag')
  })
  left.addEventListener('dragleave',e=>{if(!left.contains(e.relatedTarget))left.classList.remove('doc-drag')})
  left.addEventListener('drop',e=>{
    left.classList.remove('doc-drag')
    if(!canDrop(e))return
    e.preventDefault()
    const files=e.dataTransfer.files
    if(files.length===1)useFile(files[0])
    else{open('document');doc.begin()}
  })
  options.querySelector('.tabs').after(direct.menuGroup)
  right.append(standard)
  left.append(direct.access,direct.root,direct.side,doc.root,legacy,source,loaded,origin,sheet,fields,status,format)
  function layout(kind){
    direct.menuGroup.hidden=kind!=='group'
    start.dataset.record=kind
    name.textContent=({file:'JSON 文件',text:'粘贴 JSON',manual:'聊天文本',document:'聊天文件',courses:'合成课'})[kind]||''
    tab.setAttribute('aria-pressed',String(kind==='group'))
    tab.title=document.body.dataset.mode==='pages'?'选择聊天记录':kind==='group'?'输入群名':'返回群名检索'
    demo.hidden=kind!=='courses'
    right.hidden=kind!=='loaded'
    direct.root.hidden=kind!=='group'
    legacy.hidden=source.hidden=format.hidden=kind!=='manual'
    fields.hidden=loaded.hidden=kind!=='loaded'
  }
  function clearPreview(){
    inspection++
    reviewJob?.abort()
    reviewJob=null
    result=null
    maskBox.open=false
    maskWord.disabled=maskApply.disabled=false
    maskWord.value=''
    maskInfo.textContent='仅修改本次预览、导入和下载的正文。更换讲师、时段或重新导入后，请重新检查。'
    consent.disabled=false
    consent.checked=false
    consent.onchange()
    approve.hidden=true
    evidence.clear()
    meta.textContent='选好讲师后，自动在本机提取原话与关联提问。'
  }
  function discard(){
    generation++
    active?.abort()
    active=rows=people=null
    lookup=groups=maskNames=null
    sheet.replaceChildren()
    sheet.hidden=true
    hint.textContent=chooseHint
    confirmation.textContent=terms
    clear.textContent='重新查找'
    layout(mode)
    origin.textContent=''
    teacher.replaceChildren()
    search.value=count.textContent=''
    limit.value='0'
    status.textContent=''
    status.className='muted'
    clearPreview()
  }
  function reset(){
    menu(false)
    transfer.reset()
    doc.reset()
    left.classList.remove('doc-drag')
    direct.reset()
    discard()
    raw.value=''
    date.value=''
  }
  function warn(message){
    status.textContent=message
    status.className='warn'
  }
  function useFile(file,source=''){
    const fallback=date.value
    if(isChatTable(file.name)||/\.zip$/i.test(file.name)||(/\.txt$/i.test(file.name)&&!fallback)){
      const filters=!source&&start.dataset.record==='group'?direct.fileFilters():{}
      open('document')
      doc.begin(file,filters,fallback,source)
      return
    }
    open('manual')
    date.value=fallback
    load(file)
  }
  function choose(docOnly=false){
    const picker=el('input')
    picker.type='file'
    picker.accept='.json,.html,.htm,.md,.markdown,.csv,.txt,.zip'+(docOnly?'':',.db,.sqlite,.sqlite3')
    const pending=generation
    picker.onchange=()=>{
      if(generation===pending&&picker.files?.length)useFile(picker.files[0])
    }
    picker.click()
  }
  async function load(file,text,received,summary='',details={}){
    direct.reset()
    discard()
    const ticket=active=new AbortController()
    status.textContent='正在本机读取…'
    if(file)raw.value=''
    try{
      const all=received??(file?await readChatFile(file,date.value,ticket.signal):parseChat(text,date.value))
      if(active!==ticket)return
      groups=details.groups
      maskNames=details.maskNames||[]
      lookup=details.query
      const data=groups?all.filter(r=>r.usable):all
      people=data.length?rankSpeakers(data):[]
      rows=data
      raw.value=''
      date.value=''
      status.textContent=''
      layout('loaded')
      if(details.document)loaded.hidden=true
      origin.textContent=summary
      if(lookup)clear.textContent='修改条件'
      if(groups){
        sheet.replaceChildren(collectionView(el,all,groups,maskNames))
        sheet.hidden=false
        if(groups.length>1)confirmation.textContent='我已确认各群的同名发言人是同一位讲师，资料获准使用，且没有残留的个人信息。'
      }
      if(!data.length){
        fields.hidden=true
        meta.textContent='这个时段只有附件、引用或其他非纯文本记录。可在本机查看全部记录，或修改条件后再选题。'
        clear.focus()
        return
      }
      searchLabel.hidden=people.length<2
      listPeople()
      const preferred=details.preferred?people.findIndex(p=>p.sender===details.preferred):-1
      if(preferred>=0){
        teacher.value=String(preferred)
        hint.textContent='已保留群内其他发言，并按此前选择定位讲师。请核对提问和原话。'
        inspect()
      }else if((lookup?.sender||details.document)&&people.length===1){
        teacher.value='0'
        const reason=details.document?'已识别一位文字发言人。':'已按全名筛选。'
        hint.textContent=reason+(groups?.length>1?'不同群可能有同名成员，请核对各群的讲师身份。':'请核对讲师身份和脱敏原话。')
        inspect()
      }
      teacher.focus({preventScroll:true})
      ;(details.document?doc.root:loaded).scrollIntoView({block:'nearest'})
    }catch(error){
      if(active!==ticket)return
      warn(error.message)
    }
  }
  function listPeople(){
    const hits=searchSpeakers(people,search.value)
    teacher.replaceChildren(new Option(hits.length?'请选择发言人':'没有匹配的发言人',''))
    count.textContent=search.value.trim()?'匹配 '+hits.length+' / '+people.length+' 位发言人':
      '共 '+people.length+' 位文字发言人'+(people.length>1?'，按发言数排列。':'。')
    for(const p of hits){
      const label=p.name&&p.name!==p.sender?p.name+'（'+p.sender+'）':p.sender
      teacher.append(new Option(label+' · '+p.count+' 条',String(people.indexOf(p))))
    }
    teacher.disabled=hits.length===0
  }
  search.oninput=()=>{
    if(!people)return
    clearPreview()
    status.textContent=''
    listPeople()
  }
  search.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing&&teacher.options.length===2){
      e.preventDefault()
      teacher.selectedIndex=1
      inspect()
    }
  }
  async function inspect(){
    clearPreview()
    const ticket=inspection
    status.textContent=''
    status.className='muted'
    if(teacher.value==='')return
    try{
      meta.textContent='正在本机提取并核对原话…'
      const {input,stats}=prepareEvidence(rows,people[Number(teacher.value)].sender,Number(limit.value),groups,maskNames)
      reviewJob=new AbortController()
      const found=await extract(input,reviewJob.signal)
      if(ticket!==inspection)return
      reviewJob=null
      result=evidenceBundle(input,found)
      meta.textContent=stats.people+' 位发言人 · '+stats.masked+' 条已遮盖'+(stats.omitted?' · 排除较早的 '+stats.omitted+' 条':'')+
        (stats.unlinked?' · '+stats.unlinked+' 条引用在范围外':'')+(stats.skippedEmpty?' · 跳过 '+stats.skippedEmpty+' 条空消息':'')
      evidence.fill(result,groups)
      approve.hidden=false
      status.textContent='已替换常见账号、联系方式和链接，请逐条核对其他隐私。'
    }catch(error){
      if(ticket!==inspection)return
      clearPreview()
      warn(error instanceof TypeError?'本机提取组件未就绪，请检查运行包后重试。':error.message)
    }
  }
  // 在首次确认前重做本机提取，避免脱敏前的原话留在提取结果或备份中。
  async function applyMask(){
    if(!result||reviewJob)return
    const ticket=inspection
    consent.checked=false
    consent.disabled=maskWord.disabled=maskApply.disabled=true
    consent.onchange()
    try{
      const edited=maskImportedTerm(result.input.messages,maskWord.value)
      const input={...result.input,messages:edited.rows}
      reviewJob=new AbortController()
      const found=await extract(input,reviewJob.signal)
      if(ticket!==inspection)return
      result=evidenceBundle(input,found)
      evidence.fill(result,groups)
      meta.textContent='已重新核对 '+input.messages.length+' 条匿名消息。'
      maskInfo.textContent='本次又隐藏了 '+edited.count+' 条消息中的指定文字。请检查处理后的正文。'
      maskWord.value=''
    }catch(error){
      if(ticket===inspection)maskInfo.textContent=error.message||'替换没有完成，请检查原文。'
    }finally{
      if(ticket===inspection){
        reviewJob=null
        maskWord.disabled=maskApply.disabled=false
        consent.disabled=!!maskWord.value.trim()
        consent.onchange()
      }
    }
  }
  maskWord.oninput=()=>{
    consent.checked=false
    consent.disabled=!!maskWord.value.trim()
    consent.onchange()
  }
  maskWord.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();maskApply.click()}}
  teacher.onchange=limit.onchange=inspect
  consent.onchange=()=>{download.disabled=bundle.disabled=next.disabled=!result||!consent.checked||consent.disabled}
  raw.oninput=date.oninput=()=>{direct.reset();discard()}
  window.addEventListener('pagehide',reset)
  function show(visible,kind){
    mode=kind||(visible?'group':'file')
    reset()
    left.hidden=!visible
    start.removeAttribute('data-model')
  }
  show(true)
  return {show,reset,startShare:transfer.start}
}
