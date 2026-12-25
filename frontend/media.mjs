// 以已核对的文件生成一次性预览和下载链接，离开本次确认页时释放。
import {check} from '../shared/contract.mjs'
import {tabFetch} from './api.mjs'

export function mediaAddress(value) {
  const origin = globalThis.location?.origin || 'http://localhost'
  check(typeof value === 'string' && value.trim(), '成片缺少下载地址。')
  const url = new URL(value,origin)
  check(url.origin === origin && ['http:', 'https:'].includes(url.protocol) &&
    !url.username && !url.password, '请检查成片地址是否来自当前服务。')
  return url
}

export function ensurePlayable(video,wide=false) {
  check(video.readyState >= 3, '浏览器暂时无法播放此文件。')
  check(video.videoWidth > 0 && (wide?video.videoWidth===1920&&video.videoHeight===1080:video.videoHeight * 9 === video.videoWidth * 16),
    wide?'视频不是 16:9 高清横屏，请检查渲染结果。':'视频不是 9:16 竖屏，请检查渲染结果。')
  check(Number.isFinite(video.duration) && video.duration > 0, '无法确认成片时长。')
  return Number(video.duration.toFixed(2)) + ' 秒'
}

// 两个文件共享一个名称。只取任务标记，不将讲师、标题或原始编号写入文件名。
async function downloadStem({jobId,revision}) {
  check(typeof jobId === 'string' && jobId.trim(), '缺少任务编号，请重新查询。')
  const bytes = new TextEncoder().encode(jobId)
  const tag = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256',bytes),0,6)
    : crypto.getRandomValues(new Uint8Array(6))
  return 'shijin-v' + revision + '-' + Array.from(tag,n => n.toString(16).padStart(2,'0')).join('')
}

export async function prepareDownload(result,{signal,request = tabFetch,links = URL,timeout = 60000}) {
  signal.throwIfAborted()
  check(result?.status === 'succeeded' && Number.isSafeInteger(result.revision) &&
    result.revision === result.publication?.revision, '成片或发布单版本不匹配。')
  mediaAddress(result.videoUrl)
  const deadline = new AbortController()
  const stop = AbortSignal.any([signal,deadline.signal])
  const timer = setTimeout(() => deadline.abort(), timeout)
  const urls = []
  function dispose() {
    for (const url of urls.splice(0)) links.revokeObjectURL(url)
  }
  try {
    const response = await request(result.videoUrl, {signal:stop,redirect:'error',cache:'no-store'})
    stop.throwIfAborted()
    check(response.status === 200,'成片暂不可用，请重新查询。')
    const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    check(['video/mp4','application/octet-stream'].includes(type), '服务没有返回 MP4 文件。')
    const blob = await response.blob()
    const header = await blob.slice(4,8).text()
    stop.throwIfAborted()
    check(blob.size >= 12 && header === 'ftyp', '成片为空或格式异常。')
    const stem = await downloadStem(result)
    stop.throwIfAborted()
    const {title,cover,caption,tags,revision} = result.publication
    const sheet = new Blob([JSON.stringify({title,cover,caption,tags,revision},null,2)+'\n'], {type:'application/json'})
    urls.push(links.createObjectURL(blob.slice(0,blob.size,'video/mp4')))
    urls.push(links.createObjectURL(sheet))
    signal.addEventListener('abort',dispose,{once:true})
    return {stem,video:urls[0],publication:urls[1],bytes:blob.size}
  } catch (err) {
    dispose()
    if (deadline.signal.aborted) throw Error('读取成片超时，请重新查询。')
    if (err instanceof TypeError) throw Error('读取视频失败，请检查服务后重试。')
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export function decodePreview(video,url,signal,timeout = 15000,wide=false) {
  return new Promise((resolve,reject) => {
    signal.throwIfAborted()
    const timer = setTimeout(() => fail(Error('浏览器解码超时，请重新查询。')), timeout)
    const stop = () => fail(signal.reason)
    const broken = () => fail(Error('无法播放成片，请检查 MP4 格式和浏览器支持。'))
    function cleanup() {
      clearTimeout(timer)
      signal.removeEventListener('abort',stop)
      video.removeEventListener('error',broken)
      video.removeEventListener('canplay',ready)
    }
    function fail(error) {
      cleanup()
      reject(error)
    }
    function ready() {
      cleanup()
      try { resolve(ensurePlayable(video,wide)) } catch (e) { reject(e) }
    }
    signal.addEventListener('abort',stop,{once:true})
    video.addEventListener('error',broken)
    video.addEventListener('canplay',ready)
    video.preload = 'auto'
    video.src = url
  })
}
