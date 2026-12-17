'use strict'
;(()=>{
  const big=(op)=>'<span class="limits"><sup>n</sup><span>'+op+'</span><sub>i=1</sub></span>'
  const equations=[
    ['Market cap multiplier','Rᵢ(t) = <span class="frac"><span>MCᵢ(t)</span><span>MCᵢ(0)</span></span>','Divide the current market cap by the market cap at index launch.'],
    ['Log multiplier','Lᵢ(t) = ln Rᵢ(t)','Take the natural logarithm of each positive ratio.'],
    ['Sum of logs','S(t) = '+big('∑')+' Lᵢ(t)','Add the log multipliers across all selected tokens.'],
    ['Multiplier','M(t) = exp(S(t))','Exponentiate the sum to recover the product.'],
    ['Index value','G(t) = G₀ × '+big('∏')+' Rᵢ(t)','Multiply the starting index value by that product.']
  ]
  for(const list of $$('.math-list')){
    const home=list.closest('#engine')
    list.innerHTML=equations.map(([name,formula,description])=>`<div class="formula-line"><div class="math-expression">${formula}</div><div><b>${name}</b>${home?'<output></output>':'<p>'+description+'</p>'}</div></div>`).join('')
  }
  $$('.doc-links button').forEach(b=>b.onclick=()=>{
    document.getElementById(b.dataset.topic).scrollIntoView({behavior:reduced.matches?'instant':'smooth'})
  })
  const chapters=$$('#docs article section')
  function activeChapter(){
    if($('#docs').hidden)return
    const current=chapters.filter(s=>s.getBoundingClientRect().top<innerHeight*.32).at(-1)||chapters[0]
    $$('.doc-links button').forEach(b=>b.setAttribute('aria-current',b.dataset.topic===current.id?'true':'false'))
  }
  addEventListener('hashchange',activeChapter)
  addEventListener('scroll',activeChapter,{passive:true})
  activeChapter()
  const launchCaps=[100e6,50e6,20e6,80e6,10e6]
  const usd=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',notation:'compact',maximumFractionDigits:4})
  const scenarios={growth:[2,3,4,2,5],surge:[2,5,5,4,5],double:[2,2,2,2,2],half:[2,2,2,2,.5],loss:[.8,.8,.8,.8,.8]}
  const decimals=x=>String(+x.toFixed(3))
  const fields=tokens.map(({t},i)=>{
    const label=document.createElement('label')
    label.innerHTML='<span>'+esc(t)+'</span><small></small><input aria-label="'+esc(t)+' market cap multiplier" type="range" min="0" max="10" step="0.01"><output></output>'
    $('#factors').append(label)
    const el=label.querySelector('input')
    el.oninput=()=>{
      const values=defaults()
      values[i]=Number(el.value)
      setMultipliers(values,i)
    }
    return el
  })
  function update(index){
    const currentCaps=tokens.map(({m},i)=>Math.round(launchCaps[i]*m))
    const values=currentCaps.map((cap,i)=>cap/launchCaps[i])
    const value=product(values)
    const factor=values[index]
    const sum=value?values.reduce((s,f)=>s+Math.log(f),0):null
    fields.forEach((f,i)=>{
      if(+f.value!==values[i]) f.max=Math.max(10,Math.ceil(values[i]))
      f.value=values[i]
      f.previousElementSibling.textContent=usd.format(launchCaps[i])+' → '+usd.format(currentCaps[i])
      f.nextElementSibling.textContent=label(values[i])
      f.setAttribute('aria-valuetext',label(values[i])+', '+f.previousElementSibling.textContent)
      f.style.setProperty('--filled',values[i]/f.max*100+'%')
      f.parentElement.classList.toggle('selected',i===index)
    })
    const preset=Object.keys(scenarios).find(key=>scenarios[key].every((v,i)=>v===values[i]))
    $$('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.preset===preset))
    $('#expression').textContent=values.join(' × ')+(Math.abs(value-Number(decimals(value)))>1e-10?' ≈ ':' = ')+label(value)
    const live=[tokens[index].t+' · '+usd.format(currentCaps[index])+' / '+usd.format(launchCaps[index])+' = '+label(factor),factor?decimals(Math.log(factor)):'Undefined',value?decimals(sum):'Undefined',value?label(value):'Direct product: 0×',label(value)]
    $$('#engine .formula-line output').forEach((o,i)=>o.textContent=live[i])
    $('#log-note').textContent='MCᵢ(0) is the market cap at index launch. MCᵢ(t) is the current market cap. G₀ = 1. '+(value?'All figures are simulated.':'A zero multiplier has no real logarithm. The direct product is zero.')
  }
  $$('[data-preset]').forEach(btn=>btn.onclick=()=>{
    setMultipliers(scenarios[btn.dataset.preset],4)
    if(!reduced.matches)$('#expression').animate([{transform:'translateY(12px)',opacity:.35},{transform:'none',opacity:1}],{duration:340})
  })
  addEventListener('multipliers-changed',e=>update(e.detail))
  update(0)
})()
