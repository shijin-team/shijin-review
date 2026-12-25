import {readFileSync,existsSync,mkdirSync,writeFileSync,lstatSync,readdirSync,realpathSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname,join,resolve,relative,sep} from 'node:path'
import {createRequire} from 'node:module'
import {assets,assertFile,audit,allow,helperName} from './audit.mjs'
import {archive} from './companion/archive.mjs'

const root=fileURLToPath(new URL('../..',import.meta.url))
const fe=join(root,'frontend'),dir=join(root,'dist')
const tools=join(root,'node_modules')
const esbuild=createRequire(import.meta.url)(join(tools,'esbuild'))
// 评审版使用打包时已固定的本地源码，构建无需私库或 Git 历史。
const teamRoots=new Set(['video-engine','content-rules','data-pipeline'])
function show(path){return readFileSync(join(root,path))}
const aliases=['chat-import/direct.mjs','wechat-share/panel.mjs','api.mjs'].map(f=>join(fe,f))
const plugin={name:'shijin-browser',setup(build){
  build.onResolve({filter:/\.mjs$/},args=>{
    const file=args.path.startsWith('/')?resolve(root,args.path.slice(1)):resolve(args.resolveDir,args.path)
    if(aliases.includes(file))return {path:join(fe,'pages','import.mjs')}
    if(args.path==='/desk/desk.mjs'||file===join(fe,'codex','panel.mjs'))
      return {path:'desktop',namespace:'disabled'}
    const relativePath=relative(root,file).split(sep).join('/')
    if(relativePath==='shared/contract.mjs')return {path:file,namespace:'file'}
    if(teamRoots.has(relativePath.split('/')[0])){
      if(!/^(?:video-engine\/(?:studio|ink)\/[a-z-]+|content-rules\/screen\/screen|data-pipeline\/extract)\.mjs$/.test(relativePath))
        throw Error('未批准的上游文件 '+relativePath)
      return {path:relativePath,namespace:'team'}
    }
  })
  build.onLoad({filter:/.*/,namespace:'team'},args=>({
    contents:show(args.path),resolveDir:dirname(join(root,args.path)),loader:'js'
  }))
  build.onLoad({filter:/.*/,namespace:'disabled'},()=>({contents:'export const mount=undefined'}))
}}
const files=new Map()
function add(name,content){
  const bytes=Buffer.from(content)
  assertFile(name,bytes)
  if(files.has(name))throw Error('重复文件 '+name)
  files.set(name,bytes)
}
const source=name=>readFileSync(join(fe,name))
const html=source('index.html').toString('utf8')
  .replace(/  <script type="module" src="\/app\.mjs"><\/script>\s*<script type="module" src="\/appearance\/boot\.mjs"><\/script>/,
    '  <meta name="referrer" content="no-referrer">\n  <link rel="stylesheet" href="/pages.css">\n  <script type="module" src="/studio.js"></script>')
  .replace('<body data-mode="mock">','<body data-mode="pages" data-review="enabled" data-d3="enabled" data-lessons="enabled">')
  .replace('href="/sample"','href="/intake/poster.json"')
if(!html.includes('/studio.js')||!html.includes('data-mode="pages"')||html.includes('src="/app.mjs"'))throw Error('网页入口发生了变化，停止发布')
add('index.html',html)
add('404.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>拾金 · 找不到此页</title><h1>找不到此页</h1><a href="/">返回拾金创作台</a></html>')
add('_headers',source('pages/headers.txt'))
add('pages.css',source('pages/pages.css'))
for(const name of assets)add(name,source(name))
// 仅供用户从创作台点选的四个合成课程，不复制测试目录。
for(const key of ['poster','record','sheet'])add('intake/'+key+'.json',source('fixtures/intake/'+key+'.json'))
add('same-name.json',show('data-pipeline/examples/same-name.json'))
const notices='mp4-muxer 5.2.2\n'+readFileSync(join(tools,'mp4-muxer','LICENSE'),'utf8')+'\n\n'+
  source('chat-import/html-text.mjs').toString('utf8').split('*/')[0].slice(3)+'\n\n'+
  source('wechat-share/LICENSE-WeChatBridge.txt').toString('utf8')
for(const key of ['Vanilagy','htmlparser2','entities 6.0.1','Copyright (c) 2026 qzz0518'])
  if(!notices.includes(key))throw Error('缺少第三方声明 '+key)
add('licenses.txt',notices)
// 可单独下载的本机助手。固定入口，只打包 Node 内置模块与创作所需的校验和任务。
const companion=await esbuild.build({
  absWorkingDir:root,entryPoints:['frontend/pages/companion/main.mjs'],platform:'node',format:'cjs',target:'node22',
  bundle:true,write:false,metafile:true,charset:'utf8',plugins:[plugin],legalComments:'inline',minifySyntax:true
})
for(const name of Object.keys(companion.metafile.inputs)){
  if(!/^(?:frontend\/(?:pages\/companion\/(?:main|work|service|voice|protocol|popup|native|film)|pages\/(?:rules|voice-file|draw-queue|motion-paint|illustrate)|codex\/(?:tasks|bridge)|media\/(?:sequence|sequence-tasks|illustration|common|motion|motion-task|motion-draw|draw|director)|chat-import\/query|draft|effort|intake)|team:video-engine\/studio\/(?:board|direct)|shared\/contract)\.mjs$/.test(name))
    throw Error('需复核助手依赖 '+name)
}
const windowsText=file=>source('pages/companion/'+file).toString('utf8').replace(/\r?\n/g,'\r\n')
add(helperName,archive({'Start.cmd':windowsText('Start.cmd'),'assistant.cjs':companion.outputFiles[0].text,
  'README.txt':'\ufeff'+windowsText('README.txt')}))
const build=await esbuild.build({
  absWorkingDir:root,entryPoints:{studio:'frontend/appearance/boot.mjs','organize-worker':'frontend/chat-import/organize-worker.mjs'},
  platform:'browser',format:'esm',outdir:dir,target:'es2022',charset:'utf8',bundle:true,minify:true,
  write:false,legalComments:'inline',nodePaths:[tools],plugins:[plugin],metafile:true,
  define:{__SHIJIN_PAGES__:'true'}
})
for(const path of Object.keys(build.metafile.inputs)){
  if(!/^(?:frontend\/(?!local\/|offline\/|wechat\/|codex\/|fixtures\/|server\.|.*\.test\.)|node_modules\/mp4-muxer\/build\/|team:|disabled:|shared\/contract\.mjs)/.test(path))throw Error('意外依赖 '+path)
}
for(const output of build.outputFiles)add(relative(dir,output.path),output.contents)
if(allow.length!==files.size)throw Error('发布清单不完整')
if(existsSync(dir)&&(lstatSync(dir).isSymbolicLink()||realpathSync(dir)!==join(realpathSync(root),'dist')))throw Error('输出目录重定向')
if(existsSync(dir)&&readdirSync(dir).length)audit(dir,{previous:true})
for(const [name,bytes] of files){
  const out=join(dir,name)
  mkdirSync(dirname(out),{recursive:true})
  if(existsSync(out)&&(lstatSync(out).isSymbolicLink()||lstatSync(out).nlink!==1))throw Error('输出路径非普通文件')
  writeFileSync(out,bytes)
}
const {id,count,sum,largest}=audit(dir)
console.log(JSON.stringify({id,count,sum,largest},null,2))
