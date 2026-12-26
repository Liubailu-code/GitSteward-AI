// Progressive enhancements for the offline sample. No API calls or stored settings.
(() => {
  const all = selector => [...document.querySelectorAll(selector)]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const opaque = matchMedia('(prefers-reduced-transparency: reduce)')
  const forced = matchMedia('(forced-colors: active)')
  const notes = {
    plain: '素面 · 直角分区、纯色表面，沿用第一版的排版和间距。',
    mist: '柔雾 · 常驻导航采用不透明浅染色，临时抽屉与搜索浮层带少量磨砂。',
    glass: '玻璃 · 浮动导航和工具条透出环境色，代码、证据与审批正文保持实底。'
  }
  const motion = () => root.dataset.motion === 'on'
  const transition = (el, frames, duration = 150, delay = 0) => {
    if (!motion() || !el?.animate) return
    const anim = el.animate(frames, { duration, delay, easing: 'cubic-bezier(.2,0,.38,.9)', fill: 'backwards' })
    if (demo) demo.effects.add(anim)
    return anim
  }
  const appear = (el, x = 0, y = 4, duration = 150, delay = 0) =>
    transition(el, [{opacity:0, transform:'translate('+x+'px,'+y+'px)'},{opacity:1,transform:'none'}], duration, delay)
  let demo = null
  let quiet = false, solid = false
  function preferences() {
    stopDemo()
    const noMotion = reduced.matches || forced.matches
    const noGlass = opaque.matches || forced.matches
    $('quiet').disabled = noMotion
    $('solid').disabled = noGlass
    $('quiet').checked = quiet || noMotion
    $('solid').checked = solid || noGlass
    $('motionNote').textContent = noMotion ? '已遵循系统偏好，动画已关闭。' : '直接更新内容，保留焦点与来源标识。'
    $('opacityNote').textContent = noGlass ? '已遵循系统偏好，使用不透明背景。' : '保留材质配色，导航与弹层改用实色。'
    root.dataset.motion = $('quiet').checked ? 'off' : 'on'
    root.toggleAttribute('data-solid', $('solid').checked)
    $('play').disabled = !motion()
    if (!motion()) document.getAnimations?.().forEach(a=>a.cancel())
  }
  for (const pref of [reduced,opaque,forced]) pref.addEventListener('change',preferences)
  $('quiet').onchange = () => {quiet = $('quiet').checked; preferences()}
  $('solid').onchange = () => {solid = $('solid').checked; preferences()}
  $('settings').onclick = () => $('finishes').showModal()
  // Static fine lines give a ribbon the appearance of translucent strands.
  const ns = 'http://www.w3.org/2000/svg'
  for (const name of ['strand','flare']) for (let i = 1; i <= 11; i++) {
    const line = document.createElementNS(ns,'use')
    line.setAttribute('href','#'+name)
    line.setAttribute('transform','translate(0,'+(i*2.9+i*i*.15)+')')
    line.setAttribute('stroke','url(#rim)')
    line.setAttribute('stroke-width','.7')
    line.setAttribute('opacity',String(.71-i*.047))
    $('filaments').append(line)
  }
  function finish(name, animate = true){
    root.dataset.finish = name
    for(const button of all('button[data-finish]')) button.setAttribute('aria-pressed',String(button.dataset.finish===name))
    $('finishHint').textContent = notes[name]
    if (animate) {
      transition($('ambient'),[{opacity:.35},{opacity:1}],240)
      appear(document.querySelector('.art svg'),-8,3,240)
    }
  }
  all('button[data-finish]').forEach(button=>button.onclick=()=>finish(button.dataset.finish))
  preferences()
  finish(root.dataset.finish,false)
  const previousTheme = $('theme').onclick
  $('theme').onclick = () => {
    // Swap foreground and background together to avoid illegible intermediate frames.
    root.setAttribute('data-theme-switch','')
    previousTheme()
    void root.offsetWidth
    root.removeAttribute('data-theme-switch')
    transition($('theme').firstElementChild,[{opacity:0,transform:'rotate(-30deg) scale(.85)'},{opacity:1,transform:'none'}],190)
  }
  for(const [id, panel] of [['left','rail'],['right','proof']]){
    const toggle = $(id).onclick
    $(id).onclick = () => {
      const title = document.querySelector('#'+active+' h1')
      const before = title.getBoundingClientRect().left
      toggle()
      if (drawer.open) return
      const delta = before - title.getBoundingClientRect().left
      if (delta) appear(title.parentElement, Math.sign(delta)*8,0,150)
      if ($(panel).getBoundingClientRect().width) appear($(panel),id==='left'?-14:14,0,240)
    }
  }
  const highlight = n => {
    for (const d of all('.sources details')) d.toggleAttribute('data-selected',d.id==='src'+n)
    for (const ref of all('[data-src]')) ref.setAttribute('aria-pressed',String(ref.dataset.src===n))
    const line = $('src'+n)?.querySelector('.snippet')
    if (line) transition(line,[{backgroundColor:'var(--soft)'},{backgroundColor:'var(--bg)'}],520)
  }
  all('[data-src]').forEach(b=>b.addEventListener('click',()=>highlight(b.dataset.src)))
  for(const d of all('.sources details')) d.addEventListener('toggle',()=>{
    if(!d.open && d.hasAttribute('data-selected')) highlight('')
  })
  // This short, interruptible replay only touches the presentation of the current page.
  function stopDemo(){
    if (!demo) return
    const saved = demo
    demo = null
    saved.timers.forEach(clearTimeout)
    saved.effects.forEach(a=>a.cancel())
    root.removeAttribute('data-demo')
    $('play').setAttribute('aria-pressed','false')
    $('play').setAttribute('aria-label','演示动效')
    $('play').title='演示动效'
    $('play').innerHTML=icon('play')+'<span>演示动效</span>'
    if (saved.work) {
      if (saved.desktop) {
        for (const id of ['evidence','steps']) {
          $(id).hidden = id!==saved.tab
          $(id+'Btn').setAttribute('aria-pressed',String(id===saved.tab))
        }
        $('work').classList.toggle('closed',saved.closed)
        $('src1').open=saved.first
        $('src2').open=saved.second
        $('proof').scrollTop=saved.scroll
      }
      highlight(saved.source)
    }
  }
  function replay() {
    if(demo){stopDemo();return}
    if(!motion())return
    const desktop = innerWidth>=1200, work = active==='work'
    const total = work && desktop ? 4600 : 2400
    demo = {desktop,work,effects:new Set(),timers:[],closed:$('work').classList.contains('closed'),
      tab:$('steps').hidden?'evidence':'steps',source:document.querySelector('[data-src][aria-pressed="true"]')?.dataset.src||'',
      first:$('src1').open,second:$('src2').open,scroll:$('proof').scrollTop}
    const later = (ms,action)=>demo.timers.push(setTimeout(action,ms))
    root.style.setProperty('--play-time',total+'ms')
    root.setAttribute('data-demo','')
    $('play').setAttribute('aria-pressed','true')
    $('play').setAttribute('aria-label','停止演示')
    $('play').title='停止演示'
    $('play').innerHTML=icon('stop')+'<span>停止演示</span>'
    const pulse = el=>transition(el,[{boxShadow:'0 0 0 0 transparent'},{boxShadow:'0 0 0 5px var(--soft)',offset:.35},{boxShadow:'0 0 0 0 transparent'}],580)
    if (work) {
      const sections=all('.agent,.answer>.meta,.answer>p,.answer>.diff,.answer>.footact')
      sections.forEach((el,i)=>appear(el,0,6,220,i*42))
      if (desktop) {
        pane('steps')
        appear($('proof'),12,0,240)
        all('.timeline li').forEach((el,i)=>appear(el,0,4,190,180+80*i))
        later(1350,()=>{
          pane('evidence')
          $('src1').open=true
          $('src2').open=false
          all('.meter i').forEach((el,i)=>{
            el.style.transformOrigin='left center'
            transition(el,[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],210,i*45)
          })
          all('.check').forEach((el,i)=>appear(el,0,4,150,90+i*32))
        })
      }
      function point(n){
        highlight(n)
        pulse(document.querySelector('[data-src="'+n+'"]'))
        if (desktop) {
          $('src1').open=n==='1'
          $('src2').open=n==='2'
          const proof=$('proof'),target=$('src'+n)
          if (target.offsetHeight+target.getBoundingClientRect().top > proof.getBoundingClientRect().bottom) proof.scrollTop=proof.scrollHeight
        } else pulse(n==='1'?$('right'):document.querySelector('.diff'))
      }
      later(desktop?1970:570,()=>point('1'))
      later(desktop?3060:1300,()=>point('2'))
      later(desktop?3990:1740,()=>pulse($('toDraft')))
    } else {
      all('.queueitem').forEach((el,i)=>appear(el,-6,0,170,50*i))
      appear($('detail'),10,0,240,130)
      later(690,()=>pulse($('detail').querySelector('.quote')))
      later(1510,()=>pulse($('checkDraft')||$('backWork')))
    }
    later(total,stopDemo)
  }
  $('play').onclick=replay
  document.addEventListener('pointerdown',e=>{if (!e.target.closest('#play')) stopDemo()},true)
  document.addEventListener('keydown',e=>{if(e.key==='Escape'||e.target!==$('play')||!['Enter',' '].includes(e.key)) stopDemo()},true)
  window.addEventListener('resize',stopDemo)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stopDemo()})
})()
