'use strict'
;(()=>{
  const big=(op)=>'<span class="limits"><sup>n</sup><span>'+op+'</span><sub>i=1</sub></span>'
  const equations=[
    ['Price ratio','Rᵢ(t) = <span class="frac"><span>Pᵢ(t)</span><span>Pᵢ(0)</span></span>','Divide the current price by its starting price.'],
    ['Log return','Lᵢ(t) = ln Rᵢ(t)','Take the natural logarithm of each positive ratio.'],
    ['Combined log return','S(t) = '+big('∑')+' Lᵢ(t)','Add the log returns across all selected tokens.'],
    ['Multiplier','M(t) = exp(S(t))','Exponentiate the sum to recover the product.'],
    ['Index value','G(t) = G₀ · '+big('∏')+' Rᵢ(t)','Multiply the starting index value by that product.']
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
  const scenarios={double:[2,2,2,2,2],half:[2,2,2,2,.5],loss:[.8,.8,.8,.8,.8]}
  const decimals=x=>String(+x.toFixed(3))
  const fields=tokens.map(({t},i)=>{
    const label=document.createElement('label')
    label.innerHTML='<span>'+esc(t)+'</span><input type="range" min="0" max="5" step="0.01" value="2"><output></output>'
    $('#factors').append(label)
    const el=label.querySelector('input')
    el.oninput=()=>update(i)
    return el
  })
  function update(index){
    const values=fields.map(f=>+f.value)
    if(values.some((v,i)=>tokens[i].m!==v)){
      tokens.forEach((t,i)=>t.m=values[i])
      draw()
    }
    const value=product(values)
    const factor=values[index]
    const sum=value?values.reduce((s,f)=>s+Math.log(f),0):null
    fields.forEach((f,i)=>{
      f.nextElementSibling.textContent=label(values[i])
      f.setAttribute('aria-valuetext',label(values[i]))
      f.style.setProperty('--filled',values[i]*20+'%')
      f.parentElement.classList.toggle('selected',i===index)
    })
    const preset=Object.keys(scenarios).find(key=>scenarios[key].every((v,i)=>v===values[i]))
    $$('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.preset===preset))
    $('#multiple').textContent=label(value)
    $('#expression').textContent=values.join(' × ')+(Math.abs(value-Number(decimals(value)))>1e-10?' ≈ ':' = ')+label(value)
    $('#reason').textContent=({
      double:'Five tokens double. Each contributes a factor of two.',
      half:'Four double and one halves. The last factor cuts 16× to 8×.',
      loss:'Five declines of 20% reduce the index by about 67.2%.'
    })[preset]||(!value?'One zero brings the entire index to zero.':'Adjust each token to see how its price ratio changes the product.')
    const live=[tokens[index].t+' · '+label(factor),factor?decimals(Math.log(factor)):'Undefined',value?decimals(sum):'Undefined',value?label(value):'Direct product: 0×',label(value)]
    $$('#engine .formula-line output').forEach((o,i)=>o.textContent=live[i])
    $('#log-note').textContent=value?'G₀ = 1 · Simulated ratios. Move a slider to follow that token through the calculation.':'A zero ratio has no real logarithm. The direct product still gives zero.'
  }
  $$('[data-preset]').forEach(btn=>btn.onclick=()=>{
    fields.forEach((f,i)=>f.value=scenarios[btn.dataset.preset][i])
    update(4)
    if(!reduced.matches)$('#multiple').animate([{transform:'translateY(12px)',opacity:.35},{transform:'none',opacity:1}],{duration:340})
  })
  window.addEventListener('ratios-edited',()=>{
    fields.forEach((f,i)=>f.value=tokens[i].m)
    update(0)
  })
  update(0)
})()
