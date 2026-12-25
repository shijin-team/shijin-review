import {checkInput, checkExtract} from '../shared/contract.mjs'

const LOOKBACK_WINDOW_MS = 10 * 60 * 1000

const DIRECT_QUESTION_RE =
  /[?？]|(怎么办|怎么|如何|为什么|为啥|请问|求助|求问|请教|能不能|可不可以|是不是|有没有|咋办|咋|怎样|哪[里个]|多少|吗[。!！]?$|呢[。!！]?$|\b(how|why|what|where|which|can i|should i)\b)/i

const STUDENT_GUESS_OR_ADVICE_RE =
  /(我听说|听说|我猜|估计是|大概率|我觉得应该|建议你|可以试试|试试看|必须买|一定要买|应该买|直接套用|不如直接|帮老师回|替老师回|替老师补充|帮老师答|我来代答|不用等老师|我直接告诉你|这题我会|听我的买|听我的直接|i heard|you should|just buy)/i

const PROBLEM_SIGNAL_RE =
  /(太暗|黑成一片|发白|太亮|模糊|卡住|卡顿|报错|失败|不行|不对|无法|看不清|解决不了|同问|也是|一样|\+1|我也|根本不看|流水账|回声|杂音|太小|太大|很慢|太慢|晃个不停|挡住|重叠)/i

const EXACT_NOISE_WORDS = new Set([
  '收到', '好的', '好滴', '好哒', '好嘞', '嗯', '嗯嗯', '哦', '哦哦',
  '谢谢', '感谢', '多谢', '辛苦了', '厉害', '牛', '赞', '点赞',
  '哈哈', '哈哈哈', '哈哈哈哈', '哈哈哈哈哈', '呵呵', '嘿嘿', '嘻嘻',
  '+1', '666', 'ok', '加油', '学到了', '马克', 'mark', '插眼', '蹲',
  '来了', '在的', '可以', '行', '好的好的', '谢谢大家', '早上好',
  '晚安', '早安', '大家早', '午安', '拜拜', '再见', '笑死', '笑死了',
  '明白了', '懂了', '太好了'
])

const RE_PURE_LAUGH_OR_EMOJI =
  /^[\s.,!?;:~。，！？、；：…\-_—·()（）[\]【】"'“”‘’哈呵嘿嘻呜啊呀哇哦嗯额唉hH6+\d\u{1F300}-\u{1FAFF}\u2600-\u27BF]+$/u

const RE_WECHAT_BRACKET_EMOJI = /^(?:\[[^\]]{1,8}\]|\s)+$/

const RE_PURE_AT = /^(?:@[\w\u4e00-\u9fff.\-_·\u2005]+\s*)+$/

const RE_LOGISTICS =
  /^(?:(?:嗯+|好的?|稍等|那个|大家)[，,\s]*)?(?:开播了|直播开始了|发一下回放|回放发一下|链接发一下|禁言了|解禁了|拉一下群|拉群|马上开播|稍等一下|等我一下|卡了吗|有声音吗|听得到吗)(?:[！!？?。.\s~～啊哈]*|(?:[？?！!，,\s]+.{0,18}(?:麦克风|麦|声音|网络|切了一下|试音).{0,10}))$/

const RE_SYSTEM_PAT =
  /拍了拍\s*["“]|撤回了一条消息|加入了群聊|修改群名为|开启了群聊邀请确认|^(?:微信转账|微信红包|\[微信红包\]|群聊的聊天记录|不支持的消息|\[(?:图片|语音|视频|动画表情|文件|链接|小程序|位置)\])$/

const RE_PURE_HASHTAG = /^#[^\s]{1,24}$/

const RE_CONTEXT_TRIGGER =
  /^(?:对啊|对呀|是的|没错|确实|不是|但是|不过|所以|而且|包括|这个|那个|你们这个|其实|哎)/

const RE_RHETORICAL_ANSWER =
  /^[^?？]{2,40}[?？]\s*(?:因为|其实|原因|核心|[^?？]{6,}(?:先|把|可以|建议|不要|别|就能|再|会自动|就是|是因为))/

const STOPWORDS = new Set([
  '什么', '怎么', '可以', '这个', '那个', '一个', '一下', '就是', '不是',
  '没有', '我们', '你们', '他们', '自己', '时候', '问题', '大家', '老师',
  '觉得', '应该', '已经', '还是', '如果', '因为', '所以', '但是', '然后'
])

function toContractMessage(m) {
  return {
    id: m.id,
    speakerId: m.speakerId,
    text: m.text,
    at: m.at
  }
}

function isNoiseMessage(text) {
  const trimmed = text.trim()
  if (!trimmed) return true
  if (EXACT_NOISE_WORDS.has(trimmed.toLowerCase())) return true
  if (RE_WECHAT_BRACKET_EMOJI.test(trimmed)) return true
  if (RE_PURE_AT.test(trimmed)) return true
  if (RE_LOGISTICS.test(trimmed)) return true
  if (RE_SYSTEM_PAT.test(trimmed)) return true
  if (RE_PURE_HASHTAG.test(trimmed)) return true
  if (RE_PURE_LAUGH_OR_EMOJI.test(trimmed)) return true
  return false
}

function isStudentGuessOrAdvice(text) {
  if (/[?？]\s*$/.test(text)) return false
  return STUDENT_GUESS_OR_ADVICE_RE.test(text)
}

function isDirectQuestion(text) {
  if (RE_RHETORICAL_ANSWER.test(text.trim())) return false
  return DIRECT_QUESTION_RE.test(text)
}

function extractTokens(text) {
  const tokens = new Set()
  const cjkRuns = text.match(/[\u4e00-\u9fff]{2,}/g) || []
  for (const run of cjkRuns) {
    for (let i = 0; i < run.length - 1; i++) {
      const gram = run.slice(i, i + 2)
      if (!STOPWORDS.has(gram)) tokens.add(gram)
    }
  }
  const latinWords = text.toLowerCase().match(/[a-z0-9]{2,}/g) || []
  for (const w of latinWords) {
    tokens.add(w)
  }
  return tokens
}

function hasOverlap(a, b) {
  for (const token of a) {
    if (b.has(token)) return true
  }
  return false
}

/**
 * 从已授权并脱敏的群聊输入中提取目标讲师原话与关联提问。
 * 纯函数、无全局状态；原消息 id/speakerId/text/at 保持逐字不变。
 */
export function extractChat(input) {
  checkInput(input)

  const indexed = input.messages.map((m, idx) => ({
    msg: m,
    idx,
    ts: Date.parse(m.at),
    tokens: extractTokens(m.text)
  }))

  const quoteEntries = indexed.filter(e => e.msg.speakerId === input.teacherId)
  const quotes = quoteEntries.map(e => toContractMessage(e.msg))

  if (quotes.length === 0) {
    return {
      quotes: [],
      questionIds: [],
      questions: []
    }
  }

  const selectedIds = new Set()

  for (const qEntry of quoteEntries) {
    const windowCandidates = indexed.filter(e => {
      if (e.msg.speakerId === input.teacherId) return false
      if (e.ts > qEntry.ts) return false
      if (qEntry.ts - e.ts > LOOKBACK_WINDOW_MS) return false
      if (isNoiseMessage(e.msg.text)) return false
      if (isStudentGuessOrAdvice(e.msg.text)) return false
      if (RE_RHETORICAL_ANSWER.test(e.msg.text.trim())) return false
      return true
    })

    const contextTokens = new Set(qEntry.tokens)
    const windowDirect = []

    for (const c of windowCandidates) {
      if (isDirectQuestion(c.msg.text)) {
        windowDirect.push(c)
        selectedIds.add(c.msg.id)
        for (const t of c.tokens) contextTokens.add(t)
      }
    }

    for (const c of windowCandidates) {
      if (selectedIds.has(c.msg.id)) continue
      const isProblem = PROBLEM_SIGNAL_RE.test(c.msg.text)
      if (isProblem && (hasOverlap(c.tokens, contextTokens) || windowDirect.length > 0)) {
        selectedIds.add(c.msg.id)
      }
    }

    if (
      RE_CONTEXT_TRIGGER.test(qEntry.msg.text.trim()) &&
      !windowCandidates.some(c => selectedIds.has(c.msg.id))
    ) {
      const nearest = windowCandidates.at(-1)
      if (nearest) selectedIds.add(nearest.msg.id)
    }
  }

  const questions = input.messages
    .filter(m => selectedIds.has(m.id))
    .map(toContractMessage)

  return {
    quotes,
    questionIds: questions.map(q => q.id),
    questions
  }
}

/**
 * 执行提取并立即用 shared/contract.mjs 的 checkExtract 校验结果。
 */
export function extractAndVerify(input) {
  const result = extractChat(input)
  checkExtract(input, result)
  return result
}
