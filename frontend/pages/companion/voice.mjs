import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {privateEnv} from '../../codex/bridge.mjs'
import {failure,clean} from '../../codex/tasks.mjs'
const execute=promisify(execFile)
// 使用普通文本合成。用户输入只从 UTF-8 管道读入，不拼接 PowerShell、不使用 SSML、不写磁盘。
const source=[
  "$ErrorActionPreference='Stop'",
  '[Console]::InputEncoding=[Text.UTF8Encoding]::new($false)',
  '[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)',
  '$lines=ConvertFrom-Json -InputObject ([Console]::In.ReadToEnd())',
  'Add-Type -AssemblyName System.Speech',
  '$reader=New-Object System.Speech.Synthesis.SpeechSynthesizer',
  'try {',
  "$zh=$reader.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq 'zh-CN' } | Select-Object -First 1",
  "if(-not $zh){throw 'VOICE_MISSING'}",
  '$reader.SelectVoice($zh.VoiceInfo.Name)',
  '$format=[System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(22050,[System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,[System.Speech.AudioFormat.AudioChannel]::Mono)',
  '$total=0',
  'foreach($line in $lines){',
  '  $memory=New-Object System.IO.MemoryStream',
  '  try {',
  '    $reader.SetOutputToAudioStream($memory,$format)',
  '    $reader.Speak([string]$line)',
  '    $reader.SetOutputToNull()',
  '    $total+=$memory.Length',
  "    if($total -gt 2646000){throw 'VOICE_LONG'}",
  '    [Console]::WriteLine([Convert]::ToBase64String($memory.ToArray()))',
  '  } finally {$memory.Dispose()}',
  '}',
  '} finally {$reader.Dispose()}'
].join('\n')
export async function synthesize(lines,signal){
  if(!Array.isArray(lines)||!lines.length||lines.length>40||lines.some(x=>typeof x!=='string'||!x.trim())||
    lines.join('').length>160)throw failure('VOICE_TEXT')
  clean(lines.join(''),160)
  signal?.throwIfAborted()
  const env=privateEnv()
  const shell=join(env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
  try{
    const job=execute(shell,['-NoProfile','-NonInteractive','-Command',source],{env,signal,windowsHide:true,cwd:tmpdir(),
      timeout:70000,maxBuffer:4200000})
    job.child.stdin.on('error',()=>{})
    job.child.stdin.end(JSON.stringify(lines),'utf8')
    const {stdout}=await job
    const parts=stdout.trim().split(/\r?\n/)
    if(parts.length!==lines.length||parts.some(p=>!/^[A-Za-z0-9+/]{50,}={0,2}$/.test(p)))throw Error('AUDIO')
    return {parts,rate:22050}
  }catch(e){
    if(signal?.aborted)throw failure('AI_CANCELLED')
    if(e.stderr?.includes('VOICE_MISSING'))throw failure('VOICE_MISSING')
    if(e.stderr?.includes('VOICE_LONG'))throw failure('VOICE_LONG')
    throw failure('VOICE_ERROR')
  }
}
