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
let tick=0
function scrollEffect(){
  tick=0
  $('#top').classList.toggle('compact',scrollY>45)
  if(!motion.matches&&scrollY<innerHeight*1.6) $('.stage').style.setProperty('--scroll',scrollY+'px')
}
addEventListener('scroll',()=>{if(!tick)tick=requestAnimationFrame(scrollEffect)},{passive:true})
$('.hero-intro').onpointermove=e=>{
  if(motion.matches||e.pointerType!=='mouse')return
  const scene=$('.stage')
  const box=scene.getBoundingClientRect()
  scene.style.setProperty('--mx',((e.clientX/innerWidth)-.5)*22+'px')
  scene.style.setProperty('--my',(((e.clientY-box.top)/box.height)-.5)*12+'px')
}
motion.addEventListener('change',()=>{
  const scene=$('.stage')
  for(const key of ['--mx','--my','--scroll'])scene.style.removeProperty(key)
  scrollEffect()
})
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
  out('#estimate',valid ? 'Estimated reward · '+sol(v)+(a*r/100>p?' · Capped at the available pool':'')
    : 'Enter 0 to 1,000,000 SOL and a rate between 0 and 10%')
  $('#sample').dispatchEvent(new CustomEvent('updateReceipt',{detail:{symbol:$('#estimateCoin').value||rewardPresets[0].symbol,amount:a,rate:r,total:v,valid}}))
}
all('.numbers input').forEach(el=>el.oninput=calculate)
// Calculator settings are independent of the token markets and wallet balances.
const rewardPresets=[
  ['Bitcoin','BTC','btc.png',60,2,20.12e6],
  ['Ethereum','ETH','eth.png',45,1.5,122.31e6],
  ['Solana','SOL','sol.png',75,3,639.38e6],
  ['Dogecoin','DOGE','doge.png',50,1,157.19e9],
  ['BNB','BNB','bnb.png',55,2.5,131.51e6],
  ['XRP','XRP','xrp.png',70,1.8,99.99e9],
  ['Pepe','PEPE','pepe.jpg',60,2,420690e9],
  ['The Black Bull','ANSEM','ansem.png',75,5,997.35e6],
  ['dogwifhat','WIF','wif.jpg',50,3,998.93e6],
  ['Bonk','BONK','bonk.jpg',80,4,87994e9],
  ['Pudgy Penguins','PENGU','pengu.png',40,1.5,76.72e9],
  ['Popcat','POPCAT','popcat.jpg',65,2.5,979.98e6]
].map(([name,symbol,file,share,rate,supply])=>({name,symbol,share,rate,supply,net:'Calculator',art:'assets/projects/'+file}))
const compactSupply=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})
const key='slip.studio.launches.v3'
let mine=[]
try{mine=JSON.parse(localStorage.getItem(key)||'[]');if(!Array.isArray(mine))mine=[]}catch{}
const allCoins=()=>[...mine,...rewardPresets]
const isPump=c=>c.net==='Pump.fun'
const calculatorCoins=()=>[...rewardPresets,...mine.filter(c=>!isPump(c))]
const artwork=c=>rewardPresets.includes(c)||/^data:image\/(jpeg|png|webp);base64,/.test(c.art)?c.art:'assets/coins.svg'
let listing=[]
function render(){
  const query=$('#query').value.toLowerCase().trim().replace(/^\$/,'')
  const s=$('#sort').value
  listing=(s==='mine'?mine:allCoins()).filter(c=>(c.name+' '+c.symbol).toLowerCase().includes(query))
  if(['share','rate'].includes(s))listing.sort((a,b)=>b[s]-a[s])
  $('#rows').innerHTML=listing.map((c,i)=>{
    const image=artwork(c)
    return '<button class="columns" data-coin="'+i+'"><span class="token"><img alt="" class="'+(image.startsWith('data:')?'custom':'')+'" src="'+esc(image)+'">$'+esc(c.symbol)+'</span><span>'+(rewardPresets.includes(c)?compactSupply.format(c.supply):num(c.supply))+'</span><span>'+(isPump(c)?'—':num(c.share)+'%')+'</span><span>'+(isPump(c)?'—':num(c.rate)+'%')+'</span><span>'+esc(c.net)+'</span><img src="assets/caret-right.svg" alt=""></button>'
  }).join('')||'<p>'+(s==='mine'&&!mine.length?'No launches yet · <a style="text-decoration:underline" href="#launch">Create a coin</a>':'No coins found · <button id="searchNetwork" style="text-decoration:underline">Search Solana</button>')+'</p>'
}
$('#query').oninput=render;$('#sort').onchange=render
const detail=$('#detail')
const pumpLink=c=>'https://pump.fun/coin/'+encodeURIComponent(c.mint)
const txLink=c=>safeLink('https://explorer.solana.com/tx/'+encodeURIComponent(c.signature),'View transaction')
const explorer=c=>isPump(c)?safeLink(pumpLink(c),'View on Pump.fun')+txLink(c):c.mint?safeLink('https://explorer.solana.com/address/'+encodeURIComponent(c.mint)+'?cluster=devnet','View mint'):''
function openCoin(c){
  if(isPump(c)){
    $('#inside').innerHTML='<div class="micro">Pump.fun · Solana Mainnet</div><h2 id="coinTitle">$'+esc(c.symbol)+'</h2><p>'+esc(c.name)+'</p>'+
      prop('Supply',num(c.supply))+prop('Mint',c.mint)+prop('Creator',c.creator)+'<div class="links">'+explorer(c)+safeLink(c.uri,'Metadata')+'</div>'
    const trade = document.createElement('button')
    trade.className = 'cta'
    trade.textContent = 'View in terminal'
    trade.onclick = () => {
      detail.close()
      location.hash = 'terminal'
      document.dispatchEvent(new CustomEvent('tradeMint', {detail:c.mint}))
    }
    $('#inside').append(trade)
    detail.showModal()
    return
  }
  $('#inside').innerHTML='<div class="micro">'+esc(c.net)+'</div><h2 id="coinTitle">$'+esc(c.symbol)+'</h2><p>'+esc(c.name)+'</p>'+(c.desc?'<p>'+esc(c.desc)+'</p>':'')+prop(rewardPresets.includes(c)?'Approx. supply':'Fixed supply',num(c.supply))+prop('Creator fees to lock',c.share+'%')+prop('For buyers per 10 SOL in fees',sol(c.share/10))+prop('Reward per purchase',c.rate+'%')+prop('Estimate per 1 SOL buy',sol(c.rate/100))+'<div class="links">'+explorer(c)+safeLink(c.website,'Website')+safeLink(c.twitter,'X profile')+'</div><small>Change the purchase amount and rates in the reward calculator.</small><button class="cta" id="try">Calculate buyer reward</button>'
  $('#try').onclick=()=>{
    detail.close()
    $('#estimateCoin').value=c.symbol
    $('#percent').value=c.rate;$('#purchase').value=1;$('#pool').value=c.share/10
    calculate();location.hash='cashback';issue($('#sample'))
  }
  detail.showModal()
}
$('#detail .hide').onclick=()=>detail.close()
detail.onclick=e=>{if(e.target===detail){const r=detail.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)detail.close()}}
$('#rows').onclick=e=>{
  const item=e.target.closest('[data-coin]')
  if(item)openCoin(listing[item.dataset.coin])
  if(e.target.id==='searchNetwork')document.dispatchEvent(new CustomEvent('searchNetwork',{detail:$('#query').value}))
}
render()
let stage=0,art='',uploading=false,pending=false,finished=false,plan=null,reviewedOwner=''
const form=$('#create'), wallet=window.inCentWallet
const val=q=>$('#'+q).value.trim()
const pendingKey='slip.pump.unconfirmed'
let sent=null
try{sent=JSON.parse(localStorage.getItem(pendingKey))}catch{}
function recordLaunch(entry){
  sent=entry
  try{
    if(entry)localStorage.setItem(pendingKey,JSON.stringify(entry))
    else localStorage.removeItem(pendingKey)
  }catch{
    // Preserve the transaction ID even when the thumbnail exceeds local storage.
    if(entry)try{localStorage.setItem(pendingKey,JSON.stringify({...entry,art:''}))}catch{}
  }
}
function coin(){
  const c={name:val('name'),symbol:val('symbol').toUpperCase(),net:val('net'),art,desc:val('desc'),website:val('website'),twitter:val('twitter')}
  if(isPump(c))return {...c,supply:plan?.supply||null}
  return {...c,supply:Number(val('supply')),rate:Number(val('reward')),share:Number(val('share'))}
}
function refresh(){
  const c=coin(),pump=isPump(c)
  show('#supplyLabel',!pump)
  $('#supply').disabled=pump
  show('#rewardSettings',!pump)
  $('#reward').disabled=pump
  show('#chooseWallet',c.net!=='Local')
  out('#settingsTitle',pump?'Your wallet':'Plan your fee split')
  out('#shareText',val('share')+'%')
  out('#netInfo',pump?'This wallet will be the creator on Pump.fun. You’ll pay Mainnet fees and account rent. Launching does not lock creator fees or pay buyers.':
    c.net==='Local'?'Save a listing in this browser without a wallet or an on-chain mint.':'Mint a Token-2022 coin on Solana Devnet. This uses Devnet SOL and leaves your Mainnet balance untouched.')
  $('#preview').dispatchEvent(new CustomEvent('updateReceipt',{detail:{...c,amount:1,total:(c.rate||0)/100,launch:true}}))
}
form.oninput=e=>{
  if(e.target.id==='consent')return
  if(!stage)plan=null
  out('#error','')
  refresh()
}
$('#file').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  uploading=true
  $('#next').disabled=true
  try{
    if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>3145728)throw Error()
    const image=await createImageBitmap(f),n=Math.min(image.width,image.height)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=512
    canvas.getContext('2d').drawImage(image,(image.width-n)/2,(image.height-n)/2,n,n,0,0,512,512)
    image.close()
    let quality=.9
    do{
      art=canvas.toDataURL('image/webp',quality)
      quality-=.12
    }while(art.length>131072&&quality>.15)
    if(art.length>131072)throw Error()
    $('#avatar').src=art
    $('#avatar').classList.add('has-art')
    out('.upload b','Change artwork')
  }catch{
    art='';e.target.value=''
    $('#avatar').src='assets/upload-simple.svg'
    $('#avatar').classList.remove('has-art')
    out('.upload b','Upload artwork')
    out('#error','Choose a PNG, JPG or WebP up to 3 MB that can be compressed for storage.')
  }finally{uploading=false;$('#next').disabled=false}
}
function review(c){
  const pump=isPump(c)
  reviewedOwner=wallet.address
  $('#review').innerHTML=prop('Coin',c.name+' · $'+c.symbol)+prop('Supply',num(c.supply))+
    prop('Network',pump?'Pump.fun · Solana Mainnet':c.net)+
    (pump?prop('Initial purchase','0 SOL')+prop('Balance',num(plan.balance)+' SOL'):
      prop('Fee share for calculations',c.share+'%')+prop('Reward rate for calculations',c.rate+'%'))+
    (c.net==='Local'?'':prop(esc(wallet.name),wallet.address))+
    (pump?[['Description',c.desc],['Website',c.website],['X profile',c.twitter]].filter(x=>x[1]).map(([k,v])=>prop(k,v)).join(''):'')
  out('#terms',pump?'Signing creates a public Pump.fun coin. Your wallet pays real SOL for account rent and network fees. Check the amounts in your wallet before signing. This launch does not lock your creator fees, pay buyers or charge sellers an In cent fee.':
    c.net==='Devnet'?'Mint the full supply to your wallet on Devnet and revoke mint authority. Devnet SOL covers fees and rent. Calculator settings stay in your browser.':
    'Save this listing in your browser without a transaction, fee lock or payout.')
  $('#consent').checked=false
  $('#consent').required=pump
  show('#consentLabel',pump)
}
function step(n){
  stage=n
  const c=coin(),pump=isPump(c)
  out('#error','')
  out('#step','0'+(n+1)+' / 03')
  out('#phase',['Coin details',pump?'Wallet':'Fee calculator','Review'][n])
  all('#create fieldset').forEach((el,i)=>el.disabled=el.hidden=i!==n)
  show('#back',n>0)
  out('#next',n<2?'Continue':pump?'Launch on Pump.fun':c.net==='Local'?'Save locally':'Mint on Devnet')
  if(n===2)review(c)
  refresh()
  if(n===2)issue($('#preview'))
  if(!$('#app').hidden)window.scrollTo({top:0,behavior:'instant'})
}
$('#back').onclick=()=>{if(!pending&&!sent)step(stage-1)}
document.addEventListener('walletChange',()=>{
  if(!pending&&!finished&&!sent&&stage===2&&val('net')!=='Local'){
    plan=null;step(1);out('#error','Wallet changed. Review the launch again.')
  }
})
function resetForm(){
  finished=false;form.reset();art='';plan=null
  $('#avatar').src='assets/upload-simple.svg';$('#avatar').classList.remove('has-art')
  out('.upload b','Upload artwork')
  show('#success',false);show('#create',true);step(0)
}
function complete(c){
  const pump=isPump(c)
  if(!pump||!mine.some(x=>x.mint===c.mint))mine.unshift(c)
  document.dispatchEvent(new CustomEvent('newCoin',{detail:c}))
  let saved=true
  try{localStorage.setItem(key,JSON.stringify(mine))}catch{saved=false}
  finished=true;$('#sort').value='latest';$('#query').value='';render()
  show('#create',false);show('#success',true);out('#step','03 / 03');out('#phase','Complete')
  const link=pump?'<a class="cta" target="_blank" rel="noopener noreferrer" href="'+esc(pumpLink(c))+'">View on Pump.fun</a><a class="cta ghost" href="#terminal" id="launchMarket">View in terminal</a>':'<a class="cta" href="#coins">View coins</a>'
  $('#success').innerHTML='<h1>$'+esc(c.symbol)+(pump?' launched':c.mint?' minted':' listed')+'</h1><p>'+
    (pump?'Solana Mainnet · '+esc(c.mint)+'<br>'+txLink(c):c.mint?'Solana Devnet · '+esc(c.mint)+'<br>'+explorer(c):'Local listing saved · No token minted')+'</p>'+
    (saved?'':'<p>Storage unavailable. Your local launch history could not be saved.</p>')+link+'<button class="cta ghost" id="again">Create another</button>'
  if(pump)$('#launchMarket').onclick=()=>document.dispatchEvent(new CustomEvent('tradeMint',{detail:c.mint}))
  $('#again').onclick=resetForm
  if(pump)$('#preview').dispatchEvent(new CustomEvent('updateReceipt',{detail:{...c,launch:true}}))
  issue($('#preview'))
}
function showPending(){
  show('#pendingTx',!!sent)
  if(!sent)return
  all('#create fieldset').forEach(el=>el.disabled=el.hidden=true)
  show('#back',false)
  out('#phase','Confirmation');out('#step','03 / 03')
  $('#pendingTx').innerHTML='<h1>Awaiting confirmation</h1><p>$'+esc(sent.symbol)+' · '+esc(sent.mint)+'</p><p>Check the existing transaction before launching again.</p>'+txLink(sent)
  $('#preview').dispatchEvent(new CustomEvent('updateReceipt',{detail:{...sent,mint:null,launch:true,pending:true}}))
  out('#next','Check status')
}
function settle(result){
  if(result==='pending')return showPending()
  const entry=sent
  recordLaunch(null);showPending()
  if(result==='confirmed')complete(entry)
  else {
    step(0)
    $('#error').innerHTML='Transaction '+esc(result)+'. Check the details before retrying. '+txLink(entry)
  }
}
function lock(busy){
  pending=busy
  for(const el of all('#next,#back,#chooseWallet,#walletButton,#consent'))el.disabled=busy
}
form.onsubmit=async e=>{
  e.preventDefault()
  if(uploading||pending)return
  const c=coin(),pump=isPump(c)
  const status=text=>out('#next',text)
  out('#error','')
  if(stage===0&&!sent){
    if(!c.name||new TextEncoder().encode(c.name).length>32)return out('#error','Enter a name up to 32 bytes long.')
    if(pump&&!art)return out('#error','Add artwork for your Pump.fun coin.')
    if(!pump&&calculatorCoins().some(x=>x.symbol===c.symbol))return out('#error','This ticker is already in your coin list. Choose another.')
    if([c.website,c.twitter].some(x=>x&&!/^https:\/\//i.test(x)))return out('#error','Use https:// for links.')
    return step(1)
  }
  if(!sent&&c.net!=='Local'&&!wallet.address)return wallet.open()
  if(!sent&&stage===1&&!pump)return step(2)
  if(!sent&&stage===2&&c.net==='Local')return complete(c)
  if(!sent&&stage===2&&wallet.address!==reviewedOwner)return step(1)
  lock(true)
  try{
    if(sent){
      status('Checking status')
      const api=await import('./pump.js?v=incent1')
      return settle(await api.confirmation(sent))
    }
    if(pump){
      const owner=wallet.address
      status('Preparing launch')
      const api=await import('./pump.js?v=incent1')
      if(stage===1){
        plan=await api.prepare(owner)
        if(owner!==wallet.address)throw Error('Wallet changed. Please continue again.')
        return step(2)
      }
      if(!$('#consent').checked||!plan||owner!==plan.payer.toBase58())return step(1)
      return settle(await api.launch(c,plan,wallet,status,recordLaunch))
    }
    const owner=wallet.address
    const {mint}=await import('./devnet.js')
    c.mint=await mint({connect:async()=>({publicKey:owner}),signTransaction:tx=>wallet.signTransaction(tx,'solana:devnet')},c,status)
    complete(c)
  }catch(err){
    if(sent)showPending()
    else if(stage===2&&reviewedOwner!==wallet.address)step(1)
    out('#error',err.code===4001?'Signature cancelled.':err.message||'Could not finish the launch.')
    if(err.mint)$('#error').innerHTML+=' '+explorer({mint:err.mint})
  }finally{
    lock(false)
    if(!finished)status(sent?'Check status':stage<2?'Continue':pump?'Launch on Pump.fun':'Mint on Devnet')
  }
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
step(0);showPending();route()
