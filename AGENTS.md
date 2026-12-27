# 轻舟工程铁律
- 零构建零依赖。manifest.json、index.js、src/*.js 为原生 ES Module，tests/*.test.mjs 仅用 node:test。提交前 npm run check && npm test。
- Clean-room 原创代码、结构、数据和界面。六个生态项目只读 README 或公开能力说明，绝不复制、改写或搬运其实现和样式。
- 所有增强独立开关、默认保守。安全模式彻底撤销注入 DOM、样式、事件、观察器、计时器、动画帧和未完操作。不得破坏宿主数据。
- 启动区分 ST / TT，尽力识别 <2.4、2.4、>=2.5，重点 TT 2.5.1+ 和 iOS WKWebView。探测 omnic-core-engine、ST-BaiBai-Tools、baibaitt、cocktail、cocktail-plus、st-mate、wbo、snapshot / Chrono。原生或同类能力在开关旁提示避让，保留手动决定权。
- 不接管聊天虚拟化、CodeMirror，不重写正则、预设或世界书列表。不劫持 fetch、不注册 Service Worker、不做后端插件或全局主题、不用 --tt-ime-bottom。优先 api.extension.store，回退 extension_settings / localStorage。CSS 相邻和通用兄弟组合符后必须是类、ID 或属性，不在大容器用 :has()。
- 黑匣子和诊断严格白名单，禁止聊天、角色、人设、世界书正文、密钥、URL、原始异常信息。关键确认、错误、授权一律放行。禁止自动安装更新。
- 每次完成本仓库的改动并通过检查后，提交并推送到 `origin/main`，确认远端与本地提交一致。
