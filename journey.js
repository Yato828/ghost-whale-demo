'use strict'
;(()=>{
  const {find,request}=window.Market
  const target=id=>{
    if(id==='top')window.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
    else document.getElementById(id).scrollIntoView({behavior:reduced.matches?'instant':'smooth'})
  }
  $$('[data-scroll]').forEach(b=>b.onclick=()=>{
    if($('#home').hidden){
      window.addEventListener('hashchange',()=>requestAnimationFrame(()=>target(b.dataset.scroll)),{once:true})
      location.hash='#/'
    }else target(b.dataset.scroll)
  })
  const observer=new IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){e.target.classList.add('seen');observer.unobserve(e.target)}
  }),{threshold:.08})
  $$('.reveal').forEach(el=>observer.observe(el))
  const picked=new Map(),query=$('#lookup'),coins=$('#coins')
  let page=0,revision=0,timer,current=[],sky='',lastCount=0
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:2})
  const price=v=>Number.isFinite(v)?'$'+v.toLocaleString('en-US',{maximumSignificantDigits:4}):'—'
  const delta=v=>Number.isFinite(v)?(v>0?'+':'')+v.toFixed(1)+'%':'—'
  const short=m=>m.slice(0,5)+'…'+m.slice(-5)
  function avatar(v){
    const el=document.createElement('span')
    el.className='avatar'
    el.textContent=v.symbol.slice(0,2)
    if(v.icon){
      const img=new Image()
      img.alt='';img.referrerPolicy='no-referrer';img.onerror=()=>img.remove()
      img.src=v.icon;el.append(img)
    }
    return el
  }
  function constellation(items,count){
    if(!items.length)return
    if(count!==lastCount){
      const from=lastCount;lastCount=count
      const start=performance.now()
      function tick(now){
        const t=reduced.matches?1:Math.min(1,(now-start)/900)
        $('#size').textContent=Math.round(from+(count-from)*(1-(1-t)**3)).toLocaleString()
        if(t<1)requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    }
    const key=items.map(v=>v.mint).join()
    if(key===sky)return
    sky=key
    $('#satellites').replaceChildren()
    const strip=document.createElement('div')
    items.forEach((v,i)=>{
      const b=document.createElement('button')
      b.title=v.name;b.setAttribute('aria-label','Find '+v.symbol)
      const angle=(i<4?i/4:(i-4)/8)*Math.PI*2+.32
      const r=i<4?28:46
      b.style.left=50+Math.cos(angle)*r+'%'
      b.style.top=50+Math.sin(angle)*r+'%'
      b.append(avatar(v))
      b.onclick=()=>{query.value=v.mint;query.oninput();target('market')}
      $('#satellites').append(b)
      const text=document.createElement('span')
      text.textContent='$'+v.symbol+'   '+delta(v.change)
      strip.append(text)
    })
    $('#tape').replaceChildren(strip,strip.cloneNode(true))
  }
  function selection(){
    $('#picked').replaceChildren()
    for(const v of picked.values()){
      const b=document.createElement('button')
      b.textContent=v.symbol+' ×';b.title='Remove '+v.mint
      b.onclick=()=>{picked.delete(v.mint);selection()}
      $('#picked').append(b)
    }
    $('#basket').hidden=!picked.size
    $$('#coins .add').forEach((el,i)=>{
      const on=picked.has(current[i].mint)
      el.innerHTML=symbol(on?'check':'plus')
      el.setAttribute('aria-pressed',on)
      el.disabled=!on&&picked.size===5
    })
  }
  $('#compose').onclick=()=>window.LaunchProject.open([...picked.values()])
  function render(items,animate){
    current=items;coins.replaceChildren()
    items.forEach((v,i)=>{
      const row=document.createElement('div')
      row.className='marketrow asset'
      const date=new Date(v.date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
      row.innerHTML=`<div class="identity"><div><b>${esc(v.symbol)}</b> <span>${esc(v.name)}</span>
        <button class="copy-mint">${short(v.mint)} ⧉</button></div></div>
        <span class="when">${date}</span><span class="price">${price(v.price)}</span>
        <span class="change">${delta(v.change)}</span><span class="cap">${Number.isFinite(v.cap)?money.format(v.cap):'—'}</span>
        <button class="add" aria-label="Toggle token in index"></button>`
      row.querySelector('.price').title=v.updated?'Quote as of '+new Date(v.updated).toLocaleString():'No price available'
      const id=row.querySelector('.identity')
      id.prepend(avatar(v))
      const link=document.createElement('a')
      link.href='https://pump.fun/coin/'+v.mint;link.target='_blank';link.rel='noopener noreferrer'
      link.textContent='↗';link.title='View '+v.symbol+' on pump.fun';id.append(link)
      const copy=row.querySelector('.copy-mint')
      copy.title=v.mint
      copy.onclick=async()=>{
        try{await navigator.clipboard.writeText(v.mint);copy.textContent='Copied ✓';setTimeout(()=>copy.textContent=short(v.mint)+' ⧉',1600)}
        catch{copy.textContent=v.mint}
      }
      row.querySelector('.add').onclick=()=>{
        if(picked.has(v.mint))picked.delete(v.mint)
        else if(picked.size<5)picked.set(v.mint,v)
        selection()
      }
      coins.append(row)
      if(animate&&!reduced.matches)row.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'none'}],{duration:370,delay:i*34,fill:'backwards'})
    })
    selection()
  }
  async function load(animate=true){
    const rev=++revision
    if(animate)$('#feed').textContent='Looking up graduated tokens…'
    $('#refresh').disabled=true
    try{
      const result=await find(query.value,page*12,$('#ranking').value)
      if(rev!==revision)return
      if(!query.value&&!page)constellation(result.items,result.count)


      const time=result.updated?new Date(result.updated).toLocaleTimeString('en-GB'):'—'
      $('#feed').textContent=result.offline?'Search offline · Showing cached matches':
        [result.count+' indexed',result.live?'Migration stream connected':'Jupiter snapshots','Feed updated '+time].join('  /  ')
      if(animate||!coins.contains(document.activeElement))render(result.items,animate)
      if(!result.items.length)coins.textContent=query.value?'No indexed migration found. Try the full mint address.':'Waiting for migration data…'
      $('#next').disabled=!result.more
      $('#prev').disabled=!page
      $('#where').textContent='Page '+(page+1)
      $('#history').hidden=!result.archive
    }catch{
      if(rev===revision)$('#feed').textContent='Catalog unavailable. Please retry.'
    }finally{if(rev===revision)$('#refresh').disabled=false}
  }
  let searching=false
  query.oninput=()=>{
    if(!!query.value.trim()!==searching){
      searching=!searching
      $('#ranking').value=searching?'cap':'date'
    }
    page=0;revision++;clearTimeout(timer);timer=setTimeout(load,380)
  }
  $('#ranking').onchange=()=>{page=0;load()}
  $('#refresh').onclick=()=>load()
  $('#history').onclick=async e=>{
    const b=e.currentTarget;b.disabled=true
    try{await request('archive',{method:'POST'});load()}
    catch{$('#feed').textContent='Could not import this archive page.'}
    finally{b.disabled=false}
  }
  for(const [id,n] of [['prev',-1],['next',1]])$('#'+id).onclick=()=>{page+=n;load();target('market')}
  load()
  window.addEventListener("market-update",()=>{if(!query.value&&!page&&!$("#home").hidden)load(false)})
  setInterval(()=>{if(!document.hidden&&!$('#home').hidden&&!query.value&&!page)load(false)},35000)
  document.addEventListener('keydown',e=>{
    if(e.key==='/'&&!sheet.open&&!document.querySelector('dialog[open]')&&!e.target.matches('input,textarea,select')&&!$('#home').hidden){
      e.preventDefault();target('market');query.focus({preventScroll:true})
    }
  })
  const gap=$('#merge-gap'), merge=gap.querySelector('svg')
  const dots=[...merge.querySelectorAll('circle')],cross=merge.querySelector('path')
  const formulaRows=$('#engine .math-list').children
  const ease=p=>{const u=Math.max(0,Math.min(1,p));return u*u*(3-2*u)}
  function revealFormula(){
    const box=gap.getBoundingClientRect()
    const p=(innerHeight-box.top)/(innerHeight*.76)
    if(p<=0||p>=1)merge.style.opacity=0
    else{
      const joined=ease((p-.14)/.5)
      merge.style.opacity=ease(p/.19)*(1-ease((p-.8)/.2))
      dots.forEach((dot,i)=>{
        const j=i-2
        dot.setAttribute('cx',j*123*(1-joined))
        dot.setAttribute('cy',Math.sin(joined*Math.PI)*j*14)
        dot.setAttribute('r',7+17*ease((p-.5)/.17))
      })
      cross.style.opacity=ease((p-.61)/.08)
      cross.style.transform='rotate('+((1-ease((p-.6)/.22))*90)+'deg)'
    }
    const tops=Array.from(formulaRows,line=>line.getBoundingClientRect().top)
    for(const [i,top] of tops.entries()){
      const line=formulaRows[i]
      const t=ease((innerHeight-top)/Math.min(180,innerHeight*.24))
      line.style.opacity=t
      line.style.translate=(1-t)*26+'px 0'
    }
  }
  let busy=false
  function scroll(){
    busy=false
    $('.track').style.transform='scaleX('+(scrollY/Math.max(1,document.documentElement.scrollHeight-innerHeight))+')'
    if(reduced.matches||$('#home').hidden)return
    revealFormula()
    const depth=Math.min(1,scrollY/innerHeight)
    diagram.style.rotate=depth*18+'deg'
    diagram.style.scale=1-depth*.18
    const pos=$('#system').getBoundingClientRect()
    const progress=(innerHeight-pos.top)/(innerHeight+pos.height)
    $('#system').style.setProperty('--turn',((progress-.5)*105)+'deg')
  }
  function schedule(){if(!busy){requestAnimationFrame(scroll);busy=true}}
  for(const event of ['scroll','resize','hashchange','pageshow'])addEventListener(event,schedule,{passive:true})
  reduced.addEventListener('change',()=>{
    for(const line of formulaRows){line.style.opacity='';line.style.translate=''}
    schedule()
  })
  schedule()
})()
