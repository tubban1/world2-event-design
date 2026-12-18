# #29 一键生成印刷文件 — 一页说明
入口：https://event.world2.co/?view=print
一键生成 ZIP（10 个虚构原创活动标识矢量示例、尺寸及预检清单），可导入 1–30 项 JSON 尺寸表，每项可含 JPEG；MCP 可通过 export_print_batch 一键生成和下载十项示例，也可输入自定义尺寸表。大稿件请用网页工具本地处理。毫米输入，PDF 中含 MediaBox、TrimBox、BleedBox、裁切线、材质、编号。可上传 JPEG 原稿，按出血覆盖裁剪，低于 300 DPI 拒绝；仅限灰阶/RGB JPEG，不支持 PDF/AI/PSD、CMYK 或印厂 ICC/PDF-X 流程。材质须英文标注，中文文字请在原稿中转为 JPEG；未嵌入字体，不是 PDF/X 或 CMYK 印厂认证。
## 验收矩阵
- 10 个尺寸出血（40）：PDFKit 独立真实打开、尺寸验证 10/10 PASS。
- 标注命名（25）：10 个编号文件与材质/裁切线 PASS。
- 图片分辨率（15）：10 个矢量稿无栅格分辨率限制；JPEG 正反例及 PDF 打开 PASS；未做实际印刷。
- 说明（20）：PASS。稿件本地处理不外传。
## 五分钟演示
0–1 分钟选择示例；1–2 分钟调整尺寸/出血，生成 PDF；2–3 分钟打开 PDF 查看裁切线命名；3–4 分钟上传低 DPI JPEG 展示拦截及调整；4–5 分钟一键下载十份样例 ZIP 和预检表，PDFKit 复验。
## 证据
pdf/ 十个 PDF；raster-test.pdf 位图测试；screenshots/ 五张真实截图；scripts/verify-pdf.swift。


P1 证据：event-print.zip、size-table.json、06-batch-preflight.png；unzip -t 全部通过。
