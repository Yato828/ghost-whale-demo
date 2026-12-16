'use strict'

;(() => {
  // Jupiter's public market feed indexes activity across Solana pools by mint.
  // Data from these endpoints is display-only. A swap needs its own fresh quote.
  const feed = 'https://datapi.jup.ag'
  const intervals = new Map([[60, '1_MINUTE'], [300, '5_MINUTE'], [900, '15_MINUTE'], [3600, '1_HOUR']])
  const address = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/
  const signature = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/
  const positive = n => Number.isFinite(n) && n > 0
  const bucket = (time, interval) => Math.floor(time / (interval * 1000)) * interval * 1000

  async function get(url, signal) {
    try {
      const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (response.ok) return await response.json()
    } catch {
      // Unavailable, timed out or superseded by a different market.
    }
    return null
  }

  // One in-flight request per feed. Cancel it on a token / interval change
  // and back off during outages. A hidden tab does not need to poll.
  function poll(delay, load, receive) {
    let timer, current, failures = 0
    const stop = () => {
      clearTimeout(timer)
      current?.abort()
      current = null
    }
    const refresh = async () => {
      stop()
      if (document.hidden) return
      const request = current = new AbortController()
      const timeout = setTimeout(() => request.abort(), 12000)
      const result = await load(request.signal)
      clearTimeout(timeout)
      if (current !== request) return
      failures = result == null ? Math.min(3, failures + 1) : 0
      timer = setTimeout(refresh, Math.min(120000, delay * 2 ** failures))
      receive(result)
    }
    return { refresh, stop }
  }

  function candles(data) {
    if (!Array.isArray(data?.candles)) return null
    const bars = new Map()
    for (const row of data.candles) {
      if (!row) continue
      const { time, open, high, low, close, volume } = row
      if (![time, open, high, low, close].every(positive) || time * 1000 > Date.now() + 60000 ||
          high < Math.max(open, close) || low > Math.min(open, close)) continue
      bars.set(time, { time: time * 1000, open, high, low, close, volume: positive(volume) ? volume : null })
    }
    return [...bars.values()].sort((a, b) => a.time - b.time)
  }

  function trades(data, mint) {
    if (!Array.isArray(data?.txs)) return null
    const rows = []
    for (const tx of data.txs) {
      if (tx?.asset !== mint || !['buy', 'sell'].includes(tx.type) ||
          !address.test(tx.traderAddress) || !signature.test(tx.txHash)) continue
      const time = Date.parse(tx.timestamp)
      if (![time, tx.amount, tx.usdVolume, tx.usdPrice].every(positive)) continue
      rows.push({
        time, side: tx.type, wallet: tx.traderAddress, signature: tx.txHash,
        usd: tx.usdVolume, amount: tx.amount, price: tx.usdPrice
      })
    }
    return rows.sort((a, b) => b.time - a.time)
  }

  async function stats(token, signal) {
    const data = await get(feed + '/v1/assets/search?query=' + token.mint, signal)
    const asset = Array.isArray(data) && data.find(t => t?.id === token.mint)
    if (positive(asset?.usdPrice)) {
      const hour = asset.stats1h
      const volume = (hour?.buyVolume ?? 0) + (hour?.sellVolume ?? 0)
      return {
        price: asset.usdPrice, marketCap: asset.mcap, change: hour?.priceChange,
        volume: hour && Number.isFinite(volume) ? volume : undefined
      }
    }
    if (signal.aborted) return null
    const pairs = await get('https://api.dexscreener.com/token-pairs/v1/solana/' + token.mint, signal)
    if (!Array.isArray(pairs)) return null
    const priced = pairs.filter(p => p?.baseToken?.address === token.mint && positive(Number(p.priceUsd)))
    const pair = priced.find(p => p.pairAddress === token.pool) ||
      priced.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0]
    return pair ? {
      price: Number(pair.priceUsd), marketCap: pair.marketCap,
      volume: pair.volume?.h1, change: pair.priceChange?.h1
    } : null
  }

  function observations(samples, interval) {
    // Only prices observed in this session, with no invented volume or trades.
    const bars = []
    for (const sample of samples) {
      const time = bucket(sample.time, interval)
      const price = sample.price
      const last = bars.at(-1)
      if (time === last?.time) {
        last.high = Math.max(last.high, price)
        last.low = Math.min(last.low, price)
        last.close = price
      } else {
        bars.push({ time, open: price, high: price, low: price, close: price, volume: null })
      }
    }
    return bars
  }

  function start({ token, chart, onStats, onTrades, onStatus, interval = 60, mode = 'candles', showBuys = true }) {
    const { mint, symbol } = token
    if (!intervals.has(interval)) interval = 60
    let history = [], tape = [], loading = true, stopped = false, stale = false
    const samples = []

    function draw(animate = false) {
      const bars = history.length || loading ? history : observations(samples, interval)
      const buyers = new Map()
      if (showBuys) {
        for (const { time, side, wallet } of tape) {
          if (side !== 'buy') continue
          const key = bucket(time, interval)
          if (!buyers.has(key)) buyers.set(key, wallet.slice(0, 4) + '…' + wallet.slice(-4))
        }
      }
      chart.update(bars.map(bar => ({ ...bar, buyer: buyers.get(bar.time) })), {
        symbol, interval, mode, showBuys, animate, live: true,
        notice: !history.length ? 'Session prices only' : stale ? 'Last available candles' : ''
      })
      onStatus(bars.length ? '' : loading ? 'Loading price history…' : 'Price history unavailable')
    }

    const priceFeed = poll(45000, signal => stats(token, signal), value => {
      if (!value) return
      samples.push({ time: Date.now(), price: value.price })
      if (samples.length > 360) samples.shift()
      onStats(value)
      if (!history.length && !loading) draw(true)
    })
    const chartFeed = poll(25000, async signal => {
      const url = feed + '/v2/charts/' + mint + '?interval=' + intervals.get(interval) +
        '&to=' + Date.now() + '&candles=110'
      return candles(await get(url, signal))
    }, bars => {
      loading = false
      stale = !bars?.length
      if (!stale) history = bars
      draw(true)
    })
    const tradeFeed = poll(10000, async signal => trades(await get(feed + '/v1/txs/' + mint, signal), mint), rows => {
      tape = rows || []
      onTrades(tape, !rows ? 'Trade feed unavailable' : !tape.length ? 'No recent trades' : '')
      if (showBuys && history.length) draw()
    })

    const feeds = [chartFeed, tradeFeed, priceFeed]
    const refresh = () => feeds.forEach(source => source.refresh())
    draw()
    onTrades([], 'Loading trades…')
    if (address.test(mint)) {
      document.addEventListener('visibilitychange', refresh)
      refresh()
    } else {
      loading = false
      draw()
      onTrades([], 'Invalid token address')
    }
    return {
      stop() {
        stopped = true
        document.removeEventListener('visibilitychange', refresh)
        feeds.forEach(source => source.stop())
      },
      setView(view) {
        if (stopped || !address.test(mint)) return
        mode = view.mode ?? mode
        showBuys = view.showBuys ?? showBuys
        if (intervals.has(view.interval) && view.interval !== interval) {
          interval = view.interval
          history = []
          loading = true
          chartFeed.refresh()
        }
        draw()
      }
    }
  }

  window.InCentMarketData = { start }
})()
