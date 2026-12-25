import {createSession} from './link.mjs'
import {effortField} from './web-effort.mjs'
import {pageAccess} from '../page-access.mjs'
import {production} from './companion/protocol.mjs'
import {restoreDraft} from './restore.mjs'

const by=id=>document.getElementById(id)
const noSend='导入和原话核对在浏览器完成。只在点击选题、写稿、生成新图时，相关文字、偏好与临时编号发给 GPT。'
export function setup({el,button,studio}){
  // 旧页刷新后仍需重新配对。退出、断开和关闭小窗都撤销本页权限。
  pageAccess.set('text',false)
  pageAccess.set('art',false)
  const status=el('span','ai-state','未连接')
  const copy=el('p','','用自己的 GPT 选题、写稿、并行配图。本机配音合成后，直接在这里播放和下载。')
  copy.id='webLinkNote'
  copy.setAttribute('role','status')
  const effort=effortField(el,value=>link.effort(value))
  const lead=el('div','guide-body',el('div','ai-name',el('strong','','本机 GPT‑6.3'),status),effort.node,copy)
  const guide=el('div','pc-steps')
  guide.id='webPairGuide'
  guide.hidden=true
  const get=el('a','secondary','下载并行助手 · Windows')
  get.href='/shijin-gpt-windows.zip'
  get.download='shijin-gpt-windows.zip'
  get.id='webGetGPT'
  const pair=button('连接并行助手',()=>link.connect())
  pair.id='webPair'
  const legacy=button('连接旧版助手（串行）',()=>link.connect(true),'text-button')
  legacy.id='webPairLegacy'
  const how=button('连接本机 GPT',()=>{
    guide.hidden=!guide.hidden
    how.textContent=guide.hidden?'连接本机 GPT':'收起步骤'
    how.setAttribute('aria-expanded',String(!guide.hidden))
  })
  how.id='webPairHow'
  how.setAttribute('aria-controls',guide.id)
  how.setAttribute('aria-expanded','false')
  const leave=button('断开',()=>link.disconnect(),'secondary')
  leave.id='webDisconnect'
  const halt=button('停止本次任务',()=>link.stop(),'secondary')
  halt.id='webHalt'
  leave.hidden=halt.hidden=true
  const bar=el('section','ai-bar guide-model pc-gpt',lead,el('div','guide-actions',how,halt,leave),guide)
  const openDraft=el('input')
  Object.assign(openDraft,{type:'file',accept:'.json,application/json',id:'webDraftFile',hidden:true})
  const resume=button('继续已有稿件',()=>openDraft.click(),'secondary')
  resume.id='webResumeDraft'
  const resumeNote=el('span','','打开「下载稿件与出处」保存的 JSON，直接从已写好的口播继续。')
  resumeNote.setAttribute('role','status')
  const older=el('div','pc-resume',openDraft,resume,resumeNote)
  bar.append(older)
  openDraft.onchange=async()=>{
    const file=openDraft.files[0]
    if(!file||studio.state.input)return
    openDraft.value=''
    resume.disabled=true
    try{
      if(file.size>1024*1024)throw Error('稿件超过 1 MB，请检查是否选成了原始聊天记录。')
      const contents=await file.text()
      if(studio.state.input)return
      studio.continueDraft(restoreDraft(contents))
      resumeNote.textContent='可打开已有的稿件与出处 JSON。'
      by('title')?.focus()
    }catch(e){
      resumeNote.textContent=e.constructor===Error?e.message:'这份文件无法恢复，请选择「下载稿件与出处」生成的 JSON。'
    }finally{resume.disabled=false}
  }
  bar.id='webGPT'
  bar.setAttribute('aria-label','连接自己的 GPT‑6.3')
  const intro=location.origin===production||location.hostname==='127.0.0.1'
  if(intro){
    guide.append(el('ol','',
      el('li','','用 Windows 电脑打开 Codex，登录可用 GPT‑6.3 Astra 的 ChatGPT 账号。'),
      el('li','','首次使用或从旧版升级，请下载并解压到新目录，双击 ',el('strong','','Start.cmd'),'，保持窗口开启。已启动并行助手可跳过。'),
      el('li','','点下方「连接并行助手」，在小窗核对网址并授权。出现「本机制作」就能让电脑生成 MP4，再回本页下载。')),
      el('div','pc-link-actions',get,pair),
      el('details','',el('summary','','仍在使用旧版助手？'),el('p','','可继续按顺序绘制。需要同时画多组时，请启动新版再连接。'),legacy),
      el('p','','本机制作使用 Codex 自带绘图库和已加入 PATH 的 FFmpeg。缺少组件时可用网页合成。成片不上传云端。保留授权窗口，换文件仍有效。'))
  }else{
    const stable=el('a','secondary','打开正式网址')
    stable.href=production+'/'
    guide.append(el('p','','连接助手只接受正式网址。'),stable)
  }
  by('start').before(bar)
  let last=false
  let hasGrant=false
  function update({note,live,opening,busy,drawSlots}){
    status.textContent=live?(drawSlots>1?(link.localFilm?'本机制作 · ':'网页合成 · ')+'最多 '+drawSlots+' 组并行':'已连接 · 旧版串行'):opening?'等待授权':'未连接'
    bar.dataset.connection=live?'verified':opening?'account':'idle'
    copy.textContent=note
    how.hidden=opening||live
    halt.hidden=!busy
    leave.hidden=!live&&!opening
    leave.textContent=live?'断开':'取消连接'
    pair.disabled=legacy.disabled=opening||live
    if(live){
      guide.hidden=true
      how.setAttribute('aria-expanded','false')
      how.textContent='连接本机 GPT'
    }
    if(last!==live){
      last=live
      if(!live)hasGrant=false
      by('mode').textContent=live?'已连接 · GPT‑6.3':'浏览器版 · 规则编排'
      sync()
      document.dispatchEvent(new Event('shijin-gpt-state'))
    }
  }
  const link=createSession(update,effort.update)
  const preferences=new WeakMap()
  function criteria(s,board){
    let draft=preferences.get(s.input)
    if(!draft){draft={audience:'',focus:'',avoid:'',count:3};preferences.set(s.input,draft)}
    const form=el('details','ai-preferences',el('summary','',board?'按偏好重新选题':'自定义选题偏好'))
    form.id='webPrefs'
    form.hidden=!link.connected
    const fields=el('div','ai-fields')
    for(const [key,label,hint,limit] of [
      ['audience','目标受众','如，刚入门的学员',48],['focus','更想讲什么','如，跟着做的具体步骤',160],
      ['avoid','略过什么','如，销售宣传和闲聊',96]]){
      const input=el('input')
      Object.assign(input,{value:draft[key],id:'pref-'+key,placeholder:hint,maxLength:limit,disabled:s.busy,autocomplete:'off'})
      input.oninput=()=>{draft[key]=input.value}
      fields.append(el('label','',label,input))
    }
    const count=el('select')
    for(const n of [1,2,3])count.append(new Option('最多 '+n+' 条',String(n)))
    count.disabled=s.busy
    count.value=String(draft.count)
    count.onchange=()=>{draft.count=Number(count.value)}
    fields.append(el('label','','数量',count))
    form.append(fields)
    const read=()=>({...draft})
    if(board)form.append(button('按偏好生成选题',()=>studio.recommend(read(),true),'secondary',s.busy))
    return {form,read}
  }
  function sync(){
    for(const id of ['webPrefs','webAiChoice']){
      const item=by(id)
      if(item)item.hidden=!link.connected
    }
    const offline=by('webRules')
    if(offline){
      offline.textContent=link.connected?'使用浏览器规则':'提取选题 →'
      offline.className=link.connected?'secondary':'primary'
    }
  }
  function preview(aside,s){
    const offline=aside.querySelector('button.primary')
    if(!offline)return
    offline.id='webRules'
    const prefs=criteria(s,false)
    const start=button('用 GPT 提取选题 →',()=>studio.analyze(true,prefs.read()),'primary',
      !s.input.messages.some(m=>m.speakerId===s.input.teacherId))
    start.id='aiTopics'
    const block=el('section','ai-permit web-ai-choice',el('strong','','确认本段文字可以交给 GPT'),prefs.form,
      el('p','muted',noSend+' 请先移除隐私信息。'),start)
    block.id='webAiChoice'
    offline.before(block)
    sync()
  }
  function editor(page){
    const note=el('p','ai-origin','GPT 已按勾选的原话写稿。核对后，在「画面与声音」选好画风，点「生成完整视频」即可配图、配音和合成。')
    page.querySelector('.writing section').children[0].after(note)
  }
  function refresh(s){
    older.hidden=!!s.input
    bar.classList.toggle('pc-slim',!!s.review||!!s.draft)
    if(!s.input)hasGrant=false
    if(s.model&&s.assist?.grant)hasGrant=true
    if(s.phase==='ready'&&s.input&&!s.assist)hasGrant=false
  }
  return {get connected(){return link.connected},get drawSlots(){return link.drawSlots},get bound(){return link.connected&&hasGrant},
    get usageWords(){return link.usageWords},get localFilm(){return link.localFilm},get filmReason(){return link.filmReason},
    request:link.request,preview,criteria,editor,refresh,audit(){}}
}
