'use strict'

;(() => {
  const terminal = $('#terminal')
  const chart = new SlipChart($('#candles'))
  const marketList = $('#markets')
  const search = $('#marketSearch')
  const feed = $('#buys')
  const filter = $('#feedFilter')
  const size = $('#size')
  const receipt = $('#tradeSlip')
  const buys = []
  const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD',
    notation: 'compact', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const quantity = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 })
  let now = Date.now()
  const markets = demoCoins().map((coin, index) => new SlipMarket(coin, index, now))
  let current = markets[0]
  let interval = 5
  let mode = 'candles'
  let showBuys = true
  let running = !paused
  let visible = false
  let timer
  let lastPrint = now

  function avatar(coin) {
    const image = artwork(coin)
    return '<span class="avatar"><img alt="" class="' +
      (image.startsWith('data:') ? 'uploaded' : '') + '" src="' + esc(image) + '"></span>'
  }

  function setIcon(button, name, label) {
    button.querySelector('use').setAttribute('href', 'assets/terminal-icons.svg#' + name)
    button.setAttribute('aria-label', label)
    button.title = label
  }

  function sparkline(canvas, market) {
    const ctx = canvas.getContext('2d')
    const prices = market.spark
    const min = Math.min(...prices)
    const range = Math.max(.001, Math.max(...prices) - min)
    const color = market.change < 0 ? '#fa607d' : '#29d6a2'
    ctx.clearRect(0, 0, 120, 60)
    ctx.beginPath()
    prices.forEach((price, i) => {
      const y = 51 - (price - min) / range * 43
      ctx.lineTo(i * 120 / (prices.length - 1), y)
    })
    ctx.strokeStyle = color
    ctx.lineWidth = 2.7
    ctx.lineJoin = 'round'
    ctx.stroke()
    ctx.lineTo(120, 60)
    ctx.lineTo(0, 60)
    const fill = ctx.createLinearGradient(0, 0, 0, 60)
    fill.addColorStop(0, color + '23')
    fill.addColorStop(1, color + '00')
    ctx.fillStyle = fill
    ctx.fill()
  }

  function changeLabel(market) {
    return (market.change > 0 ? '+' : '') + market.change.toFixed(2) + '%'
  }

  function updateMarketRows() {
    for (const button of marketList.querySelectorAll('.market')) {
      const market = markets[button.dataset.index]
      button.setAttribute('aria-pressed', market === current)
      const change = button.querySelector('.change')
      change.className = 'change ' + (market.change < 0 ? 'loss' : 'gain')
      change.textContent = changeLabel(market)
      sparkline(button.querySelector('canvas'), market)
    }
  }

  function listMarkets() {
    const query = search.value.trim().toLowerCase().replace(/^\$/, '')
    marketList.innerHTML = markets.map(({ coin }, index) => {
      if (!(coin.symbol + ' ' + coin.name).toLowerCase().includes(query)) return ''
      return '<button class="market" data-index="' + index + '" title="' + esc(coin.name) + '">' +
        avatar(coin) + '<span class="coin-id"><b>' + esc(coin.symbol) +
        '</b><span class="change" title="1h change"></span></span>' +
        '<canvas width="120" height="60" aria-hidden="true"></canvas></button>'
    }).join('') || '<p class="empty-feed">No coins found</p>'
    updateMarketRows()
    updatePaging()
  }

  const nextMarkets = $('#nextMarkets')
  function updatePaging() {
    const limit = marketList.scrollWidth - marketList.clientWidth
    const atEnd = limit > 1 && marketList.scrollLeft >= limit - 2
    nextMarkets.disabled = limit <= 1
    nextMarkets.setAttribute('aria-label', atEnd ? 'First coins' : 'More coins')
    nextMarkets.querySelector('svg').style.transform = atEnd ? 'rotate(90deg)' : ''
  }
  nextMarkets.onclick = () => {
    const limit = marketList.scrollWidth - marketList.clientWidth
    const offset = marketList.scrollLeft >= limit - 2 ? 0 : marketList.scrollLeft + marketList.clientWidth
    marketList.scrollTo({left:offset, behavior:paused ? 'instant' : 'smooth'})
  }
  marketList.addEventListener('scroll', updatePaging, {passive:true})
  new ResizeObserver(updatePaging).observe(marketList)

  function draw(animate = false) {
    const bars = current.bars(interval)
    chart.update(bars, { symbol: current.coin.symbol, interval, animate, showBuys, mode })
    out('#marketCap', money.format(current.cap))
    out('#marketVolume', current.volume.toFixed(1) + ' SOL')
    out('#pairInfo .coin-id span', changeLabel(current))
    $('#pairInfo .coin-id').className = 'coin-id ' + (current.change < 0 ? 'loss' : 'gain')
  }

  function choose(market) {
    current = market
    const { coin } = market
    $('#pairInfo').innerHTML = avatar(coin) + '<span class="coin-id"><b>' + esc(coin.symbol) + '</b><span title="1h change"></span></span>'
    out('#marketRate', num(coin.rate) + '%')
    out('#marketLock', num(coin.share) + '%')
    $('.lock-strip').style.setProperty('--locked', coin.share + '%')
    out('#buyerPool', num(coin.share / 10) + ' SOL')
    out('#creatorPool', num((100 - coin.share) / 10) + ' SOL')
    out('#orderSymbol', coin.symbol)
    filter.querySelector('[value=pair]').textContent = coin.symbol
    if (filter.value === 'pair') resetFeed()
    updateMarketRows()
    draw()
    quote()
  }

  function toggleSearch(open) {
    search.hidden = !open
    $('#nextMarkets').hidden = open
    $('#findMarket').setAttribute('aria-expanded', open)
    if (open) {
      setIcon($('#findMarket'), 'X', 'Close search')
      search.focus()
    } else {
      setIcon($('#findMarket'), 'Search', 'Search coins')
      search.value = ''
      listMarkets()
      $('#findMarket').focus()
    }
  }

  $('#findMarket').onclick = () => toggleSearch(search.hidden)
  search.oninput = listMarkets
  search.onkeydown = e => {
    if (e.key === 'Escape') toggleSearch(false)
    if (e.key === 'Enter') marketList.querySelector('button')?.click()
  }
  function revealSelection() {
    const selected = marketList.querySelector('[aria-pressed=true]')
    if (!selected) return
    const box = selected.getBoundingClientRect()
    const view = marketList.getBoundingClientRect()
    if (box.top < view.top) marketList.scrollTop += box.top - view.top
    else if (box.bottom > view.bottom) marketList.scrollTop += box.bottom - view.bottom
    if (box.left < view.left) marketList.scrollLeft += box.left - view.left
    else if (box.right > view.right) marketList.scrollLeft += box.right - view.right
  }
  marketList.onclick = e => {
    const row = e.target.closest('.market')
    if (!row) return
    choose(markets[row.dataset.index])
    lastPrint = now
    document.dispatchEvent(new CustomEvent('previewMarket', {detail:current.coin}))
    if (!search.hidden) {
      toggleSearch(false)
      const selected = marketList.querySelector('[aria-pressed=true]')
      selected.focus({ preventScroll: true })
    }
    revealSelection()
  }
  document.addEventListener('selectMarket', ({detail}) => {
    const target = markets.find(item => item.coin === detail)
    if (!target) return
    lastPrint = now
    if (!search.hidden) toggleSearch(false)
    choose(target)
    revealSelection()
  })
  $('#pairInfo').onclick = () => openCoin(current.coin)
  $('#timeframes').onclick = e => {
    if (!e.target.dataset.seconds) return
    interval = Number(e.target.dataset.seconds)
    all('#timeframes button').forEach(button => button.setAttribute('aria-pressed', button === e.target))
    draw()
  }
  $('#markers').onclick = e => {
    showBuys = !showBuys
    e.currentTarget.setAttribute('aria-pressed', showBuys)
    draw()
  }
  $('#chartMode').onclick = e => {
    mode = mode === 'line' ? 'candles' : 'line'
    e.currentTarget.setAttribute('aria-pressed', mode === 'candles')
    draw()
  }

  function expandChart(expand) {
    terminal.classList.toggle('expanded', expand)
    const button = $('#expandChart')
    button.setAttribute('aria-expanded', expand)
    setIcon(button, expand ? 'Minimize' : 'Maximize', expand ? 'Restore terminal' : 'Expand chart')
    if (!$('#landing').hidden) terminal.scrollIntoView({ block: 'start' })
  }
  $('#expandChart').onclick = () => expandChart(!terminal.classList.contains('expanded'))
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !document.querySelector('dialog[open]') && terminal.classList.contains('expanded')) expandChart(false)
  })

  function quote() {
    const { rate, share } = current.coin
    const amount = size.valueAsNumber
    const reward = cashback(amount, rate, share / 10)
    const label = reward < amount * rate / 100 ? 'Locked fee limit' : 'Est. reward'
    $('#quote').innerHTML = size.validity.valid ? label + ' <b>+' + sol(reward) + '</b>' : '0.001 to 100 SOL'
    all('#presets button').forEach(button => button.setAttribute('aria-pressed', Number(button.textContent) === amount))
  }
  const lockToggle = $('#lockToggle')
  lockToggle.onclick = () => {
    const expanded = lockToggle.getAttribute('aria-expanded') === 'true'
    lockToggle.setAttribute('aria-expanded', String(!expanded))
  }
  size.oninput = quote
  $('#presets').onclick = e => {
    if (!e.target.matches('button')) return
    size.value = e.target.textContent
    quote()
  }

  function makeBuy(market, amount, time, personal = false) {
    const { coin } = market
    const part = () => Math.random().toString(36).slice(2, 5)
    return { coin, amount, time, mine: personal, wallet: personal ? 'You' : part() + '…' + part(),
      total: cashback(amount, coin.rate, coin.share / 10) }
  }
  function randomMarket() {
    return Math.random() < .24 ? current : markets[Math.floor(Math.random() * markets.length)]
  }
  function randomAmount() {
    return Math.round(3 + 480 * Math.random() ** 2.4) / 100
  }
  function matches(buy) {
    if (filter.value === 'pair') return current.coin === buy.coin
    if (filter.value === 'mine') return buy.mine
    return true
  }
  function age(time) {
    const seconds = Math.max(0, Math.floor((now - time) / 1000))
    if (seconds < 60) return seconds + 's'
    return seconds < 3600 ? Math.floor(seconds / 60) + 'm' : Math.floor(seconds / 3600) + 'h'
  }
  function tradeRow(buy, fresh = false) {
    const row = document.createElement('button')
    row.className = 'trade-grid trade' + (fresh ? ' fresh' : '') + (buy.mine ? ' personal' : '')
    row.title = 'Open purchase receipt'
    row.innerHTML = '<span class="trade-coin">' + avatar(buy.coin) + '<span class="coin-id"><b>' +
      esc(buy.coin.symbol) + '</b><span>' + esc(buy.wallet) + '</span></span></span><span>' +
      quantity.format(buy.amount) +
      '<time data-time="' + buy.time + '">' + age(buy.time) + '</time></span><span class="gain">+' +
      num(buy.total) + '</span>'
    row.onclick = () => showReceipt(buy)
    return row
  }

  // Keep the entire session browsable, rendering older receipts as they approach the viewport.
  let nextTrade = -1
  function moreRows() {
    const batch = document.createDocumentFragment()
    while (nextTrade >= 0 && batch.childElementCount < 24) {
      const buy = buys[nextTrade--]
      if (matches(buy)) batch.append(tradeRow(buy))
    }
    feed.append(batch)
  }
  // The compact phone view follows the same filter as the full tape.
  const tapeToggle = $('#tapeToggle')
  function previewTrade(buy) {
    out('#lastTrade', buy ? buy.coin.symbol + ' · ' + quantity.format(buy.amount) + ' SOL' : 'No buys yet')
  }
  tapeToggle.onclick = () => {
    const expand = tapeToggle.getAttribute('aria-expanded') !== 'true'
    tapeToggle.setAttribute('aria-expanded', String(expand))
    if (expand) updateAges()
  }
  function resetFeed() {
    previewTrade(buys.findLast(matches))
    feed.replaceChildren()
    nextTrade = buys.length - 1
    moreRows()
    if (!feed.childElementCount) feed.innerHTML = '<p class="empty-feed">Demo buys will appear here</p>'
    feed.scrollTop = 0
    show('#jumpLatest', false)
  }
  function updateAges() {
    const row = feed.firstElementChild
    if (!row?.offsetHeight) return
    const first = Math.floor(feed.scrollTop / row.offsetHeight)
    for (let i = first; i < first + 12 && i < feed.children.length; i++) {
      const time = feed.children[i].querySelector('time')
      if (time) time.textContent = age(Number(time.dataset.time))
    }
  }
  feed.onscroll = () => {
    show('#jumpLatest', feed.scrollTop > 20)
    if (nextTrade >= 0 && feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 70) moreRows()
    updateAges()
  }
  filter.onchange = resetFeed
  $('#jumpLatest').onclick = resetFeed

  function record(buy) {
    buys.push(buy)
    if (buy.mine) {
      resetFeed()
    } else if (matches(buy)) {
      previewTrade(buy)
      const reading = feed.scrollTop > 0 || feed.querySelector('button:focus-visible')
      const top = feed.scrollTop
      feed.querySelector('.empty-feed')?.remove()
      feed.prepend(tradeRow(buy, true))
      const height = feed.firstElementChild.offsetHeight
      if (reading) feed.scrollTop = top + height
      else if (height && !motion.matches && !paused) {
        for (const row of feed.querySelectorAll('.trade:nth-child(-n+10)')) {
          row.animate([{ transform: 'translateY(-' + height + 'px)' }, { transform: 'translateY(0)' }],
            { duration: 380, easing: 'cubic-bezier(.18,.78,.28,1)' })
        }
      }
      if (feed.childElementCount > 64 && !reading) resetFeed()
    }
    updateAges()
  }

  function printBuy(buy, automatic = false) {
    document.dispatchEvent(new CustomEvent('demoReceipt', { detail: { ...buy, automatic } }))
    lastPrint = now
  }

  function showReceipt(buy) {
    const { coin, time, wallet, amount, total } = buy
    out('#tradeTitle', '$' + coin.symbol)
    $('#tradeDetails').innerHTML = prop('Buyer', wallet) + prop('Time', new Date(time).toLocaleTimeString()) +
      prop('Purchase', sol(amount)) + prop('Creator fee lock', num(coin.share) + '%') +
      prop('Locked per 10 SOL in fees', sol(coin.share / 10)) + prop('Reward rate', num(coin.rate) + '%') +
      prop('Reward from locked fees', '+' + sol(total))
    $('#issueBuy').onclick = () => {
      receipt.close()
      choose(markets.find(market => market.coin === coin))
      $('#home').scrollIntoView({block:'start'})
      printBuy(buy)
    }
    receipt.showModal()
    schedule()
  }
  $('#tradeSlip .hide').onclick = () => receipt.close()

  let resetLabel
  $('#order').onsubmit = event => {
    event.preventDefault()
    const buy = makeBuy(current, size.valueAsNumber, now, true)
    current.tick(now, buy)
    record(buy)
    updateMarketRows()
    draw(!paused)
    printBuy(buy)
    const button = $('.demo-buy')
    setIcon(button, 'Check', 'Demo buy')
    out('.demo-buy span', 'Bought')
    clearTimeout(resetLabel)
    resetLabel = setTimeout(() => {
      setIcon(button, 'Printer', 'Demo buy')
      out('.demo-buy span', 'Demo buy')
    }, 1600)
  }

  // The chart, tape and printer follow one simulation clock, which stops off screen.
  function step() {
    now += 1500
    const market = randomMarket()
    const buy = makeBuy(market, randomAmount(), now)
    markets.forEach(item => item.tick(now, item === market ? buy : null))
    record(buy)
    updateMarketRows()
    draw(!motion.matches)
    if (market === current && now - lastPrint > 8500) printBuy(buy, true)
  }
  function schedule() {
    clearInterval(timer)
    terminal.classList.toggle('frozen', !running)
    setIcon($('#feedPause'), running ? 'Pause' : 'Play', running ? 'Pause terminal' : 'Play terminal')
    if (running && visible && !document.hidden && !receipt.open) timer = setInterval(step, 1500)
  }
  $('#feedPause').onclick = () => {
    if (paused) setMotionPaused(false)
    else {
      running = !running
      if (!running) draw()
      schedule()
    }
  }
  document.addEventListener('motionChange', () => {
    running = !paused
    draw()
    schedule()
  })
  document.addEventListener('visibilitychange', schedule)
  receipt.addEventListener('close', schedule)
  // Both views use the same demo trades, including the hero printer.
  const activeViews = new Set()
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) activeViews.add(entry.target)
      else activeViews.delete(entry.target)
    }
    visible = activeViews.size > 0
    schedule()
  })
  observer.observe($('#heroPress'))
  observer.observe(terminal)

  document.addEventListener('newCoin', event => {
    if (isPump(event.detail)) return
    const market = new SlipMarket(event.detail, markets.length, now)
    markets.unshift(market)
    search.value = ''
    marketList.scrollTop = marketList.scrollLeft = 0
    expandChart(false)
    listMarkets()
    choose(market)
  })
  for (let i = 48; i > 0; i--) {
    const market = i <= markets.length ? markets[i - 1] : randomMarket()
    buys.push(makeBuy(market, randomAmount(), now - 1500 * i))
  }
  listMarkets()
  choose(current)
  resetFeed()
  schedule()
})()
