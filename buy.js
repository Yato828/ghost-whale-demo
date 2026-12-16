'use strict'

;(() => {
  const adapter = window.inCentWallet
  const amount = $('#size'), buy = $('#buy'), modal = $('#tradeReview'), confirm = $('#issueBuy')
  const storageKey = 'slip.mainnet.buys.v1'
  const polling = new Set()
  const history = []
  let api, token, tolerance=100, refreshTimer, request, review, countdown, preparing, signing=false
  let lastRecord, balanceRequest
  const now = () => Date.now()
  const percent = n => Number.isFinite(n) ? Math.abs(n).toFixed(2)+'%' : 'Unknown'
  const payment = n => api.units(n)+' SOL'
  const format = value => Number(value).toLocaleString('en-US',{maximumSignificantDigits:7})
  const txLink = record => safeLink('https://solscan.io/tx/'+record.signature, 'View on Solscan ↗')
  const reason = e => e?.name==='TimeoutError' || e instanceof TypeError ?
    'Network request failed. Please retry.' : (e.message || 'Request cancelled.').slice(0,190)

  function params() {
    return {mint:token?.mint, owner:adapter.address, lamports:api?.lamports(amount.value), slippageBps:tolerance}
  }
  function pendingBuy() {
    return history.find(r=>r.state==='pending' && r.owner===adapter.address && r.mint===token?.mint)
  }
  function setButton() {
    const pending = pendingBuy()
    buy.disabled = !api || !token || signing || !!preparing || (!pending && !params().lamports && !!adapter.address)
    buy.textContent = signing?'Waiting for wallet…':preparing?'Checking swap…':!adapter.address?'Connect wallet':pending?'Check transaction':'Review buy'
    for (const b of all('#presets button')) b.setAttribute('aria-pressed',!!api&&api.lamports(b.textContent)===params().lamports)
    for (const b of all('#slippage button')) b.setAttribute('aria-pressed',Number(b.dataset.bps)===tolerance)
  }
  async function updateBalance() {
    balanceRequest?.abort()
    const owner = adapter.address
    out('#balance',owner?'Loading…':'— SOL')
    if (!owner || !api) return
    const {signal} = balanceRequest = new AbortController()
    try {
      const n = await api.balance(owner,signal)
      if (!signal.aborted) {
        out('#balance',format(api.units(n))+' SOL')
        $('#balance').title=payment(n)+' · Refresh'
      }
    } catch {
      if (!signal.aborted) out('#balance','Retry balance')
    }
  }
  $('#balance').onclick = ()=>adapter.address?updateBalance():adapter.open()

  function clearPrice() {
    clearTimeout(refreshTimer)
    request?.abort()
    out('#impact','—')
    out('#minimum','—')
    out('#quote','—')
    out('#buyNote','')
    $('#impact').classList.remove('loss')
  }
  function display(q, decimals) {
    const exact = Number.isInteger(decimals)
    const received = exact ? api.units(q.data.outAmount,decimals) : q.data.outAmount
    const minimum = exact ? api.units(q.data.otherAmountThreshold,decimals) : q.data.otherAmountThreshold
    const unit = exact ? token.symbol : 'raw units'
    out('#minimum',format(minimum))
    $('#minimum').title=minimum+' '+unit
    out('#impact',percent(q.impact))
    const high = Math.abs(q.impact)>=5
    $('#impact').classList.toggle('loss',high)
    $('#quote').innerHTML='<b>≈ '+format(received)+'</b><bdi>'+esc(unit)+'</bdi>'
    $('#quote').title=received+' '+unit
    out('#buyNote',high?'High price impact. Check the rate.':!exact?'Decimals checked at review.':'')
  }
  function refresh(delay=0) {
    clearPrice()
    setButton()
    if (!api || !token || modal.open || signing || document.hidden) return
    const details = params()
    if (!details.lamports) return out('#buyNote','Enter a positive SOL amount, up to 9 decimal places.')
    const {signal} = request = new AbortController()
    out('#quote','Getting quote…')
    refreshTimer = setTimeout(async()=>{
      try {
        // The preview does not need to disclose a connected wallet.
        const q = await api.quote({...details,owner:''},signal)
        if (!signal.aborted) display(q,token.decimals)
      } catch (e) {
        if (signal.aborted) return
        out('#quote','Unavailable')
        out('#buyNote',reason(e))
      }
      if (!signal.aborted) refreshTimer=setTimeout(()=>refresh(),30000)
    },delay)
  }
  amount.oninput = ()=>refresh(500)
  $('#presets').onclick = e=>{
    if (!e.target.matches('button')) return
    amount.value=e.target.textContent
    refresh(150)
  }
  $('#slippage').onclick = e=>{
    if (!e.target.dataset.bps) return
    tolerance=Number(e.target.dataset.bps)
    refresh(150)
  }
  $('#refreshPrice').onclick=()=>refresh()

  function recordChange() {
    try {localStorage.setItem(storageKey,JSON.stringify(history.slice(0,100)))} catch {}
    document.dispatchEvent(new CustomEvent('tradeHistory',{detail:history.map(r=>({...r,spent:api.units(r.lamports)}))}))
    setButton()
  }
  function result(r) {
    const labels={pending:'Confirming buy',confirmed:'Buy confirmed',failed:'Buy failed',rejected:'Preflight failed',unconfirmed:'Status unknown'}
    const messages={
      pending:'Waiting for Solana confirmation. Do not submit another buy.',
      confirmed:'Confirmed on Solana. Check your wallet or open the transaction for the final amounts.',
      failed:'Solana reported a failed transaction. Network fees may still apply.',
      rejected:'The network rejected this quote before broadcast. Review a fresh quote.',
      unconfirmed:'No confirmation found. Check the signature and your wallet before placing another order.'
    }
    lastRecord=r
    out('#tradeTitle',labels[r.state])
    $('#tradeDetails').innerHTML=prop('Order size',payment(r.lamports))+prop('Mint',r.mint)+
      prop('Wallet',r.owner)+'<div class="links">'+txLink(r)+'</div>'
    out('#tradeStatus',messages[r.state])
    confirm.disabled=false
    confirm.textContent='Close'
    confirm.onclick=()=>modal.close()
  }
  async function poll(r) {
    if (polling.has(r.signature)) return
    polling.add(r.signature)
    try {
      let attempts=0
      while (r.state==='pending') {
        try {
          const state=await api.status(r)
          if (r.state!=='pending') break
          r.state=state
          if (state!=='pending') {
            recordChange()
            if (modal.open && lastRecord===r) result(r)
            if (adapter.address===r.owner) updateBalance()
            break
          }
        } catch {
          if (lastRecord===r && modal.open) out('#tradeStatus','Confirmation unavailable. Check Solscan before retrying.')
        }
        if (++attempts>=36) break
        await new Promise(resolve=>setTimeout(resolve,attempts<7?2300:6000))
      }
    } finally {polling.delete(r.signature)}
  }
  function resume() {
    if (!api || !adapter.address) return
    for (const r of history.filter(r=>r.owner===adapter.address && r.state==='pending').slice(0,5)) poll(r)
  }

  function error(e) {
    review=null
    clearInterval(countdown)
    out('#tradeTitle','Buy not submitted')
    $('#tradeDetails').replaceChildren()
    out('#tradeStatus',e?.code===4001 || /rejected|declined|cancelled/i.test(e?.message)?'Wallet request cancelled. Nothing was sent.':reason(e))
    confirm.textContent='Back to order'
    confirm.disabled=false
    confirm.onclick=()=>modal.close()
  }
  function showReview(r) {
    const {params:p,data,decimals}=r
    const high=Math.abs(r.impact)>=5
    const warnings=[
      !token.verified && 'Unverified token. Confirm the mint independently.',
      high && 'High price impact.',
      !Number.isFinite(r.impact) && 'Price impact unavailable.'
    ].filter(Boolean).join(' ')
    const route=[...new Set(data.routePlan.map(leg=>leg.swapInfo.label))].join(' → ')
    out('#tradeTitle','Buy '+token.symbol)
    $('#tradeDetails').innerHTML='<p class="mint-check">'+esc(token.name)+'<code>'+p.mint+'</code></p>'+
      prop('Your wallet',p.owner)+prop('You pay',payment(p.lamports))+
      prop('Estimated tokens',api.units(data.outAmount,decimals))+
      prop('Minimum tokens',api.units(data.otherAmountThreshold,decimals))+
      prop('Slippage / impact',p.slippageBps/100+'% / '+percent(r.impact))+
      prop('Route',route)+prop('Network fee',payment(r.fee))+prop('Account deposits',payment(r.deposit))+
      prop('Total SOL debit',payment(r.debit))+
      '<p>This swap spends SOL and earns no buyer rewards. Check the amounts in your wallet before signing.</p>'+
      (warnings?'<label class="risk"><input type="checkbox" id="riskConsent"> '+esc(warnings)+' I have checked this order.</label>':'')
    const consent=$('#riskConsent')
    const tick=()=>{
      const seconds=Math.ceil((r.expires-now())/1000)
      if (seconds<=0) {
        clearInterval(countdown)
        out('#tradeStatus','Quote expired. Refresh to review the new amounts.')
        confirm.textContent='Refresh quote'
        confirm.disabled=false
        confirm.onclick=prepare
        return
      }
      out('#tradeStatus','Quote valid for '+seconds+'s')
      confirm.disabled=!!consent && !consent.checked
      confirm.textContent='Continue to wallet'
      confirm.onclick=()=>sign(r)
    }
    if(consent) consent.onchange=tick
    countdown=setInterval(tick,1000)
    tick()
    modal.scrollTop=0
  }

  async function prepare() {
    if (preparing || signing || !api || !token) return
    const p=params()
    if (!p.owner) return adapter.open()
    lastRecord=null
    const pending=pendingBuy()
    if (pending) {
      result(pending)
      modal.showModal()
      poll(pending)
      return
    }
    if (!p.lamports) return
    clearInterval(countdown)
    clearTimeout(refreshTimer)
    request?.abort()
    const controller=preparing=new AbortController()
    review=null
    setButton()
    out('#tradeTitle','Checking buy')
    $('#tradeDetails').innerHTML=prop('Amount',payment(p.lamports))+prop('Mint',p.mint)
    out('#tradeStatus','Checking your SOL balance, fees and expected token amount…')
    confirm.disabled=true
    confirm.textContent='Checking swap…'
    if (!modal.open) modal.showModal()
    try {
      const candidate=await api.prepare(p,controller.signal)
      if (controller.signal.aborted || !modal.open || p.owner!==adapter.address || token.mint!==p.mint) return
      review=candidate
      display(review,review.decimals)
      showReview(review)
    } catch(e) {
      if (!controller.signal.aborted && modal.open) error(e)
    } finally {
      if (preparing===controller) preparing=null
      setButton()
    }
  }
  async function sign(r) {
    if (signing || review!==r || !modal.open || confirm.disabled || pendingBuy()) return
    const p=params()
    if (Object.keys(p).some(k=>p[k]!==r.params[k])) return error(Error('Order changed. Review again.'))
    signing=true
    review=null
    clearInterval(countdown)
    setButton()
    confirm.disabled=true
    confirm.textContent='Waiting for wallet…'
    $('#tradeReview .hide').disabled=true
    out('#tradeStatus','Approve or cancel in your wallet.')
    let record
    try {
      const state=await api.submit(r,adapter,item=>{
        record=item
        history.unshift(item)
        recordChange()
        out('#tradeStatus','Submitting to Solana…')
      })
      record.state=state
    } catch(e) {
      if (!record) error(e)
      // A lost RPC response can still mean a landed swap. Never resubmit automatically.
    } finally {
      signing=false
      $('#tradeReview .hide').disabled=false
      if (record) {
        recordChange()
        result(record)
        if (record.state==='pending') poll(record)
      }
      setButton()
    }
  }
  $('#order').onsubmit=e=>{e.preventDefault();prepare()}
  $('#tradeReview .hide').onclick=()=>modal.close()
  modal.oncancel=e=>{if (signing) e.preventDefault()}
  function abandon() {
    preparing?.abort()
    preparing=review=lastRecord=null
    clearInterval(countdown)
  }
  modal.onclose=()=>{abandon();refresh()}
  function changed() {
    if (signing) return
    abandon()
    if (modal.open) modal.close()
    refresh(120)
  }
  document.addEventListener('tradeToken',e=>{token=e.detail;changed()})
  document.addEventListener('walletChange',()=>{
    // Indicative quotes contain no wallet data. Only invalidate a personalised review.
    if (preparing || modal.open) changed()
    setButton()
    updateBalance()
    resume()
  })
  document.addEventListener('visibilitychange',()=>{
    if (!modal.open && !document.hidden) {refresh();updateBalance();resume()}
  })
  import('./swap.js?v=incent1').then(module=>{
    api=module
    try {
      const stored=JSON.parse(localStorage.getItem(storageKey)||'[]')
      for (const r of stored.slice(0,100)) {
        if (InCentCA.isAddress(r?.owner) && InCentCA.isAddress(r.mint) && /^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(r.signature) &&
           /^\d{1,20}$/.test(r.lamports) && Number.isSafeInteger(r.time) && r.time>0 && r.time<=now()+60000 &&
           Number.isSafeInteger(r.lastHeight) && ['pending','confirmed','failed','rejected','unconfirmed'].includes(r.state)) history.push(r)
      }
    } catch {}
    recordChange()
    refresh()
    updateBalance()
    resume()
  }).catch(()=>{
    out('#buyNote','Could not load trading. Reload this page.')
    buy.disabled=true
  })
})()
