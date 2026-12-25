export function sliceWindow(whole,from,to){
  if(![from,to].every(v=>/^[1-9]\d*$/.test(String(v)))||Number(to)<Number(from)||Number(to)>whole.length)
    throw Error('请按顺序填写 1 到 '+whole.length+' 以内的起止序号。')
  if(Number(to)-Number(from)>=50)throw Error('精确选取一次最多 50 条，请缩小范围。')
  return whole.slice(Number(from)-1,Number(to))
}

export function rangeControls({el,button,whole,messages,range,busy,choose}){
  const index=whole.indexOf(messages[0])
  const begin=index<0?1:index+1,end=begin+messages.length-1
  if(whole!==messages&&range.value==='all'&&index>=0){
    range.add(new Option('自选 · 第 '+begin+'–'+end+' 条','picked'))
    range.value='picked'
  }
  function field(id,label,hint){
    const box=el('input')
    box.type='number'
    box.min='1'
    box.max=String(whole.length)
    box.placeholder=String(hint)
    box.disabled=busy
    box.id=id
    box.inputMode='numeric'
    if(whole!==messages)box.value=String(hint)
    return [el('label','',label,box),box]
  }
  const [first,from]=field('webRangeFrom','从第几条',begin)
  const [last,to]=field('webRangeTo','到第几条',Math.min(end,begin+49))
  const notice=el('p','muted','按核对列表从 1 开始数，包含起止两条。一次最多 50 条。')
  notice.setAttribute('role','status')
  const use=button('只看这一段',()=>{
    try{choose(sliceWindow(whole,from.value,to.value))}
    catch(e){notice.textContent=e.message}
  },'secondary',busy)
  use.id='webUseRange'
  return el('details','chat-help',el('summary','','精确选择原话范围'),el('div','stack',notice,first,last,use))
}
