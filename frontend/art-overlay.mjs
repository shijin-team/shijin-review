import {makeArt as original} from '../video-engine/studio/art.mjs'
import {placements,illustration} from './layout.mjs'

export function makeArt(canvas,create){
  const draw=original(canvas,create)
  let rows,plan
  return (current,time)=>{
    if(plan!==current){plan=current;rows=placements(plan.cues)}
    const index=plan.cues.findIndex(s=>time>=s.start&&time<s.end)
    const layout=rows[index]
    if(!layout)return draw(current,time)
    illustration(canvas,plan.cues[index],layout,time,plan.cues[layout.first].start,plan.cues[layout.last].end)
  }
}
