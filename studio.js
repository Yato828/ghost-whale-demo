'use strict'
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const show=(q,value)=>$(q).hidden=!value
const out=(q,v)=>$(q).textContent=v
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const num=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:8})
const sol=n=>Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:8})+' SOL'
const prop=(s,v)=>'<div class="prop"><span>'+s+'</span><b>'+esc(v)+'</b></div>'
const safeLink=(url,name)=>/^https:\/\//i.test(url)?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+name+'</a>':''
const motion=matchMedia('(prefers-reduced-motion: reduce)')
let paused=motion.matches
let tick=0
function scrollEffect(){
  tick=0
  $('#top').classList.toggle('compact',scrollY>45)
  if(!paused&&scrollY<innerHeight*1.6) $('.stage').style.setProperty('--scroll',scrollY+'px')
}
addEventListener('scroll',()=>{if(!tick)tick=requestAnimationFrame(scrollEffect)},{passive:true})
$('#home').onpointermove=e=>{
  if(paused||e.pointerType!=='mouse')return
  const scene=$('.stage')
  scene.style.setProperty('--mx',((e.clientX/innerWidth)-.5)*22+'px')
  scene.style.setProperty('--my',((e.clientY/innerHeight)-.5)*18+'px')
}
function setMotionPaused(value){
  paused=value
  document.body.classList.toggle('still',paused);document.dispatchEvent(new Event('motionChange'))
  $('.motion img').src='assets/'+(paused?'play':'pause')+'.svg'
  out('.motion span',paused?'Play motion':'Pause motion')
}
$('.motion').onclick=()=>setMotionPaused(!paused)
motion.addEventListener('change',e=>setMotionPaused(e.matches))
function issue(el){
  el.dispatchEvent(new CustomEvent('feed'))
}
const inView=new IntersectionObserver(items=>items.forEach(item=>{
  if(!item.isIntersecting)return
  item.target.classList.remove('wait')
  if(item.target.id==='sample')issue(item.target)
  inView.unobserve(item.target)
}),{threshold:.12})
all('.reveal').forEach(el=>{el.classList.add('wait');inView.observe(el)})
inView.observe($('#sample'))
function menu(on){
  show('nav',on);$('.menu').setAttribute('aria-expanded',on)
  $('.menu img').src='assets/'+(on?'x':'list')+'.svg'
}
document.addEventListener('click',e=>{
  if(e.target.closest('.menu'))menu($('nav').hidden)
  else if(!$('nav').hidden)menu(false)
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)})
function cashback(amount,rate,pool){
  return Math.min(amount*rate/100,pool)
}
function calculate(){
  const fields=['#purchase','#percent','#pool'].map($)
  const [a,r,p]=fields.map(f=>Number(f.value))
  const valid=fields.every(f=>f.value!==''&&f.validity.valid)
  const v=valid?cashback(a,r,p):0
  out('#estimate',!valid?'Enter 0 to 1,000,000 SOL and a rate between 0 and 10%':a*r/100>p?'Estimate capped by the available pool · No payout is made':'Estimate only · No funds are locked or paid out')
  $('#print').disabled=!valid
  $('#sample').dispatchEvent(new CustomEvent('updateSlip',{detail:{symbol:$('#estimateCoin').value||'MOTH',amount:a,rate:r,total:v,valid}}))
}
all('.numbers input').forEach(el=>el.oninput=calculate)
$('#print').onclick=()=>issue($('#sample'))
const samples=[
 ['Moth','MOTH',60,2,1e9],['Woof','WOOF',75,5,1e9],['Cherry','CHRY',50,3,5e8],
 ['Frog','FROG',80,4,1e9],['Saturn','RING',40,1.5,1e8],['Puffer','PUFF',65,2.5,2e8]
].map(([name,symbol,share,rate,supply],i)=>({name,symbol,share,rate,supply,net:'Sample',art:'assets/token-'+i+'.webp'}))
const key='slip.studio.launches.v3'
let mine=[]
try{mine=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(mine))mine=[]}catch{}
const allCoins=()=>[...mine,...samples]
const artwork=c=>/^(assets\/token-[0-5]\.webp|data:image\/(jpeg|png|webp);base64,)/.test(c.art)?c.art:'assets/coins.svg'
let listing=[]
function render(){
  const query=$('#query').value.toLowerCase().trim().replace(/^\$/,'')
  const s=$('#sort').value
  listing=(s==='mine'?mine:allCoins()).filter(c=>(c.name+' '+c.symbol).toLowerCase().includes(query))
  if(['share','rate'].includes(s))listing.sort((a,b)=>b[s]-a[s])
  $('#rows').innerHTML=listing.map((c,i)=>{
    const image=artwork(c)
    return '<button class="columns" data-coin="'+i+'"><span class="token"><img alt="" class="'+(image.startsWith('data:')?'custom':'')+'" src="'+esc(image)+'">$'+esc(c.symbol)+'</span><span>'+num(c.supply)+'</span><span>'+num(c.share)+'%</span><span>'+num(c.rate)+'%</span><span>'+esc(c.net)+'</span><img src="assets/caret-right.svg" alt=""></button>'
  }).join('')||'<p>'+(s==='mine'&&!mine.length?'No launches yet · <a style="text-decoration:underline" href="#launch">Create a coin</a>':'No coins found · <button id="clear" style="text-decoration:underline">Reset search</button>')+'</p>'
}
$('#query').oninput=render;$('#sort').onchange=render
const detail=$('#detail')
const explorer=c=>c.mint?safeLink('https://explorer.solana.com/address/'+encodeURIComponent(c.mint)+'?cluster=devnet','View mint'):''
function openCoin(c){
  $('#inside').innerHTML='<div class="micro">'+esc(c.net)+'</div><h2 id="coinTitle">$'+esc(c.symbol)+'</h2><p>'+esc(c.name)+'</p>'+(c.desc?'<p>'+esc(c.desc)+'</p>':'')+prop('Fixed supply',num(c.supply))+prop('Proposed fee share',c.share+'%')+prop('Proposed cashback',c.rate+'%')+prop('Example on 1 SOL',sol(c.rate/100))+'<div class="links">'+explorer(c)+safeLink(c.website,'Website')+safeLink(c.twitter,'X profile')+'</div><small>Estimates only · No active reward pool</small><button class="cta" id="try">Calculate cashback</button>'
  $('#try').onclick=()=>{
    detail.close()
    $('#estimateCoin').value=c.symbol
    $('#percent').value=c.rate;$('#purchase').value=1;$('#pool').value=c.share/10
    calculate();location.hash='cashback';issue($('#sample'))
  }
  detail.showModal()
}
$('.hide').onclick=()=>detail.close()
detail.onclick=e=>{if(e.target===detail){const r=detail.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)detail.close()}}
$('#rows').onclick=e=>{
  const item=e.target.closest('[data-coin]')
  if(item)openCoin(listing[item.dataset.coin])
  if(e.target.id==='clear'){$('#query').value='';$('#sort').value='latest';render()}
}
render()
let stage=0,art='',uploading=false,pending=false,finished=false
const form=$('#create')
const val=q=>$('#'+q).value.trim()
function coin(){
  return {name:val('name'),symbol:val('symbol').toUpperCase(),supply:Number(val('supply')),rate:Number(val('reward')),share:Number(val('share')),net:val('net'),art,desc:val('desc'),website:val('website'),twitter:val('twitter')}
}
function refresh(){
  const c=coin()
  out('#shareText',c.share+'%')
  $('#preview').dispatchEvent(new CustomEvent('updateSlip',{detail:{...c,amount:1,total:c.rate/100,launch:true}}))
  show('#walletLabel',c.net==='Devnet')
  out('#netInfo',c.net==='Local'?'Save a listing in this browser without a wallet or an on-chain mint':'Connect a wallet in the next step to mint a Token-2022 test token using Devnet SOL')
}
form.oninput=()=>{out('#error','');refresh()}
$('#file').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  uploading=true;$('#next').disabled=true
  try{
    if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>3145728)throw Error()
    const image=await createImageBitmap(f),n=Math.min(image.width,image.height)
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256
    canvas.getContext('2d').drawImage(image,(image.width-n)/2,(image.height-n)/2,n,n,0,0,256,256);image.close()
    art=canvas.toDataURL('image/webp',.88)
    $('#avatar').src=art;$('#avatar').classList.add('has-art')
    out('.upload b','Change artwork')
  }catch{out('#error','Choose a PNG, JPG or WebP under 3 MB');e.target.value=''}
  finally{uploading=false;$('#next').disabled=false}
}
function step(n){
  stage=n;out('#error','')
  out('#step','0'+(n+1)+' / 03')
  out('#phase',['Coin details','Fee settings','Review'][n])
  all('fieldset').forEach((el,i)=>el.disabled=el.hidden=i!==n)
  show('#back',n>0)
  const c=coin()
  out('#next',n<2?'Continue':c.net==='Local'?'Launch locally':'Connect & mint on Devnet')
  if(n===2){
    $('#review').innerHTML=prop('Coin',c.name+' · $'+c.symbol)+prop('Supply',num(c.supply))+prop('Proposed fee share',c.share+'%')+prop('Proposed cashback',c.rate+'%')+prop('Network',c.net)+(c.net==='Devnet'?prop('Wallet',val('wallet')):'')
    out('#terms',c.net==='Devnet'?'Devnet mints the full supply to your wallet with 6 decimals, name and ticker, then revokes mint authority\n\nTest SOL covers fees and rent\n\nArtwork, links and fee settings stay in this browser · No liquidity or payouts':'Save this listing in your browser without a blockchain transaction, fee lock or payout')
  }
  refresh()
  if(n===2)issue($('#preview'))
  if(!$('#app').hidden)window.scrollTo({top:0,behavior:'instant'})
}
$('#back').onclick=()=>step(stage-1)
function resetForm(){
  finished=false;form.reset();art=''
  $('#avatar').src='assets/upload-simple.svg';$('#avatar').classList.remove('has-art')
  out('.upload b','Upload artwork');show('#success',false);show('#create',true);step(0)
}
function complete(c){
  mine.unshift(c);document.dispatchEvent(new CustomEvent('newCoin',{detail:c}))
  let saved=true
  try{localStorage.setItem(key,JSON.stringify(mine))}catch{saved=false}
  finished=true;$('#sort').value='latest';$('#query').value='';render()
  show('#create',false);show('#success',true);out('#step','03 / 03');out('#phase','Complete')
  $('#success').innerHTML='<h1>$'+esc(c.symbol)+(c.mint?' minted':' listed')+'</h1><p>'+(c.mint?'Solana Devnet · '+esc(c.mint)+'<br>'+explorer(c):'Local listing saved · No token minted')+'</p>'+(saved?'':'<p>Storage unavailable · This listing will disappear when you refresh</p>')+'<a class="cta" href="#terminal">View in terminal</a><button class="cta ghost" id="again">Create another</button>'
  $('#again').onclick=resetForm;issue($('#preview'))
}
form.onsubmit=async e=>{
  e.preventDefault()
  if(uploading||pending)return
  const c=coin()
  if(stage===0){
    if(!c.name||new TextEncoder().encode(c.name).length>32)return out('#error','Enter a name up to 32 bytes long')
    if(allCoins().some(x=>x.symbol===c.symbol))return out('#error','Choose a different ticker, this one is already listed')
    if([c.website,c.twitter].some(x=>x&&!/^https:\/\//i.test(x)))return out('#error','Use https:// for links')
  }
  if(stage<2)return step(stage+1)
  if(c.net==='Local')return complete(c)
  pending=true
  $('#back').disabled=$('#next').disabled=true
  try{
    const provider={Phantom:window.phantom?.solana,Solflare:window.solflare,Backpack:window.backpack?.solana||window.backpack}[val('wallet')]
    if(!provider?.signTransaction||!provider?.connect)throw Error('Open Slip in a browser with '+val('wallet')+' installed, or go back and choose Local')
    out('#next','Preparing mint')
    const {mint}=await import('./devnet.js')
    c.mint=await mint(provider,c,msg=>out('#next',msg))
    complete(c)
  }catch(err){
    out('#error',(err.message||'Mint cancelled').replace(/[.]+$/,'').replace(/[—–]/g,' '))
    if(err.mint)$('#error').innerHTML+=' '+explorer(err)
  }finally{pending=false;$('#back').disabled=$('#next').disabled=false;out('#next','Connect & mint on Devnet')}
}
$('#quickStart').onsubmit=e=>{
  e.preventDefault()
  const symbol=val('startTicker').toUpperCase()
  if(symbol&&!pending){
    if(finished)resetForm()
    $('#symbol').value=symbol
    step(0)
  }
  location.hash='launch'
}
function route(){
  const app=location.hash==='#launch'
  document.body.classList.toggle('working',app);show('#landing',!app);show('#app',app)
  $('#start').href=app?'#home':'#launch';out('#start',app?'Close app':'Launch app')
  menu(false)
  if(app){
    if(finished)resetForm()
    window.scrollTo({top:0,behavior:'instant'});issue($('#preview'))
  }else{
    const block=document.getElementById(location.hash.slice(1)||'home')
    if(block&&$('#landing').contains(block))block.scrollIntoView()
  }
  scrollEffect()
}
addEventListener('hashchange',route)
step(0);route()
