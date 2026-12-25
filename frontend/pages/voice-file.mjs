export function voiceFile({rate,parts},count){
  const bad=()=>{throw Error('未收到本稿的完整语音。请重试，或选择自己的配音。')}
  if(rate!==22050||!Array.isArray(parts)||!count||parts.length!==count||count>40)bad()
  let length=0
  const buffers=parts.map(part=>{
    if(typeof part!=='string'||part.length>3600000)bad()
    const chunk=Uint8Array.from(atob(part),c=>c.charCodeAt(0))
    if(chunk.length%2||chunk.length<2000)bad()
    length+=chunk.length
    if(length>rate*120||!new Int16Array(chunk.buffer).some(x=>Math.abs(x)>100))bad()
    return chunk
  })
  if(length<2*rate)bad()
  const header=new ArrayBuffer(44)
  const v=new DataView(header)
  function ascii(p,str){for(const c of str)v.setUint8(p++,c.charCodeAt(0))}
  function word(p,n){v.setUint16(p,n,true)}
  function long(p,n){v.setUint32(p,n,true)}
  ascii(0,'RIFF');long(4,length+36);ascii(8,'WAVEfmt ');long(16,16);word(20,1);word(22,1)
  long(24,rate);long(28,2*rate);word(32,2);word(34,16);ascii(36,'data');long(40,length)
  return {file:new Blob([header,...buffers],{type:'audio/wav'}),weights:buffers.map(b=>b.byteLength/2)}
}
