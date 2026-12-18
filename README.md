# World2 Event Design
活动布置、报价、施工验收及印刷文件。虚构比赛示例，项目可在浏览器编辑、导入导出，也可显式保存至 Neon 的共享匿名空间。
## 使用
https://event.world2.co/

首页提供可复制的安装及试用提示词和四类示例。第26题真实智能体入口为 /design.html，支持文字、场地图片、可移动点位、自动人流动线、同源几何示意、AI 效果图与精确报价。第27–29题真实智能体入口为 /orders.html?order=27、28、29，支持文字、图片及结构化文件，实际执行报价、图像验收及印刷预检。模型使用服务端 LLM_BASE_URL、LLM_API_KEY、LLM_MODEL、IMAGE_GEN_MODEL。现场固定 Agent 演示入口为 `/demo.html`，`run_order_demo({order:26|27|28|29})` 实际运行固定案例并返回原始输入与精确输出。仅使用虚构内置资料，不保存云端。客户端需要支持远程 MCP（Streamable HTTP），无需 token 或其他认证。客户端无法自行安装时，按提示在客户端配置服务地址。仅支持工具的客户端也可以读取文本结果。支持 MCP Apps 的客户端可打开中文工作台，查看及下载三维几何示意图、编辑点位和报价、校对报价、上传同角度参考图和现场照片打卡、下载进度与批量印刷文件。大图片稿件可使用网页工作台在本机处理。点位修改先在工作台生效，需要跨会话使用时请显式保存云端版本并重新读取。

独立浏览器工作台入口为 `/workspace.html`，原有 `/?view=layout` 等验收链接仍可使用。
Node 22: npm test；npm run build；npm run dev（127.0.0.1:4179）。
MCP /mcp：Streamable HTTP 单次 JSON 响应，23 个工具全部免认证，无需配置 Bearer token。云存档使用 save_project(project, expectedRevision)，新项目传 0，后续使用 load_project 返回的 persistedRevision；设计版本与存档版本独立。显式云保存包含项目内照片，所有匿名存档归入共享的 anonymous 身份；知道项目编号的人均可读取或修改，请勿上传敏感信息。本地模式不自动上传。
## 独立订单
- [27](acceptance/27/README.md) 物料报价
- [26](acceptance/26/README.md) 布置设计
- [28](acceptance/28/README.md) 施工验收
- [29](acceptance/29/README.md) 印刷
## 复验
npm test；node scripts/samples.mjs；swift scripts/verify-pdf.swift（macOS PDFKit）。浏览器验收在 Mac 使用已安装 Chrome 与 playwright-core：可安装 playwright-core 后 node scripts/browser-acceptance.mjs，或使用已存在的 sibling 依赖。证据是本地真实浏览器截图，不是模拟 UI。
运行 `node scripts/mcp-ui-acceptance.mjs` 在本机启动临时服务，用 Chrome 模拟 MCP Apps 宿主并调用真实 HTTP 接口。本地测试禁用数据库连接，截图写到 /tmp/event-*.png。
运行 `node scripts/demo-acceptance.mjs` 对比四个固定场景的所有输入和实际工具输出，验证桌面、手机和 MCP App；`EVENT_TEST_URL=https://event.world2.co` 可复验生产版本。固定图片可由 `scripts/build-demo-assets.mjs`（真实场景渲染）及 `scripts/build-demo-plans.mjs`（精确图纸与矢量预览）复建，场地参考照片为 AI 生成且已加标记。
## 范围
本版为独立可跑 MVP。空间规则生成，不是通用自然语言设计模型，不自动识别图纸；Web 三维视图接入已核验的 Interior GLB，舞台、屏幕和灯光架采用参数化示意构件；MCP 提供相同点位和模型引用，内嵌工作台暂为二维编辑。现场照片的局部色彩比较不等同于可靠视觉识别；所有现场安全和设计质量须人工验收。参赛复用许可待主办方确认。


赛事自测与样例下载：https://event.world2.co/acceptance/index.html（虚构数据；尚待导师现场验收）。
