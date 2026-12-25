import {checkDraft} from '../shared/contract.mjs'

// 只有被编辑的控件才回写。浏览器会把换行归一化，不能靠重新读取全表单还原原稿。
export function applyChanges(current, lines, fields) {
  const next = structuredClone(current)
  lines.forEach((value, i) => {
    if (value !== undefined) next.script.scenes[i].text = value.trim()
  })
  // 自动摘要通常为逐字答复。只有上版仍与口播相同才联动，手写简介不替换。
  if(fields.caption===undefined && lines.some((line,i)=>i>0 && line!==undefined)){
    const compact=s=>s.replace(/\s+/gu,'')
    const caption=draft=>draft.script.scenes.slice(1).map(s=>s.text).join(' ')
    if(compact(current.publication.caption)===compact(caption(current)))next.publication.caption=caption(next)
  }
  for (const key of ['title', 'cover', 'caption', 'tags']) {
    if (fields[key] === undefined) continue
    const value = fields[key].trim()
    next.publication[key] = key !== 'tags' ? value :
      value ? value.split(/[、,，]/).map(tag => tag.trim()) : []
  }
  return next
}

export function saveDraft(topic, current, edits) {
  const {script, publication} = structuredClone(current)
  for (const [i, scene] of script.scenes.entries()) scene.text = edits.script.scenes[i].text
  for (const key of ['title', 'cover', 'caption', 'tags']) publication[key] = structuredClone(edits.publication[key])
  if (script.scenes.some((scene, i) => scene.text !== current.script.scenes[i].text) ||
      ['title', 'cover', 'caption'].some(key => publication[key] !== current.publication[key]) ||
      JSON.stringify(publication.tags) !== JSON.stringify(current.publication.tags)) {
    script.revision++
    publication.revision = script.revision
  }
  checkDraft(topic, script, publication)
  return {script, publication}
}

export function formProblem({script, publication}) {
  const field = script.scenes.findIndex(scene => !scene.text.trim())
  if (field >= 0) return {field, message: '请填写分镜 ' + (field + 1) + ' 的口播。'}
  for (const [i, scene] of script.scenes.entries()) {
    if (/[\u0000-\u001f]/u.test(scene.text)) {
      return {field: i, message: '请把分镜 ' + (i + 1) + ' 的换行或控制字符改为标点。'}
    }
    if (scene.text.length > 500) return {field: i, message: '分镜 ' + (i + 1) + ' 最多 500 个字符，请缩短口播。'}
  }
  for (const [key, name] of [['title', '标题'], ['cover', '封面文案'], ['caption', '简介']]) {
    if (!publication[key].trim()) return {field: key, message: '请填写' + name + '。'}
  }
  if (!publication.tags.length) return {field: 'tags', message: '请为发布单保留至少一个标签。'}
  if (publication.tags.some(tag => !tag.trim())) return {field: 'tags', message: '请删去标签间多余的分隔符。'}
  return null
}
