import { mount } from '../src/event-client.mjs'
import { drawEventEffect } from '../public/event-effect.mjs'
import { imageFeatures,compareImages,compareHistograms,comparisonText,pointReference,progress } from '../public/inspection.mjs'

export const appUri='ui://event/workspace.html'
export const appMime='text/html;profile=mcp-app'
export const eventApp=`<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>活动设计工作台</title>
<style>
*{box-sizing:border-box}
body{margin:0 auto;padding:16px;max-width:960px;color:#182642;background:white;font:14px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
h1,p,h2{margin:0}h1{font-size:20px}h2{font-size:16px}
header,nav,.line{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
small,#meta,#hint{font-size:13px;color:#536683}
button,input,select,a{font:inherit;color:inherit;border:1px solid #d5deed;border-radius:8px;background:white;padding:8px 12px;min-width:0}
button,a{cursor:pointer;font-weight:600}
button:hover{background:#eff4ff}
button:disabled{opacity:.55;cursor:default}
.primary,a{background:#305be5;color:white;border-color:transparent;text-decoration:none}
.primary:hover{background:#2347c9}
nav{justify-content:flex-start;border-bottom:1px solid #e1e6f1;margin:14px 0;gap:6px}
nav button{border:none;border-radius:0;border-bottom:3px solid transparent;color:#596982;padding:10px}
nav [aria-pressed=true]{color:#234ed8;border-color:currentColor}
[hidden]{display:none!important}
#effect{display:block;width:100%;max-height:430px;height:auto;background:#f3f6fb;border:1px solid #d6e1f2;border-radius:10px;margin:10px 0}
#plan{display:block;width:100%;height:auto;max-height:320px;margin:10px auto;background:#f5f8fe;border:1px solid #d6e1f2;border-radius:10px;padding:10px}
rect[data-point]{cursor:pointer}
rect.active{stroke:#173fc7;stroke-width:3;vector-effect:non-scaling-stroke}
text{pointer-events:none;fill:#182642;font-weight:600}
#fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:8px;margin:10px 0}
label{font-size:13px;color:#51627a}
input,select{display:block;width:100%;margin-top:4px;color:#17233f;padding:8px;font-size:16px}
#point{width:auto;max-width:100%}
#summary{background:#edf3ff;border-radius:12px;padding:15px;margin-bottom:12px}
#total{display:block;color:#2049c5;font-size:26px;font-variant-numeric:tabular-nums}
#price-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;padding:10px 0}#price-form .line{grid-column:1/-1}details{margin:14px 0;padding:12px;border:1px solid #d5deed;border-radius:10px}summary{font-weight:600;cursor:pointer}textarea{width:100%;font:inherit;min-height:100px;border:1px solid #d5deed;border-radius:8px;padding:8px}#quote-audit ul{padding-left:20px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:10px 4px;border-bottom:1px solid #e3e9f3}
th:first-child,td:first-child{text-align:left}
#inspection-form{margin-top:16px;padding:14px;border:1px solid #d5deed;border-radius:12px;background:#f8faff}
#inspection-form label{display:block;margin:10px 0}
#inspection-form input[type=file]{font-size:13px;background:white}
#inspection-form img{max-width:100%;max-height:200px;object-fit:contain;background:white;border-radius:8px}
#inspection-form .notice{color:#536683;margin:10px 0}
#comparison{margin:8px 0}#comparison.flag{color:#9c2c14;background:#fff1e8;padding:9px;border-radius:8px}#progress-meta{margin:4px 0;color:#536683;font-size:13px}
#checks .line{padding:12px 0;border-bottom:1px solid #e3e9f3}
#status:not(:empty){margin:10px 0;color:#234ecb}
#status.error{color:#af3220}
#file p{margin:12px 0 22px}#print-manifest{margin-top:16px}#print-manifest .line{padding:10px 0;border-bottom:1px solid #e3e9f3}
@media(max-width:480px){body{padding:12px}#fields{grid-template-columns:repeat(2,minmax(0,1fr))}nav button{padding:9px 6px}td,th{font-size:13px}nav{gap:2px}}
@media(max-width:520px){
  #cost thead{display:none}
  #cost tr{display:grid;grid-template-columns:1fr auto;align-items:center;padding:10px 0;border-bottom:1px solid #e3e9f3}
  #cost td{border:none;text-align:left;padding:1px 0}
  #cost td:first-child{grid-column:1/-1;font-weight:600;font-size:15px}
  #cost td:nth-child(2),#cost td:nth-child(3){grid-column:1;color:#536683}
  #cost td:nth-child(3)::before{content:"单价 ¥ "}
  #cost td:last-child{grid-column:2;grid-row:2/4;font-weight:600;font-size:15px}
  #cost td:last-child::before{content:"¥ "}
  #tax{margin-top:10px}
}
</style></head>
<body>
<header><div><h1 id="name">活动设计工作台</h1><p id="meta"></p></div><div class="line"><a id="design-link" hidden target="_blank" rel="noopener">打开交互点位图</a><button id="save" hidden>保存到云端</button></div></header>
<nav hidden><button data-panel="layout">会场布置</button><button data-panel="cost">物料报价</button><button data-panel="inspection">施工验收</button></nav>
<div id="layout" hidden>
<div class="line"><h2 id="diagram-title">平面示意图</h2><small id="stats"></small><button id="effect-toggle" type="button">查看空间效果</button></div>
<svg id="plan" aria-label="会场平面图"></svg><svg id="effect" hidden></svg><div id="effect-actions" class="line" hidden><small>三维示意 · 非实景</small><button id="effect-export" type="button">下载效果图</button></div>
<form hidden>
<div class="line"><select id="point" aria-label="选择点位"></select><small>左上角为原点 · 单位为毫米</small></div>
<div id="fields"></div><button type="button" id="reset" hidden>撤销未应用的修改</button>
<div class="line"><span id="hint"></span><button id="apply" class="primary">应用并更新报价</button></div>
</form>
</div>
<div id="cost" hidden>
<div id="summary">含税总价<strong id="total"></strong><p id="upper"></p></div>
<table><thead><tr><th>点位与物料</th><th>数量</th><th>单价（元）</th><th>小计（元）</th></tr></thead><tbody id="rows"></tbody></table>
<p id="tax"></p>
<details id="price-editor" hidden><summary>调整单价和税率</summary>
<form id="price-form">
<label>物料<select id="price-sku"></select></label>
<label>单价（元）<input id="price-value" type="number" step="0.01" min="0" required></label>
<label>税率（%）<input id="quote-tax" type="number" step="0.01" min="0" max="100" required></label>
<div class="line"><button id="price-reset" type="button" hidden>撤销未应用修改</button><button id="price-apply" class="primary">重新核算</button></div>
</form></details>
<details id="quote-audit" hidden><summary>核对外部报价</summary><p>粘贴报价 JSON 或下载当前报价后修改。</p><button id="quote-export" type="button">下载当前报价</button><textarea id="audit-input" aria-label="报价 JSON" placeholder="粘贴报价 JSON"></textarea><button id="audit-submit" class="primary">核对报价</button><ul id="audit-results"></ul></details>
</div>
<div id="inspection" hidden>
<div class="line"><h2 id="progress"></h2><button id="progress-export">下载进度表</button></div>
<p id="progress-meta"></p>
<form id="inspection-form">
<h2>现场打卡</h2>
<label>1. 选择点位<select id="inspect-point"></select></label>
<label>效果参考图（同一视角，可提前设置）<input id="inspect-reference" type="file" accept="image/png,image/jpeg,image/webp"></label>
<small id="reference-status"></small>
<label>2. 拍照或选图<input id="inspect-photo" type="file" accept="image/png,image/jpeg,image/webp" capture="environment" required></label>
<p id="comparison" role="status"></p>
<img id="inspect-preview" alt="现场照片" hidden>
<label>3. 核对结果<select id="inspect-review"><option value="pending">待复核</option><option value="complete">符合设计</option><option value="mismatch">明显不符</option><option value="missing">缺项</option></select></label>
<p class="notice">图片对比在本机完成。确认记录时将现场照片传给项目服务，需人工核对结果。</p>
<button id="record" type="submit" class="primary" disabled>确认记录</button>
</form>
<details open><summary>点位验收状态</summary><div id="checks"></div></details>
<small>修改布置后，需重新设置参考图和复核施工记录。</small>
</div>
<div id="file" hidden><p id="spec"></p><a id="download">下载印刷文件</a><div id="print-manifest"></div></div>
<p id="status" role="status">正在接收活动方案…</p>
<script>
const drawEventEffect=${drawEventEffect.toString()};
const compareHistograms=${compareHistograms.toString()};
const imageFeatures=${imageFeatures.toString()};
const compareImages=${compareImages.toString()};
const comparisonText=${comparisonText.toString()};
const pointReference=${pointReference.toString()};
const progress=${progress.toString()};
(${mount.toString()})({imageFeatures,compareImages,comparisonText,pointReference,drawEventEffect,progress})
</script></body></html>`
