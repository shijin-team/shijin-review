// 场景 room 会自带桌前人物。通用讲解要在同一布景内收束，避免 art 再画一层站立人物。
const roomActions=new Set(['write','read','cat','establish','desk','coffee','food','tasks','sleep',
  'put','notify','worry','peace','breathe','battery'])
export function compose(shots) {
  return shots.map(shot=>{
    if(shot.setting!=='room'||roomActions.has(shot.action))return shot
    if(shot.action==='show')return {...shot,action:'desk',label:'桌前讲解',review:true}
    return {...shot,setting:'plain'}
  })
}
