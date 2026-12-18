# #29 一键生成印刷文件 — 一页说明
入口：https://event.world2.co/?view=print
10 个虚构原创矢量示例设计及尺寸；毫米输入，PDF 中含 MediaBox、TrimBox、BleedBox、裁切线、材质、编号。可上传 JPEG 原稿，按出血覆盖裁剪，低于 300 DPI 拒绝；仅限灰阶/RGB JPEG，不支持 PDF/AI/PSD、CMYK 或印厂 ICC/PDF-X 流程。材质/设计文字使用 ASCII，中文未嵌入字体。
## 验收矩阵
- 10 个尺寸出血（40）：PDFKit 独立真实打开、尺寸验证 10/10 PASS。
- 标注命名（25）：10 个编号文件与材质/裁切线 PASS。
- 图片分辨率（15）：10 个矢量稿无栅格分辨率限制；JPEG 正反例及 PDF 打开 PASS；未做实际印刷。
- 说明（20）：PASS。稿件本地处理不外传。
## 五分钟演示
0–1 分钟选择示例；1–2 分钟调整尺寸/出血，生成 PDF；2–3 分钟打开 PDF 查看裁切线命名；3–4 分钟上传低 DPI JPEG 展示拦截及调整；4–5 分钟查看十份样例与 PDFKit 复验。
## 证据
pdf/ 十个 PDF；raster-test.pdf 位图测试；screenshots/ 五张真实截图；scripts/verify-pdf.swift。

