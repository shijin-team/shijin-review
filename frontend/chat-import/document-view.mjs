import {isChatTable,selectDocument} from './documents.mjs'
import {nameKey} from './query.mjs'
import {runArchiveTask} from './organize.mjs'

const named=(id,el)=>Object.assign(el,{id})
const errors={
  missing:'文件里没有这个群。请从下方群名中选择，或清空条件查看整份文件。',
  incomplete:'有群名没有匹配或重复，请核对完整群名。',
  ambiguous:'有同名群，请分开导入并核对来源。',
  speaker:'没有匹配这个全名的发言人。请核对昵称，或清空发言人。',
  outside:'所选时段没有记录。请调整日期，或查看整个文件。'
}

// 文件和解析结果只在本页保留。编辑条件时先清掉已勾选的确认，避免用旧结果继续。
export function documentView({el,button,choose,edit,receive,quit}){
  function field(id,type,placeholder=''){
    const node=named(id,el('input'))
    Object.assign(node,{type,placeholder,autocomplete:'off',spellcheck:false})
    if(type==='text')node.maxLength=180
    return node
  }
  const group=field('docGroup','text','全部群聊')
  const sender=field('docSender','text','全部发言人')
  const start=field('docStart','date'),end=field('docEnd','date')
  const supplied=field('docAuthor','text','仅限确定整份文件都是同一人发言')
  supplied.maxLength=sender.maxLength=128
  const day=field('docDay','date')
  const authorLabel=el('label','','补填整份文件的唯一发言人',supplied)
  const dateLabel=el('label','','补填消息日期（只适用于同一天）',day)
  const groups=named('docGroups',el('datalist')),people=named('docPeople',el('datalist'))
  group.setAttribute('list',groups.id)
  sender.setAttribute('list',people.id)
  const submit=named('docApply',button('应用筛选',apply))
  const clear=named('docClear',button('查看全部',()=>{setFields({});apply()},'secondary'))
  const matches=named('docGroupMatches',el('div','doc-group-matches'))
  const matchLabel=el('p','muted')
  const choices=el('div','wx-stack',matchLabel,matches)
  const context=named('docContext',button('清空发言人，保留群内提问',()=>{
    const target=sender.value.trim()
    sender.value=''
    apply(target)
  },'text-button'))
  const filters=el('div','wx-stack doc-filters',
    el('div','record-selects',el('label','','群名',group,groups),el('label','','发言人',sender,people)),
    el('div','record-selects',el('label','','开始日期',start),el('label','','结束日期',end)),
    choices,
    el('p','muted','留空表示不限。按发言人全名筛选时，其他人的提问也会被过滤。'),
    el('div','actions',submit,clear))
  const summary=el('summary','','筛选文件中的记录')
  const filter=named('docFilter',el('details','record-help',summary,filters))
  const fill=named('docConfirm',button('补填并重新识别',read))
  const repair=el('div','wx-stack',authorLabel,dateLabel,fill)
  const notice=named('docStatus',el('p','muted'))
  notice.setAttribute('role','status')
  const title=named('docName',el('strong'))
  const bar=el('div','doc-file',title,named('docSwitch',button('换文件',choose,'text-button')),
    named('docClose',button('移除',quit,'text-button')))
  const root=named('wxDocumentView',el('section','wx-stack',bar,notice,repair,filter,context))
  const fields={group,sender,start,end}
  let file,data,job,modified,format,transfer
  function setFields(values){
    for(const [key,input] of Object.entries(fields))input.value=values[key]||''
    listGroups()
  }
  function listGroups(){
    matches.replaceChildren()
    matchLabel.textContent=''
    choices.hidden=!data||data.groups.length<2
    if(choices.hidden)return
    const query=nameKey(group.value.trim())
    const names=data.groups.filter(g=>nameKey(g).includes(query))
    matchLabel.textContent=names.length?'文件中的群聊 · '+names.length+' / '+data.groups.length+'，点选一个群查看':'没有匹配的群，可清空群名重查。'
    const counts=new Map()
    for(const r of data.rows)counts.set(r.group,(counts.get(r.group)||0)+1)
    for(const g of names){
      const item=button(g+' · '+counts.get(g),()=>{group.value=g;apply()},'text-button')
      item.setAttribute('aria-pressed',String(nameKey(g)===query))
      matches.append(item)
    }
  }
  function tell(text='',bad=false){
    notice.className=bad?'warn':'muted'
    notice.textContent=text
    notice.hidden=!text
  }
  function reset(){
    job?.abort()
    job=file=data=null
    transfer=false
    group.disabled=false
    group.placeholder='全部群聊'
    format=''
    root.hidden=filter.hidden=repair.hidden=context.hidden=authorLabel.hidden=dateLabel.hidden=true
    filter.open=false
    root.removeAttribute('aria-busy')
    title.textContent=supplied.value=day.value=''
    summary.textContent='筛选文件中的记录'
    setFields({})
    groups.replaceChildren()
    people.replaceChildren()
    tell()
  }
  function apply(preferred){
    if(!data)return
    edit()
    context.hidden=true
    listGroups()
    const query=Object.fromEntries(Object.entries(fields).map(([k,node])=>[k,node.value.trim()]))
    try{
      const part=selectDocument(data,query)
      if(part.kind!=='loaded')throw Error(errors[part.kind]||'请检查文件和筛选条件。')
      if(part.groups.length>1&&new Set(part.rows.filter(r=>r.usable).map(r=>r.sender)).size>1)
        throw Error('文件包含多个群、多个发言人。请先选一个群，或填同一位讲师的全名，避免混淆身份。')
      context.hidden=!query.sender||part.groups.length!==1
      modified=false
      filter.open=false
      const count=part.rows.length
      summary.textContent=Object.values(query).some(Boolean)?'修改筛选 · '+count+' / '+data.rows.length+' 条':'筛选文件 · 全部 '+count+' 条'
      const coverage=part.rows[0].at.slice(0,10)+' 至 '+part.rows.at(-1).at.slice(0,10)
      const note=[data.transfer?'分享中未提供群名，请确认消息都来自同一群。':'',
        data.inferredGroup?'文件未标明群名，暂用文件名标记，请核对来源。':'',
        supplied.value?'已使用你补填的发言人。':'',day.value?'已使用你补填的消息日期。':''].filter(Boolean)
      tell(note.join(' '))
      // The names are used only for masking inside this tab, including people hidden by the current filter.
      const selectedGroups=new Set(part.groups)
      const maskNames=[...new Set(data.rows.filter(r=>selectedGroups.has(r.group)).map(r=>r.sender))]
      receive(part.rows,format+' · '+coverage+(query.sender?' · '+query.sender:''),{groups:part.groups,document:true,maskNames,
        preferred:typeof preferred==='string'?preferred:''})
    }catch(error){
      tell(error.message,true)
      filter.open=true
    }
  }
  function modify(){
    if(data)listGroups()
    if(modified||!data)return
    modified=true
    context.hidden=true
    edit()
    tell('筛选条件已改变，请点「应用筛选」。')
  }
  for(const input of Object.values(fields)){
    input.oninput=modify
    input.onkeydown=e=>{
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();apply()}
    }
  }
  async function read(){
    if(!file)return
    if(!authorLabel.hidden&&!supplied.value.trim())return tell('请补填整份记录的唯一发言人。',true)
    if(!dateLabel.hidden&&!day.value)return tell('请补填整份记录对应的日期。',true)
    job?.abort()
    const ticket=job=new AbortController()
    root.setAttribute('aria-busy','true')
    fill.disabled=true
    tell('正在本机识别聊天记录…')
    try{
      const doc=await runArchiveTask({kind:transfer?'transfer':'document',file,day:day.value,speaker:supplied.value.trim()},ticket.signal)
      if(ticket!==job)return
      data=doc
      file=null
      for(const name of data.groups)groups.append(new Option(name,name))
      for(const name of new Set(data.rows.map(r=>r.sender)))people.append(new Option(name,name))
      group.disabled=transfer
      group.placeholder=transfer?'本次分享':'全部 '+doc.groups.length+' 个群'
      submit.disabled=false
      repair.hidden=true
      filter.hidden=false
      apply()
    }catch(error){
      if(ticket!==job)return
      tell(error.message,true)
      if(!transfer&&error.message.includes('文件里缺少发言人'))authorLabel.hidden=false
      if(!transfer&&error.message.includes('缺少日期'))dateLabel.hidden=false
      repair.hidden=authorLabel.hidden&&dateLabel.hidden
      if(repair.hidden)file=null
      else (authorLabel.hidden?day:supplied).focus()
    }finally{
      if(ticket===job){root.removeAttribute('aria-busy');fill.disabled=false}
    }
  }
  function begin(input,initial={},fallback='',source=''){
    reset()
    modified=false
    root.hidden=false
    transfer=!!input&&/\.(zip|txt)$/i.test(input.name)
    if(!input||(!isChatTable(input.name)&&!transfer)){tell('请一次选择一份 HTML、MD、CSV、TXT 或微信分享 ZIP 聊天文件。',true);return}
    file=input
    format=transfer?(source||(/\.zip$/i.test(file.name)?'微信分享 ZIP':'聊天 TXT')):/\.html?$/i.test(file.name)?'HTML':/\.csv$/i.test(file.name)?'CSV':'Markdown'
    title.textContent=source||input.name
    setFields(transfer?{...initial,group:''}:initial)
    day.value=fallback
    read()
  }
  reset()
  return {root,reset,begin}
}
