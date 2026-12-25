# 拾金 · 把讲师群聊变成有出处的短视频

树成林 AI 营线上黑客松 · 赛道五「内容旧资产转换」

[打开正式创作台](https://shijin-creator.pages.dev/)　·　[解决方案与使用说明](https://larkcommunity.feishu.cn/docx/SW9AdgLrKo5cthxhdyOcXyQYn8d)　·　[一页操作指南](docs/quickstart.pdf)　·　[下载源码 ZIP](https://github.com/shijin-team/shijin-review/archive/refs/heads/main.zip)

老师在群里先发“要是对不准”，下一条才说“先松开再看四个角的位置”。把第二条单独剪成口播，就丢了使用条件。拾金把选题、口播分镜和原话编号放在一起，让讲师和内容编辑在出片前逐句核对。

## 从折纸课开始

1. 下载 [50 条合成记录](examples/paper-input.json)，在创作台选择或拖入这个 JSON，核对讲师 `teacher-01`。也可直接点「试用合成对话」，先用浏览器规则看选题和原话。
2. 在「自定义选题偏好」填写“给第一次带孩子折纸的家长讲，纸角对不准时怎么补救”。如已连接个人模型，可点「用 GPT 提取选题」。推荐结果可能不同，检查第 11 至 15 条，按需补选。
3. 核对选题和出处，生成口播后检查 `wx-12` 的适用条件有没有留在 `wx-13` 的动作前。试改一句，点「保存改稿」，查看稿件版本与发布单。
4. 完成声音和画面设置，确认有权使用素材，生成后播放到末句。下载 MP4、稿件与出处、发布单。关页前请保存文件，后续可用「继续已有稿件」读回稿件 JSON。

## 升级 Windows 助手并接着做旧稿

若口播提到「Token 相对贵」或「Token 用量」，旧版可能在第一批配图前误报隐私风险。本版允许正常的用量和计费说明。网页会标出需复核的镜号或字段，遇到凭据、联系方式或链接仍会暂停。

1. 保留正在编辑的网页，先点「下载稿件与出处」。在授权小窗点「断开并关窗」，到旧助手启动窗口按 Ctrl+C 退出。
2. 下载[新版 Windows 并行助手](https://shijin-creator.pages.dev/shijin-gpt-windows.zip)，解压到新目录，双击 `Start.cmd`。保留启动窗口。
3. 回原页重新连接并授权，重新勾选「已核对口播与出处」，点「本机生成完整视频」。若另开了[正式创作台](https://shijin-creator.pages.dev/)，可从「继续已有稿件」读入刚保存的 JSON。稿件文件不包含之前的配图和授权。

## 两种使用方式

| 需要做什么 | 从哪里开始 | 环境 |
| --- | --- | --- |
| 核对记录、规则选题、查看源码 | 正式站或本地静态预览 | 桌面 Edge / Chrome，免模型登录 |
| 用个人 GPT 选题、写稿、配图和本机制作 | 正式站 + Windows 并行助手 | 64 位 Windows、已登录的桌面 Codex、普通话语音、FFmpeg |

### 在正式站连接本机

使用可以调用 **GPT‑6.3 Astra**（`gpt-6.3-astra`）的个人 ChatGPT 账号登录桌面 Codex。在正式站点「连接本机 GPT」，解压页面提供的并行助手，双击 `Start.cmd` 并保留启动窗口。点「连接并行助手」，核对正式网址后允许，保持授权小窗开启。详见[助手使用说明](frontend/pages/companion/README.txt)。

- 网页不要求填写 API 密钥，团队不提供共享凭据。用户选择模型功能时使用本人的账号额度。原文件在浏览器解析，模型工作使用经确认的文字、偏好与必要的画面要求。只使用获准且已脱敏的材料。
- 在「画面与声音」选择「本机制作」，按稿配图并逐句配音。可选 1 至 3 组并行。勾选使用确认后点「本机生成完整视频」。Windows 普通话语音和 Codex 运行环境的绘图库需可用，FFmpeg 需在 PATH 中，支持 libx264 和 AAC。缺少编码组件可选择支持 H.264 / AAC 编码的浏览器进行网页合成。
- 网页版竖屏为 720 × 1280。成片回到发起任务的个人页面，不上传云端。点「断开」或关闭授权窗口可结束连接。桌面版样片与网页流程在飞书中分开说明。

### 从公开源码构建

安装 Node.js 22.15 或更高版本及 npm，推荐使用 Node.js 26。在解压后的项目根目录执行下面的命令。首次安装从 npm 公共仓库获取锁定的依赖，不需要 GitHub 账号或私有仓库访问权。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm run verify
npm start
```

在浏览器打开 [本地静态预览](http://127.0.0.1:4173/)。Windows PowerShell 如果限制运行 npm 脚本，可将命令中的 `npm` 写成 `npm.cmd`。按 Ctrl+C 停止预览。

`npm run build` 生成 `dist/` 和其中的并行助手压缩包。`npm run verify` 校验 [21 个构建文件的清单](docs/build-manifest.json)，不会调用模型或生成视频。助手限定正式站来源，本地预览只用于查看页面和检查文件导入、原话与规则流程。要体验个人模型，请用顶部正式站链接。

## 评审源码范围

本仓库独立收录 2026 年 12 月 25 日 23:46 公网版需要的前端和本机助手源码，以及构建所用的选题、提取和画面模块。构建直接读仓库内文件，省去从团队私有仓库取指定版本的步骤。

为便于独立评审，文件导入区的第三方导出工具入口改为合成示例和使用说明。构建结果中仅 `studio.js` 与当晚正式站不同，其余 20 项一致。仓库不含第三方导出程序、个人账号、真实聊天、团队工作记录或额外音色包。源码提供可读文件导入，不读取微信加密数据库。

| 位置 | 用途 |
| --- | --- |
| [frontend/chat-import](frontend/chat-import) · [data-pipeline](data-pipeline) | 可读记录解析、讲师核对与原文索引 |
| [content-rules](content-rules) · [shared](shared) | 选题依据和数据格式 |
| [frontend/codex](frontend/codex) · [frontend/pages](frontend/pages) | 模型任务、页面交互、编辑与导出 |
| [video-engine](video-engine) · [frontend/media](frontend/media) | 分镜、图形与画面处理 |
| [frontend/pages/companion](frontend/pages/companion) | 本机授权、并行绘图、配音及编码 |

第三方组件的许可与署名见 [第三方声明](docs/third-party.txt)。
