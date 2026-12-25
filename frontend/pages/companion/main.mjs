import {createBridge} from '../../codex/bridge.mjs'
import {split,checked} from '../../../video-engine/studio/board.mjs'
import {createLink} from './service.mjs'
import {workbench} from './work.mjs'
import {synthesize} from './voice.mjs'
import {title,production} from './protocol.mjs'
import {nativeTools} from './native.mjs'
async function run(){
  if(process.platform!=='win32'||Number(process.versions.node.split('.')[0])<22){
    console.error('请在 Windows 上使用 Node.js 22 或以上版本。')
    process.exitCode=1
    return
  }
  const bridge=createBridge()
  const native=nativeTools()
  const server=await createLink({check:async()=>({...await bridge.status(),localFilm:native.localFilm,filmReason:native.filmReason}),
    create:()=>workbench({ask:bridge.ask,split,checked,say:synthesize,render:native.render,preview:native.preview})})
  console.log(native.localFilm?'已找到 FFmpeg 和本机绘图库，可在这台电脑合成有声 MP4。':
    '本机合成组件未齐，仍可用网页合成。缺少 '+(native.filmReason==='ffmpeg'?'FFmpeg':'Codex 绘图库')+'。')
  console.log('\n  '+title+'\n\n  1. 保持本窗口开启，先在本机 Codex 中登录 ChatGPT。\n  2. 回到 '+production+'/ ，点击「连接并行助手」。\n  3. 在弹出的本机窗口确认网址并点允许。连接后回网页操作。\n\n  这里只运行在此电脑上。不用输入密码或密钥。按 Ctrl+C 退出。\n')
  process.once('SIGINT',()=>server.close())
}
run().catch(e=>{
  console.error(e.code==='EADDRINUSE'?'本机连接端口已占用。升级时先在旧助手的启动窗口按 Ctrl+C 退出，再运行新版 Start.cmd。若已是新版，请回网页连接。':'未能启动拾金助手，请确认系统允许使用本机回环连接。')
  process.exitCode=1
})
