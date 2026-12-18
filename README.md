# World2 Event Design
活动布置、报价、施工验收及印刷文件。虚构比赛示例，项目可在浏览器编辑、导入导出，也可通过项目专用授权令牌显式保存至 Neon。
## 使用
https://event.world2.co/
Node 22: npm test；npm run build；npm run dev（127.0.0.1:4179）。
MCP /mcp：Streamable HTTP 单次 JSON 响应，13 个工具；工具执行必须提供当前项目专用 Bearer token，初始化与工具发现开放。云存档使用 save_project(project, expectedRevision)，新项目传 0，后续使用 load_project 返回的 persistedRevision；设计版本与存档版本独立。显式云保存包含项目内照片。未经授权无法读取；本地模式不自动上传。请勿把 token 放在公开文档或 URL。
## 独立订单
- [27](acceptance/27/README.md) 物料报价
- [26](acceptance/26/README.md) 布置设计
- [28](acceptance/28/README.md) 施工验收
- [29](acceptance/29/README.md) 印刷
## 复验
npm test（26 项）；node scripts/samples.mjs；swift scripts/verify-pdf.swift（macOS PDFKit）。浏览器验收在 Mac 使用已安装 Chrome 与 playwright-core：可安装 playwright-core 后 node scripts/browser-acceptance.mjs，或使用已存在的 sibling 依赖。证据是本地真实浏览器截图，不是模拟 UI。
## 范围
本版为独立可跑 MVP。空间规则生成，不是通用自然语言设计模型，不自动识别图纸；Web 三维视图接入已核验的 Interior GLB，舞台、屏幕和灯光架采用参数化示意构件；MCP 提供相同点位和模型引用，内嵌工作台暂为二维编辑。现场照片的局部色彩比较不等同于可靠视觉识别；所有现场安全和设计质量须人工验收。参赛复用许可待主办方确认。


赛事自测与样例下载：https://event.world2.co/acceptance/index.html（虚构数据；尚待导师现场验收）。
