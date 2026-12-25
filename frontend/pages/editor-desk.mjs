// 编辑和核对是同一份作品的两个视图。切步只搬移节点，任务和 Blob 保持原样。
export function deskSession(){
  let current,keep
  function clear(){
    const old=current
    current=keep=undefined
    old?.life.abort()
  }
  function sync(s){
    if(keep&&(s.topic!==keep.topic||s.input!==keep.input||!s.draft))keep=undefined
    if(!current||(!s.dirty&&current.draft===s.draft&&current.input===s.input&&current.topic===s.topic))return
    const {view,input,topic}=current
    const editing=s.dirty&&s.input===input&&s.topic===topic
    const values=editing?view.preferences?.():undefined
    clear()
    if(editing){
      keep={input,topic,values}
      view.stale?.()
    }
  }
  function get(s,create){
    sync(s)
    if(s.dirty||!s.draft)throw Error('请先保存并核对本次改动。')
    if(!current){
      const life=new AbortController()
      try{
        const view=create(life.signal,keep?.values)
        current={input:s.input,topic:s.topic,draft:s.draft,life,view}
        keep=undefined
      }catch(error){life.abort();throw error}
    }
    return current.view
  }
  return {get,sync,clear}
}

export function editRail({el,button,shots,right,panel}){
  const parts=[panel]
  if(shots){
    const rules=el('details','panel pad web-plan',
      el('summary','','逐镜画面提示、运镜与规则草图'),
      el('p','muted','这里的模板只演示构图。上方生成的新图和有声成片单独显示。调整提示后，请先保存改稿。'),shots.panel)
    parts.push(rules)
  }
  return el('div','stack web-rail',...parts,right)
}

export function unsavedNotice({el,button}){
  const go=button('保存改稿，继续预演',()=>{
    document.getElementById('save')?.click()
    const focus=document.getElementById('webConsent')
    if(focus){focus.scrollIntoView({block:'center'});focus.focus({preventScroll:true})}
  })
  go.id='webSaveWork'
  return el('section','panel pad stack web-unsaved',el('h2','','画面与声音'),
    el('p','muted','口播、分镜或发布单有改动。保存后用新稿继续，旧稿不会被误导出。'),go)
}
