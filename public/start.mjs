if (['localhost','127.0.0.1'].includes(location.hostname)) {
  document.querySelector('#endpoint').textContent = location.origin + '/mcp'
}
let timer
for (const block of document.querySelectorAll('.install,article')) {
  const button = block.querySelector('button') || document.createElement('button')
  const label = block.querySelector('h2,h3').textContent
  if (!button.parentElement) {
    button.innerHTML = '<svg><use href="#copy"/></svg>'
    button.title = '复制' + label + '示例'
    button.setAttribute('aria-label',button.title)
    block.append(button)
  }
  button.onclick = async () => {
    const status = document.querySelector('[role=status]')
    const paragraphs = [...block.querySelectorAll('p')]
    clearTimeout(timer)
    try {
      await navigator.clipboard.writeText(paragraphs.map(p=>p.textContent).join('\n\n'))
      status.textContent = '已复制「' + label + '」提示词'
    } catch {
      const range = document.createRange()
      range.setStartBefore(paragraphs[0])
      range.setEndAfter(paragraphs.at(-1))
      getSelection().removeAllRanges()
      getSelection().addRange(range)
      status.textContent = '已选中提示词，请手动复制'
    }
    timer = setTimeout(()=>status.textContent='',2400)
  }
}

// Isometric stage, screen and two seating blocks.
function box(x,y,w,d,h,top,side) {
  const a=158+x-y,b=22+(x+y)*.5
  return '<g transform="translate('+a+' '+b+')" stroke="#f6f8fc" stroke-width=".85" stroke-linejoin="round">'+
    `<path fill="${side}" d="M${w} ${w/2-h}v${h}l${-d} ${d/2}l${-w} ${-w/2}v${-h}z"/>
    <path fill="${top}" d="M0 ${-h}l${w} ${w/2}l${-d} ${d/2}l${-w} ${-w/2}z"/></g>`
}
let scene = box(0,0,152,136,5,'#e2eaff','#b9cdfb')
scene += box(21,10,110,4,34,'#8daaff','#315bec') + box(17,15,118,29,9,'#98b5ff','#557ff4')
for(let y=56;y<123;y+=17) for(let x of [16,30,44,58,85,99,113,127])
  scene += box(x,y,10,10,8,'#fff','#789af2')
document.querySelector('#stage').innerHTML=scene
