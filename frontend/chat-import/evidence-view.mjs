// All file text is displayed as text nodes. The original group label is shown only in the local view.
export function evidenceView({el,button}){
  const list=el('div','chat-list')
  list.id='chatPreview'
  list.setAttribute('tabindex','0')
  const counters=el('div','evidence-counts')
  counters.setAttribute('role','group')
  counters.setAttribute('aria-label','查看提取结果')
  const summary=el('p','muted')
  summary.id='chatVerified'
  summary.setAttribute('role','status')
  const jsonTitle=el('summary','','标准 JSON 预览')
  const json=el('pre','doc-json')
  json.tabIndex=0
  const details=el('details','record-help',jsonTitle,json)
  details.id='chatJson'
  const more=button('',()=>appendPage?.(),'text-button')
  more.id='evMore'
  more.setAttribute('aria-controls',list.id)
  const progress=el('span','muted')
  progress.setAttribute('role','status')
  const pages=el('div','actions',progress,more)
  const root=el('div','wx-stack evidence-view',counters,summary,list,pages,details)
  let current=null
  let appendPage=null
  details.ontoggle=()=>{json.textContent=details.open&&current?JSON.stringify(current,null,2):''}
  function clear(){
    current=null
    appendPage=null
    pages.hidden=true
    more.textContent=progress.textContent=''
    summary.textContent=json.textContent=''
    details.open=false
    list.replaceChildren()
    counters.replaceChildren()
    root.hidden=true
  }
  function fill(bundle,groups){
    clear()
    root.hidden=false
    current=bundle
    const {input,extracted}=bundle
    const filters=[['全部文字',input.messages,'evAll'],['讲师原话',extracted.quotes,'evQuotes'],['关联提问',extracted.questions,'evQuestions']]
    const questionIds=new Set(extracted.questionIds)
    const other=input.messages.length>extracted.quotes.length
    const empty=other?'本次没有匹配到提问，可切到全部文字核对上下文。':'当前只有讲师发言。如需关联提问，请导入含学员发言的记录，发言人留空，再选择讲师。'
    function render(index){
      const [label,items]=filters[index]
      for(const [i,node] of [...counters.children].entries())node.setAttribute('aria-pressed',String(i===index))
      list.replaceChildren()
      if(!items.length)list.append(el('p','muted',empty))
      list.setAttribute('aria-label',label)
      let offset=0
      const size=250
      pages.hidden=items.length<=size
      appendPage=()=>{
        const cards=document.createDocumentFragment()
        const end=Math.min(offset+size,items.length)
        for(const m of items.slice(offset,end)){
          const isTeacher=m.speakerId===input.teacherId
          const g=groups?.[Number(m.id.match(/^wx-g(\d+)-/)?.[1])-1]
          const who=isTeacher?'讲师':questionIds.has(m.id)?'提问 · '+m.speakerId:m.speakerId
          cards.append(el('article',isTeacher?'from-teacher':'',
            el('div','chat-by',el('strong','',who+(g?' · '+g:'')),el('span','',m.id),
              el('time','',m.at.slice(0,19).replace('T',' '))),el('p','verbatim',m.text)))
        }
        list.append(cards)
        offset=end
        progress.textContent='已显示 '+offset+' / '+items.length+' 条'
        more.hidden=offset===items.length
        more.textContent=more.hidden?'':'再显示 '+Math.min(size,items.length-offset)+' 条'
      }
      appendPage()
      list.scrollTop=0
    }
    for(const [i,[label,items,id]] of filters.entries()){
      const node=button('',()=>render(i),'evidence-tab')
      node.id=id
      node.setAttribute('aria-controls',list.id)
      node.append(el('strong','',String(items.length)),el('span','',label))
      counters.append(node)
    }
    summary.textContent='已核对编号、讲师、原话和时间。'+(!other?'当前仅有讲师文字，无法关联学员提问。':'点上方数字可切换核对内容。')
    render(0)
  }
  clear()
  return {root,clear,fill}
}
