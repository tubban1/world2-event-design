import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const {chromium}=await import('playwright-core').catch(()=>import('../../world2-visual/node_modules/playwright-core/index.mjs'))
const url=process.env.EVENT_TEST_URL
const directory=(process.env.EVENT_TEST_ARTIFACTS||'acceptance')+'/28'
assert(url)
await fs.mkdir(directory+'/screenshots',{recursive:true})
const browser=await chromium.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}})
  const ready=()=>page.waitForFunction(()=>{
    const e=document.querySelector('#scene3d')
    return e && +e.dataset.gltfLoaded>0 && e.dataset.gltfLoaded===e.dataset.gltfTotal && e.dataset.gltfFailed==='0'
  },{},{timeout:40000})
  await page.goto(url+'/?view=layout')
  await ready()
  await page.locator('#venueA').click()
  await ready()
  const reference=await page.locator('#scene3d canvas').screenshot({path:directory+'/scene-reference.png'})
  // Remove the LED backdrop, leaving the venue and camera framing unchanged.
  await page.locator('[data-remove="1"]').click()
  await ready()
  const missing=await page.locator('#scene3d canvas').screenshot({path:directory+'/scene-missing-screen.png'})
  await page.locator('#venueA').click()
  await ready()
  await page.setViewportSize({width:390,height:844})
  await page.locator('[data-view=inspection]').click()
  await page.locator('#point').selectOption('P02')
  await page.locator('#referencePhoto').setInputFiles({name:'rendered-reference.png',mimeType:'image/png',buffer:reference})
  await page.waitForFunction(()=>document.querySelector('#notice').textContent.includes('参考特征已保存'))
  await page.locator('#photo').setInputFiles({name:'rendered-missing-screen.png',mimeType:'image/png',buffer:missing})
  await page.waitForFunction(()=>document.querySelector('#comparison').textContent.startsWith('色彩差异'))
  const suggestion=await page.locator('#review').inputValue()
  const displayed=await page.locator('#comparison').innerText()
  const result={case:'同一虚构会场的三维示意图，缺失整面主背景屏',expected:'mismatch',suggestion,displayed,result:suggestion==='mismatch'?'PASS':'FAIL'}
  await fs.writeFile(directory+'/large-object-difference.json',JSON.stringify(result,null,2))
  await page.screenshot({path:directory+'/screenshots/08-missing-screen.png',fullPage:true})
  console.log(JSON.stringify(result))
  if(result.result==='FAIL') process.exitCode=1
}finally{await browser.close()}
