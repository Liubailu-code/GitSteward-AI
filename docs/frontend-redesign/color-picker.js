// The original finishes stay available for side-by-side review.
(() => {
  const {paint,sets,css}=colorSets
  const params=new URLSearchParams(location.search)
  const previous=[{id:'iris',name:'原版鸢尾紫',label:'旧'},{id:'teal',name:'原版松石青',label:'旧'}]
  const options=sets.concat(previous)
  const roles=Object.keys(paint(sets[0],'light'))
  let current = options.find(s=>s.id===params.get('palette'))||sets[0]
  function readMode(){return root.dataset.theme}
  function syncTheme(){
    root.setAttribute('data-theme-switch','')
    const mode=readMode()
    if (current.light) {
      root.dataset.palette=current.id
      root.dataset.hue='iris'
      css(root,paint(current,mode))
    } else {
      delete root.dataset.palette
      roles.forEach(k=>root.style.removeProperty('--'+k))
      root.dataset.hue=current.id
    }
    $('hueName').textContent=current.name
    $('palette').title='切换工作台配色 · '+current.name
    $('palette').setAttribute('aria-label',$('palette').title)
    $('flipMode').textContent=mode==='dark'?'切换浅色':'切换深色'
    document.querySelectorAll('#colorOptions button').forEach((b,i)=>{
      const s=options[i]
      b.setAttribute('aria-pressed',String(current.id===s.id))
      const p=s.light?paint(s,mode):mode==='dark'
        ? {nav:'#12141A',bg:'#181A21',ink:'#EDF0F6',action:s.id==='iris'?'#B9B2FF':'#71D8CF'}
        : {nav:'#F5F6F9',bg:'#FFFFFF',ink:'#1B2030',action:s.id==='iris'?'#5145B8':'#086762'}
      b.querySelectorAll('i').forEach((sw,j)=>sw.style.backgroundColor=[p.nav,p.bg,p.ink,p.action][j])
    })
    void root.offsetHeight
    root.removeAttribute('data-theme-switch')
  }
  for (const item of options){
    const button=document.createElement('button')
    button.innerHTML='<span>'+item.label+' · '+item.name+'</span><span class="chipline" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'
    button.onclick=()=>{current=item;syncTheme();$('choices').close()}
    $('colorOptions').append(button)
  }
  const toggle=$('theme').onclick
  $('theme').onclick=()=>{toggle();syncTheme()}
  $('flipMode').onclick=$('theme').onclick
  $('palette').onclick=()=>{
    $('choices').showModal()
    $('colorOptions').querySelector('[aria-pressed="true"]').focus()
  }
  root.dataset.theme=['light','dark'].includes(params.get('mode'))?params.get('mode'):current.start||'light'
  $('theme').innerHTML=icon(readMode()==='dark'?'sun':'moon')
  const selected=['plain','mist','glass'].includes(params.get('finish'))?params.get('finish'):current.light?'mist':'glass'
  document.querySelector('#styles button[data-finish="'+selected+'"]').click()
  syncTheme()
})()
