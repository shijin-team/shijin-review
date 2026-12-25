// Pages 没有桌面窗口、硬盘目录授权或本地守护进程。
export function directPanel({el,button,onPaste,onDemo}){
  const root=el('section','wx-stack')
  root.id='wxDirect'
  root.append(el('div','record-help actions',button('粘贴对话',onPaste,'text-button'),
    button('试用合成对话',onDemo,'text-button')))
  const placeholder=()=>el('span','web-placeholder')
  return {root,access:placeholder(),side:placeholder(),menuGroup:placeholder(),
    reset(){},restore(){},fileFilters(){return {}}}
}
export function sharePanel({el}){
  return {root:el('span','web-placeholder'),start(){},reset(){}}
}
export function createAPI(){
  return async()=>{throw Error('网页只处理当前选中的文件。此功能需要 Windows 创作台。')}
}
export const tabFetch=createAPI()
