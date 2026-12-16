'use strict'
// Paper coordinates follow the cutter in the 1254 px housing photograph.
;(()=>{
  const W=600,H=880
  const deviceById=new Map()
  const marks=new Map()
  for(const coin of samples){
    const image=new Image()
    image.onload=()=>{
      marks.set(coin.symbol,image)
      for(const printer of deviceById.values()){
        if(!printer.frame&&printer.data.symbol===coin.symbol)printer.set(printer.data)
      }
    }
    image.src=coin.art
  }
  const barcode=$('#barImage')||new Image()
  barcode.src='assets/code.svg'
  const reading=(symbol=samples[0].symbol,rate=samples[0].rate,amount=1)=>({symbol,rate,amount,total:amount*rate/100})
  let serial=128
  const idText=n=>'#'+String(n).padStart(5,'0')
  function makePaper(data,id){
    const sheet=document.createElement('canvas')
    sheet.width=W;sheet.height=H
    const ink=sheet.getContext('2d')
    const valid=data.valid!==false
    const shade=ink.createLinearGradient(0,0,W,0)
    shade.addColorStop(0,'#e1dacf');shade.addColorStop(.035,'#faf5ed');shade.addColorStop(.4,'#fffaf3');shade.addColorStop(.97,'#f8f2e9');shade.addColorStop(1,'#e4ded5')
    ink.fillStyle=shade
    ink.beginPath();ink.moveTo(0,0);ink.lineTo(W,0)
    for(let i=50;i>=0;i--)ink.lineTo(i*12,H-(i%2?12:0))
    ink.closePath();ink.fill()
    ink.fillStyle='#0c2eaa'
    function line(text,x,y,size,weight=700,align='center',width=528,style=''){
      ink.font=style+' '+weight+' '+size+'px Inter, Arial, sans-serif'
      ink.textAlign=align
      ink.letterSpacing=(-size*.045)+'px'
      ink.fillText(text,x,y,width)
    }
    line('Slip',40,131,82,900,'left',190,'italic')
    line(data.launch?data.net.toUpperCase():idText(id),555,130,45,695,'right',300)
    ink.setLineDash([17,12]);ink.lineWidth=4;ink.strokeStyle='#1f3a99'
    ink.beginPath();ink.moveTo(40,171);ink.lineTo(560,171);ink.stroke()
    const mark=!data.launch&&marks.get(data.symbol)
    if(mark){
      ink.save()
      ink.beginPath()
      ink.arc(107,262,56,0,2*Math.PI)
      ink.clip()
      ink.fillStyle=data.symbol==='SOL'?'#07090d':'#e4eafd'
      ink.fillRect(51,206,112,112)
      const side=['SOL','ETH'].includes(data.symbol)?91:112
      ink.drawImage(mark,107-side/2,262-side/2,side,side)
      ink.restore()
      line('$'+data.symbol,366,302,113,820,'center',372)
    }else line('$'+(data.symbol||'COIN'),300,302,115,820)
    if(data.launch){
      line((data.name||'Your coin').toUpperCase(),300,367,41,650)
      line(data.supply?'SUPPLY  '+num(data.supply):'SOLANA MAINNET',300,426,35,670)
      line(isPump(data)?'CREATOR BUY   0 SOL':'FEE LOCK '+num(data.share)+'%   /   REWARD '+num(data.rate)+'%',300,483,37,740)
    }else{
      line(valid?'BUY  '+sol(data.amount):'CHECK AMOUNT',300,398,58,715)
      line(valid?'BUYER REWARD  '+num(data.rate)+'%':'INVALID INPUT',300,471,44,745)
    }
    line(isPump(data)?'Pump.fun':valid?'+'+sol(data.total):'N/A',300,623,112,800)
    if(barcode.naturalWidth)ink.drawImage(barcode,47,685,506,75)
    line(isPump(data)?(data.mint?'LAUNCHED':'LAUNCH PREVIEW'):data.launch?'PREVIEW PER 1 SOL BUY':data.total<data.amount*data.rate/100?'LOCKED FEES LIMIT · DEMO':data.demo?'FROM LOCKED FEES · DEMO':'FROM LOCKED FEES · ESTIMATE',300,815,28,600)
    return sheet
  }
  // Sample a curved strip as it moves through the fixed slot. Feed distance
  // determines the visible part of the roll, with the torn edge leading.
  function drawPaper(ctx,sheet,feed,bend){
    ctx.resetTransform();ctx.clearRect(0,0,1420,1720)
    if(feed<=0)return
    const start=H*(1-feed)
    const stride=feed===1&&bend===0?1:2
    for(let row=0;row<feed*H;row+=stride){
      const u=row/H
      const x=354-268*u-79*Math.sin(2*Math.PI*u)+bend*65*u*u
      const y=696+858*u
      const w=580+68*u
      const rise=98-42*Math.sin(Math.PI*u)
      const light=.95+.05*Math.cos(2*Math.PI*(u-.03))-.36*Math.exp(-32*u)-.062*Math.sin(4*Math.PI*u)
      ctx.setTransform(w/W,rise/W,0,1,x,y)
      const h=Math.min(stride+1.4,H-start-row)
      ctx.drawImage(sheet,0,start+row,W,h,0,0,W,h)
      if(light<1&&start+row<H-14){
        ctx.fillStyle='rgba(56,38,27,'+Math.min(.56,1-light)+')'
        ctx.fillRect(0,0,W,stride+.3)
      }
    }
    ctx.resetTransform()
  }
  // Brief roller stops, followed by a damped settling movement.
  const stops=[[0,0],[.04,0],[.24,.26],[.29,.26],[.47,.53],[.51,.53],[.72,.82],[.75,.82],[.9,1],[1,1]]
  function advance(t){
    const i=stops.findIndex(([v])=>v>=t)
    if(i<=0)return t>=1?1:0
    const [a,b]=stops[i-1],[x,y]=stops[i],p=(t-a)/(x-a)
    return b+(y-b)*(p*.6+.4*p*p*(3-2*p))
  }
  class Printer {
    constructor(el){
      this.el=el;this.id=128;this.ctx=el.querySelector('canvas').getContext('2d')
      this.data=reading();this.sheet=null;this.frame=0
      this.status=el.querySelector('.sr')
      this.button=el.querySelector('.printer')
      this.button.onclick=()=>this.print()
      el.addEventListener('feed',()=>this.print())
      el.addEventListener('updateSlip',ev=>this.set(ev.detail))
      this.set(this.data)
      deviceById.set(el.id,this)
    }
    stop(){
      cancelAnimationFrame(this.frame)
      this.el.classList.remove('feeding')
      this.frame=0
    }
    set(data){
      this.stop()
      this.data=data
      this.sheet=makePaper(data,this.id)
      this.status.textContent=isPump(data)?'$'+(data.symbol||'COIN')+' · Pump.fun · '+(data.mint?'Launched':'Preview'):data.valid===false?'Check your inputs':'$'+(data.symbol||'COIN')+' · '+sol(data.amount)+' · '+num(data.rate)+'% · estimated reward from locked creator fees '+sol(data.total)
      drawPaper(this.ctx,this.sheet,1,0)
    }
    print(data=this.data){
      if(data.valid===false)return
      const previous=this.sheet
      this.id=++serial
      this.set(data)
      if(paused||motion.matches)return
      this.el.classList.add('feeding')
      const start=performance.now()
      const frame=now=>{
        const elapsed=Math.max(0,now-start)
        if(elapsed<260){
          const p=elapsed/260
          drawPaper(this.ctx,previous,1-p*p,-.1*Math.sin(p*Math.PI))
        }else if(elapsed<1670){
          const t=(elapsed-260)/1410
          const bend=t<.88?.13*Math.sin(6*Math.PI*t):.25*Math.sin((t-.88)*53)*(1-t)/.12
          drawPaper(this.ctx,this.sheet,advance(t),bend)
        }else{
          this.stop()
          drawPaper(this.ctx,this.sheet,1,0)
          return
        }
        this.frame=requestAnimationFrame(frame)
      }
      this.frame=requestAnimationFrame(frame)
    }
  }
  const main=new Printer($('#heroPress'))
  const sample=new Printer($('#sample'))
  const preview=new Printer($('#preview'))
  function repaint(){deviceById.forEach(printer=>{if(!printer.frame)printer.set(printer.data)})}
  barcode.addEventListener('load',repaint)
  Promise.all([document.fonts.load('italic 900 82px Inter'),document.fonts.load('820 115px Inter')]).then(repaint).catch(()=>{})
  document.addEventListener('motionChange',()=>deviceById.forEach(p=>p.set(p.data)))
  function listCoins(){
    for(const choice of [$('#pickCoin'),$('#estimateCoin')]){
      const selected=choice.value||samples[0].symbol
      choice.replaceChildren(...demoCoins().map(c=>new Option('$'+c.symbol+'  ·  '+c.name,c.symbol)))
      choice.value=selected
    }
  }
  function lookup(selector){return demoCoins().find(c=>c.symbol===$(selector).value)||samples[0]}
  function pick(){
    const c=lookup('#pickCoin')
    const field=$('#pickAmount')
    out('#pickRate',num(c.rate)+'%')
    const pool=c.share/10
    const amount=field.value*c.rate/100
    out('#pickTotal',field.validity.valid?'+'+sol(Math.min(amount,pool)):'N/A')
    out('#poolNote','In this example, the creator locks '+num(c.share)+'% of 10 SOL in fees. That leaves '+sol(pool)+' to pay buyers.')
  }
  function sync(c,a){
    $('#estimateCoin').value=c.symbol;$('#purchase').value=a;$('#percent').value=c.rate;$('#pool').value=c.share/10
    calculate()
  }
  listCoins();calculate();refresh()
  if(!$('#app').hidden)preview.print()
  let followFeed=true
  document.addEventListener('previewMarket',({detail:coin})=>{
    followFeed=true
    sync(coin,1)
    main.print(sample.data)
  })
  const selectMarket=coin=>document.dispatchEvent(new CustomEvent('selectMarket',{detail:coin}))
  document.addEventListener('demoReceipt',event=>{
    const {coin,amount,automatic}=event.detail
    if(automatic&&(!followFeed||main.frame||main.el.getBoundingClientRect().bottom<=0))return
    if(!automatic){
      followFeed=false
      sync(coin,amount)
    }
    const total=cashback(amount,coin.rate,coin.share/10)
    main.print({symbol:coin.symbol,rate:coin.rate,amount,total,demo:true})
  })
  main.button.onclick=()=>{
    if(main.frame)return
    followFeed=false
    const coins=demoCoins(),i=coins.findIndex(c=>c.symbol===main.data.symbol)
    const next=coins[(i+1)%coins.length]
    selectMarket(next)
    sync(next,main.data.amount)
    main.print(sample.data)
  }
  $('#estimateCoin').onchange=()=>{
    sync(lookup('#estimateCoin'),$('#purchase').value||1);sample.print()
  }
  $('#print').onclick=()=>{
    if(sample.data.valid===false)return
    followFeed=false
    sample.print()
    main.set(sample.data)
  }
  $('#customize').onclick=()=>{
    followFeed=false
    $('#pickCoin').value=main.data.symbol;$('#pickAmount').value=main.data.amount||1
    pick();$('#pick').showModal()
  }
  $('#pickForm').oninput=pick
  $('#pickForm').onsubmit=e=>{
    e.preventDefault()
    const c=lookup('#pickCoin'),a=+$('#pickAmount').value
    $('#pick').close()
    if(main.el.getBoundingClientRect().top < $('#top').offsetHeight) $('#home').scrollIntoView({block:'start'})
    selectMarket(c)
    sync(c,a)
    main.print(sample.data)
  }
  $('#pick .hide').onclick=()=>$('#pick').close()
  $('#pick').onclick=e=>{
    const r=e.currentTarget.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close()
  }
  document.addEventListener('newCoin',e=>{
    if(isPump(e.detail))return
    listCoins()
    const c=e.detail;sync(c,1);main.set(sample.data)
  })
})()
