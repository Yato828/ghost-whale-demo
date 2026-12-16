'use strict'

;(() => {
  const terminal = $('#terminal'), markets = $('#markets'), tape = $('#buys')
  const picker = $('#tokenDialog'), search = $('#marketSearch'), results = $('#tokenResults')
  const chart = new InCentChart($('#candles'))
  const view = {interval:60, mode:'candles', showBuys:true}
  const short = InCentCA.short
  const compact = new Intl.NumberFormat('en-US',{notation:'compact',maximumSignificantDigits:4})
  const money = n => Number.isFinite(n) ? '$'+compact.format(n) : '—'
  const price = n => n > 0 ? '$'+n.toLocaleString('en-US',{maximumSignificantDigits:n>=1?6:4}) : '—'
  const pct = n => Number.isFinite(n) ? (n>0?'+':'')+n.toFixed(2)+'%' : '—'
  const change = n => '<span class="change '+(n>0?'gain':n<0?'loss':'')+'">'+pct(n)+'</span>'
  let selected, feed, popular = [], displayed = [], rows = [], empty = '', history = []
  let timer, request, busy = false
  function avatar(token) {
    return '<span class="avatar"><span>'+esc(token.symbol.slice(0,1))+'</span>'+
      (token.icon?'<img loading="lazy" alt="" referrerpolicy="no-referrer" src="'+esc(token.icon)+'">':'')+'</span>'
  }
  document.addEventListener('error',e=>{
    if (e.target.matches?.('.avatar img')) e.target.remove()
  },true)

  function strip() {
    const list = selected && !popular.some(t=>t.mint===selected.mint) ? [selected,...popular] : popular
    markets.innerHTML = list.map(t=>'<button class="market" data-mint="'+t.mint+'" aria-pressed="'+(selected?.mint===t.mint)+
      '" title="'+esc(t.name)+' · '+price(t.price)+' · 1h">'+avatar(t)+'<span class="coin-id"><b>'+esc(t.symbol)+
      '</b>'+change(t.change)+'</span><span class="strip-price">'+price(t.price)+'</span></button>').join('')
    $('#nextMarkets').disabled = markets.scrollWidth <= markets.clientWidth
  }
  async function loadPopular() {
    if (busy || document.hidden) return
    busy = true
    try {
      popular = await InCentTokens.popular()
      if (!selected && popular.length) choose(popular[0])
      else strip()
    } catch {
      if (!selected) out('#plotStatus','Search for a token to begin.')
    } finally {busy=false}
  }
  markets.onclick = e => {
    const mint = e.target.closest('[data-mint]')?.dataset.mint
    const token = popular.find(t=>t.mint===mint)
    if (token) choose(token)
  }
  $('#nextMarkets').onclick = () => {
    const end = markets.scrollLeft + markets.clientWidth >= markets.scrollWidth - 4
    markets.scrollTo({left:end?0:markets.scrollLeft+markets.clientWidth,behavior:motion.matches?'instant':'smooth'})
  }
  new ResizeObserver(()=>$('#nextMarkets').disabled = markets.scrollWidth <= markets.clientWidth).observe(markets)

  function showResults(tokens, query) {
    displayed = tokens
    out('#searchStatus',!tokens.length?'No tokens found. Check the Solana mint address.':
      (query?'Check the mint before buying':'Popular on Solana')+' · Price / 1h')
    results.innerHTML = tokens.map((t,i)=>'<button data-i="'+i+'" title="'+t.mint+'">'+avatar(t)+
      '<span class="result-info"><span><bdi>'+esc(t.symbol)+'</bdi>'+(t.verified?'<small>Verified</small>':'')+' '+esc(t.name)+
      '</span><code>'+t.mint+'</code></span><span class="result-price">'+price(t.price)+change(t.change)+'</span></button>').join('')
    results.scrollTop = 0
  }
  function cancelSearch() {
    clearTimeout(timer)
    request?.abort()
    displayed = []
    results.replaceChildren()
  }
  function lookup() {
    cancelSearch()
    const q = search.value.trim()
    if (!q && popular.length) return showResults(popular,'')
    const {signal} = request = new AbortController()
    out('#searchStatus','Searching Solana…')
    timer = setTimeout(async()=>{
      try {
        const list = await InCentTokens.search(q,signal)
        if (!signal.aborted) showResults(list,q)
      } catch {
        if (!signal.aborted) out('#searchStatus','Search unavailable. Try again shortly.')
      }
    },q?280:0)
  }
  function openSearch(q='') {
    search.value = q
    picker.showModal()
    search.focus()
    lookup()
  }
  $('#findMarket').onclick = ()=>openSearch()
  document.addEventListener('searchNetwork',e=>openSearch(e.detail))
  document.addEventListener('tradeMint',async e=>{
    const mint = e.detail
    if (!InCentCA.isAddress(mint)) return
    openSearch(mint)
    clearTimeout(timer)
    const {signal} = request
    try {
      const found = await InCentTokens.search(mint,signal)
      if (signal.aborted || !picker.open) return
      const exact = found.find(t=>t.mint===mint)
      if (!exact) return showResults([],mint)
      picker.close()
      choose(exact)
    } catch {
      if (!signal.aborted) out('#searchStatus','Token unavailable. Try again shortly.')
    }
  })
  $('#tokenDialog .hide').onclick = ()=>picker.close()
  picker.addEventListener('close',cancelSearch)
  search.oninput = lookup
  picker.onkeydown = e => {
    if (e.key==='Enter' && e.target===search) {
      e.preventDefault()
      if (displayed.length===1) results.firstElementChild.click()
      else results.firstElementChild?.focus()
    } else if (e.key==='ArrowDown'||e.key==='ArrowUp') {
      e.preventDefault()
      const prev = e.target===search ? null : e.target.previousElementSibling
      const next = e.target===search ? results.firstElementChild : e.target.nextElementSibling
      if (e.key==='ArrowDown') next?.focus()
      else (prev||search).focus()
    }
  }
  results.onclick = e => {
    const t = displayed[e.target.closest('[data-i]')?.dataset.i]
    if (!t) return
    picker.close()
    choose(t)
    terminal.scrollIntoView({block:'nearest'})
  }

  function showStats() {
    const t = selected
    $('#pairInfo').innerHTML = avatar(t)+'<span class="coin-id"><b>'+esc(t.symbol)+'</b><span>'+price(t.price)+' '+change(t.change)+'</span></span>'
    out('#marketVolume',money(t.volume))
    out('#marketCap',money(t.marketCap))
    const button = markets.querySelector('[aria-pressed=true]')
    if (button) {
      button.querySelector('.change').outerHTML = change(t.change)
      button.querySelector('.strip-price').textContent = price(t.price)
    }
  }
  function choose(t) {
    if (!t || selected?.mint === t.mint) return
    feed?.stop()
    selected = {...t}
    strip()
    const active = markets.querySelector('[aria-pressed=true]')
    if (active) {
      const diff = active.getBoundingClientRect().left - markets.getBoundingClientRect().left
      if (diff < -1 || diff + active.offsetWidth > markets.clientWidth+1) markets.scrollLeft += diff
    }
    out('#orderSymbol',t.symbol)
    out('#viewMint',short(t.mint,4))
    $('#viewMint').title = t.mint
    showStats()
    tape.scrollTop = 0
    document.dispatchEvent(new CustomEvent('tradeToken',{detail:selected}))
    feed = InCentMarketData.start({
      token:selected, chart,...view,
      onStats(stats) {
        for (const [k,v] of Object.entries(stats)) if (Number.isFinite(v)) selected[k]=v
        showStats()
      },
      onTrades(trades,status) {
        rows=trades;empty=status
        renderTape()
      },
      onStatus(status) {out('#plotStatus',status);show('#plotStatus',!!status)}
    })
  }
  $('#pairInfo').onclick = $('#viewMint').onclick = ()=>{
    const t = selected
    if (!t) return
    $('#inside').innerHTML='<div class="micro">Solana · '+(t.verified?'Verified token':'Unverified token')+
      '</div><h2 id="coinTitle">'+esc(t.symbol)+'</h2><p>'+esc(t.name)+'</p>'+prop('Price',price(t.price))+prop('Change · 1h',pct(t.change))+
      prop('Market cap',money(t.marketCap))+prop('Mint',t.mint)+'<div class="links">'+safeLink('https://solscan.io/token/'+t.mint,'Solscan')+
      safeLink('https://dexscreener.com/solana/'+t.mint,'DEX Screener')+'</div><button class="cta" id="copyMint">Copy mint address</button>'
    $('#copyMint').onclick = async ()=>{
      try {await navigator.clipboard.writeText(t.mint);out('#copyMint','Copied')}
      catch {out('#copyMint','Select the mint above to copy')}
    }
    $('#detail').showModal()
  }

  const clock = new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
  function renderTape() {
    const filter = $('#feedFilter').value, mine = filter==='mine'
    const address=inCentWallet.address
    const list = mine ? history.filter(t=>t.mint===selected?.mint && t.owner===address) :
      rows.filter(t=>filter==='all'||filter===t.side)
    const pos = tape.scrollTop
    const anchor = [...tape.children].find(el=>el.offsetTop>=pos)
    const offset = anchor?.offsetTop
    const previous = tape.firstElementChild?.dataset.tx
    const labels = $('.tape-labels')
    labels.innerHTML = mine?'<span>My buys</span><span>Order (SOL)</span><span>Status</span>':'<span>Wallet</span><span>Size (USD)</span><span>Price</span>'
    $('.tape .signal').classList.toggle('idle',!list.length||mine)
    const noRows = mine ? address?'No In cent buys for this token in this browser.':'Connect to see your In cent buys.' : empty || 'No recent '+filter+'s.'
    tape.innerHTML = list.map(t=>{
      const up = t.side==='buy', cls = up?'gain':'loss'
      const personal = mine || t.wallet===address
      const last = mine?esc(t.state):price(t.price)
      const size = mine?esc(t.spent):money(t.usd)
      return '<a href="https://solscan.io/tx/'+t.signature+'" target="_blank" rel="noopener noreferrer" data-tx="'+t.signature+
        '" class="trade-grid trade'+(personal?' personal':'')+'" title="View on Solscan · '+esc(new Date(t.time).toLocaleString())+'">'+
        '<span class="trade-coin"><span class="move '+(mine?'':cls)+'">'+(mine?'↗':up?'↗':'↘')+'</span><span class="coin-id"><b>'+
        (mine?short(t.signature,4):short(t.wallet,4))+'</b><time>'+clock.format(t.time)+'</time></span></span>'+
        '<span class="'+(mine?'':cls)+'">'+size+'</span><span>'+last+'</span></a>'
    }).join('') || '<span class="empty-feed">'+esc(noRows)+'</span>'
    if (pos>8 && anchor?.dataset.tx) {
      const next=tape.querySelector('[data-tx="'+anchor.dataset.tx+'"]')
      tape.scrollTop=next ? pos+next.offsetTop-offset : pos
    } else if (!motion.matches && previous && list.length && previous!==list[0].signature) {
      tape.firstElementChild.classList.add('fresh')
    }
    out('#lastTrade',list.length ? mine?'Last · '+list[0].state : (list[0].side==='buy'?'Buy':'Sell')+' · '+money(list[0].usd) : 'View trades')
    show('#jumpLatest',tape.scrollTop>30)
  }
  tape.onscroll=()=>show('#jumpLatest',tape.scrollTop>30)
  $('#jumpLatest').onclick=()=>tape.scrollTop=0
  $('#feedFilter').onchange=()=>{tape.scrollTop=0;renderTape()}
  document.addEventListener('walletChange',renderTape)
  document.addEventListener('tradeHistory',e=>{history=e.detail;renderTape()})
  $('#tapeToggle').onclick=e=>{
    const button=e.currentTarget
    button.setAttribute('aria-expanded',button.getAttribute('aria-expanded')!=='true')
  }

  $('#timeframes').onclick=e=>{
    if (!e.target.dataset.seconds) return
    view.interval=Number(e.target.dataset.seconds)
    for (const b of all('#timeframes button')) b.setAttribute('aria-pressed', b===e.target)
    feed?.setView(view)
  }
  $('#markers').onclick=()=>{
    view.showBuys=!view.showBuys
    $('#markers').setAttribute('aria-pressed',view.showBuys)
    feed?.setView(view)
  }
  $('#chartMode').onclick=()=>{
    view.mode=view.mode==='candles'?'line':'candles'
    $('#chartMode').setAttribute('aria-pressed',view.mode==='candles')
    feed?.setView(view)
  }
  function expand(on) {
    terminal.classList.toggle('expanded',on)
    const button = $('#expandChart')
    button.setAttribute('aria-expanded',on)
    button.setAttribute('aria-label',on?'Collapse chart':'Expand chart')
    button.querySelector('use').setAttribute('href','assets/terminal-icons.svg#'+(on?'Minimize':'Maximize'))
    terminal.scrollIntoView({block:'nearest'})
  }
  $('#expandChart').onclick=()=>expand(!terminal.classList.contains('expanded'))
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !document.querySelector('dialog[open]') && terminal.classList.contains('expanded')) expand(false)
  })
  loadPopular()
  setInterval(loadPopular,60000)
  document.addEventListener('visibilitychange',()=>{if (!selected) loadPopular()})
})()
