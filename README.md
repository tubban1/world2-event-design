# World2 Event Design
活动布置、报价、施工验收及印刷文件。虚构比赛示例，所有 Web 项目数据存于浏览器，可导入导出，不需要共享数据库。
## 使用
https://event.world2.co/
Node 22: npm test；npm run build；npm run dev（127.0.0.1:4179）。
MCP /mcp：Streamable HTTP 单次 JSON 响应，9 个工具；工具执行必须提供当前项目专用 Bearer token，初始化与工具发现开放。项目快照由调用者保存；无跨浏览器同步，服务端不储存项目/照片。请勿把 token 放在公开文档或 URL。
## 独立订单
- [27](acceptance/27/README.md) 物料报价
- [26](acceptance/26/README.md) 布置设计
- [28](acceptance/28/README.md) 施工验收
- [29](acceptance/29/README.md) 印刷
## 复验
npm test（14 项）；node scripts/samples.mjs；swift scripts/verify-pdf.swift（macOS PDFKit）。浏览器验收在 Mac 使用已安装 Chrome 与 playwright-core：可安装 playwright-core 后 node scripts/browser-acceptance.mjs，或使用已存在的 sibling 依赖。证据是本地真实浏览器截图，不是模拟 UI。
## 范围
本版为独立可跑 MVP。空间规则生成，不是通用自然语言设计模型，不自动识别图纸；World2 交换适配器不等同于既有 3D 资产接入。现场照片的局部色彩比较不等同于可靠视觉识别；所有现场安全和设计质量须人工验收。参赛复用许可待主办方确认。

