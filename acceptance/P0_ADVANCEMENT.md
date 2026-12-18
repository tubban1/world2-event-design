# P0 推进验收（2026-12-18）
## 已复验
- 6dcde82/c496c5d 已推送；线上 12 个 MCP 工具，实际 Neon 新建、二次保存、读取、历史和冲突/无授权拒绝。
- 7fa5689：真实 WebGL/GLTFLoader，依据点位生成椅子实例；本地 Chrome 30 把椅子 + 两个资产构件共 32 个 GLB 实例全部加载；编辑座位数后 31 个，零加载失败，并验证报价。参见 26/screenshots/06-real-glb.png、07-edited-glb.png。
- 57ffba9：区分设计 revision 和云存档 persistedRevision，Web 可显式授权云存档。线上 Chrome 成功保存两版、历史 [2,1]、新页面恢复点位及 GLB、14 件编辑数量和对应报价。参见 08-production-glb.png、09-production-cloud-history.png。
- 后续增量：统一模型目录、型号进入 BOM 和报价校验；新增/删除物料点位、灯光架参数化几何；MCP render_preview 返回同源实例和资产清单；真实本地 Chrome 验证新增灯光架进入 BOM，见 10-added-light-rig.png；22 项自动测试通过，构建成功。
## 复验命令
npm ci；npm run build；npm test；node scripts/scene-acceptance.mjs；配置合法专用令牌后运行 node --env-file=.env.local scripts/cloud-acceptance.mjs。
## 限制
资产按实际模型引用，未搬运全部 Interior 模型；舞台/灯架非结构安全认证。MCP 内嵌为二维工作台，Web 才有三维交互。真实线上双租户令牌隔离尚未实测（已做存储层及认证单测），云存档需要项目专用令牌，尚无用户登录/发放流程。报价按物料 SKU 定价，可编辑，并非经供应商核实的型号专属单价。图纸自动识别、照片识别和正式印前交付尚未独立验收。不是四道订单的最终验收。
