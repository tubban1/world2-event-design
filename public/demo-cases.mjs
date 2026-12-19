import {catalog} from './core.mjs';
import {printSamples} from './print.mjs';

export const DEMO_VERSION='SAIG-26-29-v1';
export const DEMO_BASE='https://event.world2.co';
export const venueCases=[
  {key:'A',name:'A 会场 · 新品发布会',width:18000,depth:12000,brief:'新品发布会 60 人',tax:600,venue:{obstacles:[]}},
  {key:'B',name:'B 会场 · 产品展会',width:12000,depth:9000,brief:'产品展会',tax:900,venue:{obstacles:[]}}
];
export const priceTable=catalog;
export const printSpecs=printSamples;
export const assetPath=name=>'/demo-assets/'+name;
export const demoNames={26:'活动布置方案',27:'物料清单与报价',28:'施工进度与验收',29:'印刷文件生成'};
export const orderPrompts={
  26:'用固定案例 A（18 × 12 米，60 人新品发布会，6% 税率）和 B（12 × 9 米，产品展会，9% 税率）演示两次完整设计。依照标准模板输出点位图与坐标、三维示意、物料尺寸/材质/数量及含税报价，并展示 A 场 P03 座位从 30 改为 25 后的准确变化。',
  27:'用固定案例 A 的点位清单、价格表与 6% 税率进行计算。核对预置的五处错误报价，逐项报告错误、错误值和准确值，给出未税、税额、含税及人民币大写。',
  28:'用固定案例 A 的正常三维几何参考图和三张几何差异回归图演示验收。预置人工确认记录为 P01 完成、P02 不符、P04 缺项；其他点位待验收。比较图像，展示实际差异值、确认后的进度分项与逐点状态。这些是同类几何算法回归图。设计效果图与摄影式现场照片的测试请使用 inspect_event。',
  29:'根据预置的十项设计稿及尺寸表生成带材质标注、四边 3 毫米出血和裁切线的 PDF，按 PR-01 至 PR-10 编号输出 ZIP 及预检表。实际测试 400×400 像素 JPEG 的低分辨率拒绝与 20×20 毫米合格样例。'
};
export function agentPrompt(order){
  return `请连接 World2 Event MCP（Streamable HTTP，${DEMO_BASE}/mcp，无需认证），使用已配置连接。请实际调用 run_order_demo，参数 {"order":${order}}。本次为 SAIG 第 ${order} 题固定演示，版本 ${DEMO_VERSION}，素材已内置。${orderPrompts[order]} 请直接展示 MCP App 和工具真实输出，使用中文，金额从分转换为元、尺寸保留毫米。不要代入其他样例、修改固定输入或自行编造结果。只运行虚构演示，不保存云端。若工具调用失败，请明确报告。`;
}
