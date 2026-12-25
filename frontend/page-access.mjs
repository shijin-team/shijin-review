// 只记住同一页面中明确授予的用途开关。来源、资料、账号和服务端许可都不会保存在这里。
export const purposes={records:'本机查找',text:'GPT 文字',art:'GPT 配图',drawing:'本机绘图',timing:'字幕时序',
  frames:'成片抽帧',reference:'参考片统计',referenceFrames:'参考片缩略图'}
const storageKey='shijin-page-access-v1'
export function createPageAccess(storage,reload=false){
  const values=new Set(),listeners=new Set()
  try{
    if(reload){
      const flags=JSON.parse(storage?.getItem(storageKey)??'[]')
      if(Array.isArray(flags)&&flags.every(v=>typeof v==='string'&&v!=='drawing'&&Object.hasOwn(purposes,v)))
        for(const flag of flags)values.add(flag)
    }else storage?.removeItem(storageKey)
  }catch{}
  function set(scope,active){
    if(!Object.hasOwn(purposes,scope)||typeof active!=='boolean'||values.has(scope)===active)return
    if(active)values.add(scope)
    else values.delete(scope)
    try{
      const stored=[...values].filter(v=>v!=='drawing')
      if(stored.length)storage?.setItem(storageKey,JSON.stringify(stored))
      else storage?.removeItem(storageKey)
    }catch{try{storage?.removeItem(storageKey)}catch{}}
    for(const listener of listeners)listener(scope,active)
  }
  return {set,has:scope=>values.has(scope),list:()=>[...values],
    listen(fn){listeners.add(fn);return ()=>listeners.delete(fn)},
    clear(){for(const flag of [...values])set(flag,false)}}
}
function start(){
  let storage,reload=false
  if(typeof window!=='undefined'){
    try{storage=window.sessionStorage;reload=window.performance.getEntriesByType('navigation')[0]?.type==='reload'}catch{}
  }
  return createPageAccess(storage,reload)
}
export const pageAccess=start()

// 离开后从前进/后退缓存恢复相当于另开一页。普通刷新仍按本页规则恢复。
if(typeof window!=='undefined')window.addEventListener('pagehide',event=>{
  if(event.persisted)pageAccess.clear()
})

// 本机绘图地址只在内存中比对。不同的地址或模型不能借用上一次许可。
let service=null
pageAccess.listen((scope,on)=>{if(scope==='drawing'&&!on)service=null})
export function bindArtwork(control,read,refresh,cancel){
  const signature=spec=>JSON.stringify([spec.url.trim(),spec.model.trim()])
  function sync(){
    const spec=read()
    control.checked=!!(spec.gpt||spec.local)&&(!spec.gpt||pageAccess.has('art'))&&
      (!spec.local||pageAccess.has('drawing')&&service===signature(spec))
    control.dataset.pageScope=[...(spec.gpt?['art']:[]),...(spec.local?['drawing']:[])].join(' ')
  }
  control.autocomplete='off'
  control.onchange=()=>{
    const spec=read(),active=control.checked
    if(spec.local){
      service=active?signature(spec):null
      pageAccess.set('drawing',active)
    }
    if(spec.gpt)pageAccess.set('art',active)
    sync()
    refresh()
  }
  control.addEventListener('shijin-access',()=>{
    sync()
    if(!control.checked)cancel()
    refresh()
  })
  return sync
}

// 勾选代表用户授权该用途，不触发请求。每次点击处理按钮仍须单独发起。
export function checkAccess(input,scope,update){
  input.autocomplete='off'
  input.dataset.pageScope=scope
  const refresh=()=>{
    input.checked=pageAccess.has(scope)
    update(input.checked)
  }
  input.onchange=()=>{pageAccess.set(scope,input.checked);update(input.checked)}
  input.addEventListener('shijin-access',refresh)
  refresh()
}

export function showAccess({el,button}){
  const bar=el('div','page-access')
  bar.id='pageAccess'
  const label=el('span','muted','本页已授权')
  bar.setAttribute('aria-label','仅当前标签页有效，点击可撤销')
  function draw(){
    const flags=pageAccess.list()
    bar.hidden=!flags.length
    bar.replaceChildren(label,...flags.map(scope=>{
      const remove=button(purposes[scope]+' ×',()=>pageAccess.set(scope,false),'text-button')
      remove.id='revoke-'+scope
      remove.title='撤销'+purposes[scope]+'授权'
      remove.setAttribute('aria-label',remove.title)
      return remove
    }))
  }
  pageAccess.listen(scope=>{
    draw()
    for(const control of document.querySelectorAll('[data-page-scope~="'+scope+'"]'))
      control.dispatchEvent(new Event('shijin-access'))
  })
  draw()
  document.querySelector('.page-title').after(bar)
}
