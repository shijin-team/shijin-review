// 与创作数据和视频画风完全分开。只接受三种网页外观和跟随系统。
export const choices = [
  {id:'folio', label:'纸上拾金', detail:'暖纸与水墨，适合细读原话。'},
  {id:'studio', label:'暗场剪辑', detail:'低亮工作台，适合预览分镜。'},
  {id:'poster', label:'灵感画报', detail:'醒目大字，按封面挑选练习。'},
  {id:'system', label:'跟随系统', detail:'浅色用纸上拾金，深色用暗场剪辑。'}
]
const valid = value => choices.some(item => item.id === value)
const key = 'sjAppearanceV1'

export function resolveSkin(value, dark=false) {
  if (value === 'system') return dark ? 'studio' : 'folio'
  return valid(value) ? value : 'folio'
}

export function initialChoice(search, saved) {
  const values = new URLSearchParams(search).getAll('appearance')
  if (values.length === 1 && valid(values[0])) return values[0]
  return valid(saved) ? saved : 'folio'
}

export function preferenceStore(browser) {
  // 便携版每次启动端口不同。回环地址使用仅含样式名的同主机偏好；
  // 其他站点使用按源隔离的存储。禁止存储时只改变当前页面。
  const loopback = ['127.0.0.1','localhost','[::1]'].includes(browser.location.hostname)
  function read() {
    try {
      if (!loopback) {
        const value = browser.localStorage.getItem(key)
        return valid(value) ? value : null
      }
      const matches = browser.document.cookie.split(';').map(v=>v.trim()).filter(v=>v.startsWith(key+'='))
      const value = matches.length === 1 ? matches[0].slice(key.length+1) : null
      return valid(value) ? value : null
    } catch { return null }
  }
  function save(value) {
    if (!valid(value)) return false
    try {
      if (loopback) browser.document.cookie = key+'='+value+'; Path=/; Max-Age=31536000; SameSite=Strict'
      else browser.localStorage.setItem(key,value)
      return read() === value
    } catch { return false }
  }
  return { read, save }
}
