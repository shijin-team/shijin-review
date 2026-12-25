// v1 · 供前端、服务与契约测试共用。无第三方依赖。
export function check(ok, message) {
  if (!ok) throw new Error(message)
}
const nonempty = x => typeof x === 'string' && x.trim().length > 0
function index(items) {
  check(Array.isArray(items), '需要数组')
  const byId = new Map()
  for (const item of items) {
    check(nonempty(item?.id) && !byId.has(item.id), '编号缺失或重复')
    byId.set(item.id, item)
  }
  return byId
}
function checkRefs(ids, allowed) {
  check(Array.isArray(ids) && ids.length && ids.every(id => allowed.has(id)), '必须引用有效原话')
}
export function checkInput(input) {
  check(nonempty(input?.teacherId), '缺少目标讲师')
  const rows = index(input.messages)
  check(rows.size > 0, '消息为空')
  for (const m of rows.values()) {
    check(nonempty(m.speakerId) && nonempty(m.text) && nonempty(m.at) &&
      /T.*(Z|[+-]\d\d:\d\d)$/.test(m.at) && Number.isFinite(Date.parse(m.at)), '消息内容、作者或时间无效')
  }
  return rows
}
export function checkExtract(input, result) {
  const rows = checkInput(input)
  const quotes = index(result?.quotes)
  for (const q of quotes.values()) {
    const m = rows.get(q.id)
    check(m && q.speakerId === input.teacherId && ['at','text','speakerId'].every(k => q[k] === m[k]), '讲师或原话不匹配')
  }
  check(Array.isArray(result.questionIds) && result.questionIds.every(id => rows.has(id) &&
    rows.get(id).speakerId !== input.teacherId), '问题来源不匹配')
  const questions=index(result.questions)
  check(questions.size===result.questionIds.length && result.questionIds.every(id => {
    const q=questions.get(id), m=rows.get(id)
    return q && ['speakerId','text','at'].every(k=>q[k]===m[k])
  }) && new Set(result.questionIds).size===questions.size, '提问记录不一致')
  return quotes
}
export function checkTopics(extracted, topics) {
  const quotes = index(extracted.quotes)
  const choices = index(topics)
  for (const t of choices.values()) {
    check(nonempty(t.title) && nonempty(t.reason), '需要标题和推荐理由')
    checkRefs(t.quoteIds, quotes)
  }
  return choices
}
export function checkDraft(topic, script, publication) {
  check(nonempty(topic?.id) && script?.topicId === topic.id, '选题不匹配')
  check(Number.isSafeInteger(script.revision) && script.revision >= 1 &&
    publication?.revision === script.revision, '发布单版本不匹配')
  const scenes = index(script.scenes)
  check(scenes.size > 0, '分镜为空')
  for (const s of scenes.values()) {
    check(nonempty(s.text) && Number.isSafeInteger(s.durationMs) && s.durationMs > 0, '分镜文案或时长无效')
    checkRefs(s.quoteIds, new Set(topic.quoteIds))
  }
  check([publication.title,publication.cover,publication.caption].every(nonempty) &&
    Array.isArray(publication.tags) && publication.tags.every(nonempty), '发布单缺少必要字段')
}
