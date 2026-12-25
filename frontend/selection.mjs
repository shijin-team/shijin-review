import {reviewFile,titleIssue,conditions} from './intake.mjs'

const sessions=new WeakMap()

export function saveJSON(value,filename){
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}))
  link.download=filename
  link.href=url
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}

// 跟随当前提取对象，重试可以保留未提交的选择，换输入不复用。
export function board(s,studio,{el,button,source,aiPanel}) {
  const {review,extracted,input,assist}=s
  const sharing=!review.questions.length
  let choice=sessions.get(extracted)
  function fill(card) {
    choice={cardId:card?.id,questionIds:new Set(card?.questionIds),quoteIds:new Set(card?.quoteIds),
      title:card?.review.draftTitle??card?.title??'',confirmed:false}
    sessions.set(extracted,choice)
  }
  function suggest(item){
    choice={ai:item,title:item.title,questionIds:new Set(item.questionIds),quoteIds:new Set(item.quoteIds),confirmed:false}
    sessions.set(extracted,choice)
  }
  if(!choice) {
    if(review.selection){
      const {title,cardId,questionIds,quoteIds}=review.selection
      choice={cardId,title,questionIds:new Set(questionIds),quoteIds:new Set(quoteIds),confirmed:false}
      sessions.set(extracted,choice)
    }else if(assist?.topics.length)suggest(assist.topics[0])
    else fill(review.cards[0])
  }
  if(s.phase==='suggesting')choice.confirmed=false
  const page=el('div','stack board')
  const prefs=aiPanel?.criteria(s,true).form
  function draw() {
    const list=el('section','stack')
    const picked=review.cards.find(c=>choice.cardId===c.id)
    const pending=new Set(review.pending.map(q=>q.id))
    const chips=el('div','topic-strip')
    function switchTo(card) {
      fill(card)
      draw()
    }
    const ai=choice.ai
    let suggestedChip
    const rounds=el('div','ai-rounds')
    for(const batch of [assist,assist?.previous]){
      if(!batch)continue
      const {audience,focus,avoid}=batch.preferences??{}
      const summary=[audience,focus,avoid?'避开'+avoid:''].filter(Boolean).join(' · ')||'依据原话综合推荐'
      const section=el('section','ai-round',
        el('div','ai-round-title',el('strong','',batch===assist?'本轮建议':'上轮建议'),el('span','muted',summary)))
      const options=el('div','topic-strip')
      for(const item of batch.topics){
        const suffix=item.quoteIds.length>7?' · '+item.quoteIds.length+' 句待精简':''
        const option=button(item.title+suffix,()=>{suggest(item);draw()},'topic-chip ai-topic',s.busy)
        option.setAttribute('aria-pressed',String(ai===item))
        if(ai===item)suggestedChip=option
        options.append(option)
      }
      if(!batch.topics.length)options.append(el('p','muted','这批讲师原话没有足够依据，未生成匹配选题。请调整偏好或手动核对。'))
      section.append(options)
      if(batch.skipped)section.append(el('p','muted','另有 '+batch.skipped+' 条建议未通过引用或格式核对，未采用。'))
      rounds.append(section)
    }
    for (const [i,card] of review.cards.entries()){
      const option=button((i+1)+'　'+(card.review.draftTitle||card.title),()=>switchTo(card),'topic-chip',s.busy)
      option.setAttribute('aria-pressed',String(picked===card))
      chips.append(option)
    }
    const manual=button(review.pending.length?'待审原话 · '+review.pending.length:'手动选取',()=>switchTo(null),'topic-chip manual',s.busy)
    manual.setAttribute('aria-pressed',String(!picked&&!ai))
    chips.append(manual)
    const info=el('p','muted',(assist?'GPT‑6.3 推荐 '+assist.topics.length+' 条 · 规则推荐 '+review.cards.length+' 条':review.cards.length+' 个推荐选题')+' · '+extracted.quotes.length+' 条讲师原话'+
      (review.restored?' · 已恢复 '+review.restored+' 条评审':'')+(review.selection?' · 已恢复选择，请重新核对':''))
    const header=el('div','section-title',info,button('导出评审记录',()=>saveJSON(reviewFile(input,extracted,review,choice),'shijin-review.json'),'text-button',s.busy))
    const body=el('div','columns choices')
    const intro=el('div','decision',el('h2','',ai?'GPT‑6.3 的选题依据':sharing?'讲师主动分享':picked?'核对推荐依据':'手动关联问题和原话'),
      el('p','muted',ai?.why??picked?.reason??(sharing?'此段没有学员提问。勾选同一主题的讲师原话，填入短标题，即可做成分享短片。':'未自动配对。请先选提问，再勾选讲师的操作和适用条件。仅凭时间接近无法判断对应关系。')))
    const sameIds=(set,ids)=>set.size===ids.length&&ids.every(id=>set.has(id))
    const rangeNote=el('p','muted')
    rangeNote.id='quoteCount'
    rangeNote.setAttribute('role','status')
    list.append(intro,rangeNote)
    const title=el('input')
    title.value=choice.title
    title.id='lessonTitle'
    title.disabled=s.busy
    const count=el('span','muted')
    const titleProblem=el('p','field-error')
    titleProblem.id='titleIssue'
    title.setAttribute('aria-describedby','titleIssue')
    const confirm=el('input')
    confirm.type='checkbox'
    confirm.id='sourceOK'
    confirm.disabled=s.busy
    confirm.checked=choice.confirmed
    const hint=el('p','muted')
    const order=(rows,set)=>rows.filter(row=>set.has(row.id)).map(row=>row.id)
    const go=button(s.busy?(assist?'GPT‑6.3 正在写稿…':'正在整理口播…'):assist?'确认并交给 GPT‑6.3 写稿 →':'确认选题，生成脚本 →',()=>studio.choose({
      confirmed:confirm.checked,forVideo:confirm.checked,title:title.value,questionIds:order(extracted.questions,choice.questionIds),
      quoteIds:order(extracted.quotes,choice.quoteIds),...(sharing?{triggerType:'proactive'}:{})
    }),'primary',true)
    go.id='chooseLesson'
    const alerts=el('div','conditions')
    function update(reconfirm=true) {
      if (reconfirm)confirm.checked=choice.confirmed=false
      if(ai){
        const edited=title.value!==ai.title||!sameIds(choice.questionIds,ai.questionIds)||!sameIds(choice.quoteIds,ai.quoteIds)
        intro.querySelector('h2').textContent=edited?'选题已人工调整':'GPT‑6.3 的选题依据'
        intro.querySelector('p').textContent=edited
          ?'写稿以当前勾选内容和标题为准。GPT‑6.3 原建议《'+ai.title+'》的理由是「'+ai.why+'」'
          :ai.why
        suggestedChip?.setAttribute('aria-pressed',String(!edited))
      }
      const problem=titleIssue(title.value)
      count.textContent=[...title.value.trim()].length+' / 22 字'
      titleProblem.textContent=problem
      titleProblem.hidden=!problem
      title.setAttribute('aria-invalid',String(!!problem))
      const size=choice.quoteIds.size
      const narrow='已选 '+size+' 句，写稿最多 7 句。请至少取消 '+(size-7)+' 句，保留讲师给出的条件和例外。'
      rangeNote.textContent=size>7?narrow:'已选 '+size+' / 7 句讲师原话'
      const needed=!sharing&&!choice.questionIds.size?'请勾选对应的提问。':!size?'请勾选讲师原话。':size>7?narrow:problem
      hint.textContent=needed||'已选 '+(sharing?'':choice.questionIds.size+' 个提问、')+choice.quoteIds.size+' 条原话。'+
        (assist?'本轮联网发送标题和所选文字，用于口播、分镜和发布单。':'仅将选中内容发给本机离线编排服务。')
      const limits=conditions(extracted.quotes.filter(q=>choice.quoteIds.has(q.id)))
      const left=extracted.quotes.filter(q=>!choice.quoteIds.has(q.id) && conditions([q]).length)
      alerts.replaceChildren()
      if (left.length)alerts.append(el('strong','','还有 '+left.length+' 条条件未选，请核对是否属于本题'),
        ...left.map(q=>el('p','',q.id+'　'+q.text)))
      if (limits.length)alerts.append(el('strong','','改稿时保留以下条件'),...limits.map(t=>el('p','',t)))
      alerts.hidden=!limits.length&&!left.length
      go.disabled=s.busy||!!needed||!confirm.checked
    }
    function part(label,rows,set,role) {
      const block=el('section','panel pad stack evidence',el('h3','',label))
      const entries=[]
      let selectedOnly=false
      function filter(){
        for(const {wrap,check} of entries)wrap.hidden=selectedOnly&&!check.checked
        toggle.textContent=selectedOnly?'查看全部原话':'只看已选原话'
        toggle.setAttribute('aria-pressed',String(selectedOnly))
      }
      const toggle=button('只看已选原话',()=>{selectedOnly=!selectedOnly;filter()},'text-button')
      if(role==='讲师'&&rows.length>7){
        toggle.id='selectedQuotes'
        block.append(toggle)
      }
      if (!rows.length)block.append(el('p','muted','未提取到有效问题，请补充讲师答复及其对应提问。'))
      for (const row of rows) {
        const check=el('input')
        check.type='checkbox'
        check.value=row.id
        check.checked=set.has(row.id)
        check.disabled=s.busy
        check.setAttribute('aria-label',role+' '+row.id)
        const item=source(row,role)
        const meta=item.querySelector('.meta')
        if(pending.has(row.id))meta.append(el('span','waiting','待审'))
        if(role==='讲师'&&conditions([row]).length)meta.append(el('span','waiting','含条件'))
        const wrap=el('label','evidence-row',check,item)
        entries.push({wrap,check})
        check.onchange=()=>{
          if(check.checked) set.add(row.id)
          else set.delete(row.id)
          if(role==='提问' && check.checked && !choice.title)title.value=choice.title=row.text
          if(selectedOnly){if(!set.size)selectedOnly=false;filter()}
          update()
        }
        block.append(wrap)
      }
      filter()
      return block
    }
    if(!sharing)list.append(part('1　选择提问',review.questions,choice.questionIds,'提问'))
    list.append(part((sharing?'1':'2')+'　选择讲师原话',extracted.quotes,choice.quoteIds,'讲师'))
    title.oninput=()=>{choice.title=title.value;update()}
    confirm.onchange=()=>{choice.confirmed=confirm.checked;update(false)}
    const side=el('aside','panel pad stack decision-side',el('div','section-title',el('h2','',(sharing?'2':'3')+'　定下选题'),count),
      el('label','','视频标题',title),titleProblem,alerts,hint)
    if (picked) {
      const assess=el('details','proof',el('summary','','评估优先级与调整排序'))
      const flags={}
      for(const [key,name] of [['impact','能解决具体困难'],['repeat','可重复使用'],['demand','有明确需求'],['video','可用画面演示'],
        ['independent','不依赖额外语境'],['faithful','保留原话条件'],['gain','能说明实际收获']]){
        const check=el('input')
        check.type='checkbox'
        check.checked=!!picked.review[key]
        flags[key]=check
        assess.append(el('label','check',check,name))
      }
      assess.append(button('保存评审并排序',()=>{
        const values=Object.fromEntries(Object.entries(flags).map(([key,c])=>[key,c.checked]))
        if(!titleIssue(title.value))values.draftTitle=title.value.trim()
        choice.confirmed=false
        studio.assess(picked.id,values)
      },'secondary',s.busy))
      side.append(assess)
    }
    side.append(el('label','check',confirm,assist?'已核对原话、出处和限制条件，确认所选内容已脱敏，可用于本条脚本和视频。':'已核对讲师、出处和限制条件，确认所选内容已脱敏，可在本机写稿和出片。'),
      go,button('重选讲师',()=>studio.load(input),'text-button',s.busy))
    if(assist)side.append(button('改用离线规则，重新选题',studio.offline,'secondary',s.busy))
    body.append(list,side)
    update(false)
    page.replaceChildren(header,...(prefs?[prefs]:[]),...(assist?[rounds]:[]),chips,body)
  }
  draw()
  return page
}
