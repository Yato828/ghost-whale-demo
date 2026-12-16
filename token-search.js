'use strict'

;(() => {
  // Only mint addresses identify tokens. Symbols and names can be duplicated.
  const wrappedSOL = 'So11111111111111111111111111111111111111112'
  const featured = new Map([
    ['BONK',   'Bonk',                 5, 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'],
    ['WIF',    'dogwifhat',            6, 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm'],
    ['USDC',   'USD Coin',             6, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'],
    ['JUP',    'Jupiter',              6, 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'],
    ['PUMP',   'Pump',                 6, 'pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn'],
    ['PENGU',  'Pudgy Penguins',       6, '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv'],
    ['POPCAT', 'Popcat',               9, '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr'],
    ['RAY',    'Raydium',              6, '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R'],
    ['HNT',    'Helium Network Token', 8, 'hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux'],
    ['PYTH',   'Pyth Network',         6, 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3'],
    ['TRUMP',  'OFFICIAL TRUMP',       6, '6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN'],
    ['USDT',   'USDT',                 6, 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']
  ].map(([symbol, name, decimals, mint]) => [mint, { symbol, name, decimals }]))

  const tokenPrograms = new Set([
    'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
  ])
  const imageHosts = new Set(['static.datapi.jup.ag', 'img.jup.ag', 'cdn.dexscreener.com', 'raw.githubusercontent.com'])
  const dex = 'https://api.dexscreener.com'
  const cache = new Map()
  let jupiterCalls = []
  let retryAfter = 0
  function recentCalls(now) {
    jupiterCalls = jupiterCalls.filter(t => t > now - 10200)
    return jupiterCalls.length
  }
  // Limit search and swap traffic together. Prefer a DEX search over
  // exhausting the last two requests just before an order review.
  async function reserveBuild(signal) {
    for (;;) {
      checkAbort(signal)
      const now = Date.now()
      if (recentCalls(now) < 5) {
        jupiterCalls.push(now)
        return
      }
      await new Promise(resolve => setTimeout(resolve, jupiterCalls[0] + 10210 - now))
    }
  }

  function isAddress(value) {
    if (typeof value !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) return false
    if (window.InCentCA) return window.InCentCA.isAddress(value)
    let n = 0n
    for (const c of value) n = n * 58n + BigInt('123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c))
    return n > 0n && value.match(/^1*/)[0].length + Math.ceil(n.toString(2).length / 8) === 32
  }

  function icon(value) {
    if (typeof value !== 'string' || value.length > 2048) return ''
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && !url.username && !url.password && imageHosts.has(url.host) ? url.href : ''
    } catch { return '' }
  }

  function label(value, size) {
    return typeof value === 'string'
      ? value.replace(/[\p{Cc}\p{Cf}<>"']/gu, '').trim().slice(0, size)
      : ''
  }

  function number(value) {
    if (typeof value === 'string' && value.trim()) value = Number(value)
    return Number.isFinite(value) ? value : null
  }

  function decimals(value) {
    return Number.isInteger(value) && value >= 0 && value <= 255 ? value : null
  }

  function checkAbort(signal) {
    if (signal?.aborted) throw new DOMException('Search cancelled', 'AbortError')
  }

  async function request(url, signal, options = {}) {
    checkAbort(signal)
    const controller = new AbortController()
    const cancel = () => controller.abort()
    const timer = setTimeout(cancel, 4000)
    signal?.addEventListener('abort', cancel, { once: true })
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      if (!response.ok) throw Error(String(response.status))
      return await response.json()
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
    }
  }

  async function jupiter(query, signal) {
    // Keep headroom on the public API for the trading UI.
    const now = Date.now()
    if (now < retryAfter || recentCalls(now) >= 3) throw Error('Search rate limit')
    jupiterCalls.push(now)
    try {
      const rows = await request('https://api.jup.ag/tokens/v2/search?query=' + encodeURIComponent(query), signal)
      if (!Array.isArray(rows)) throw Error('Bad token list')
      return rows
    } catch (error) {
      if (error.message === '429') retryAfter = Date.now() + 15000
      throw error
    }
  }

  async function pools(query, exact, popular, signal) {
    const path = popular ? '/tokens/v1/solana/' + query
      : exact ? '/token-pairs/v1/solana/' + query
      : '/latest/dex/search?q=' + encodeURIComponent(query)
    const data = await request(dex + path, signal)
    const pairs = popular || exact ? data : data?.pairs
    if (!Array.isArray(pairs)) throw Error('Bad pool list')
    const best = new Map()
    for (const pair of pairs) {
      const mint = pair?.baseToken?.address
      if (pair?.chainId !== 'solana' || !isAddress(mint) || !isAddress(pair.pairAddress)) continue
      const current = best.get(mint)
      if (!current || number(pair.liquidity?.usd) > number(current.liquidity?.usd)) best.set(mint, pair)
    }
    return best
  }

  // RPC distinguishes an unindexed mint from a wallet, token account or pool.
  async function mintAccounts(mints, signal) {
    const data = await request('https://solana-rpc.publicnode.com', signal, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'getMultipleAccounts',
        params: [mints, { encoding: 'jsonParsed', commitment: 'confirmed' }]
      })
    })
    const accounts = data?.result?.value
    if (!Array.isArray(accounts) || accounts.length !== mints.length) throw Error('Invalid RPC response')
    const result = new Map()
    accounts.forEach((account, index) => {
      const parsed = account?.data?.parsed
      const info = parsed?.info
      if (!tokenPrograms.has(account?.owner) || parsed?.type !== 'mint' || info?.isInitialized !== true || decimals(info.decimals) === null) return
      const mint = mints[index]
      const metadata = info.extensions?.find(e => e.extension === 'tokenMetadata' && e.state?.mint === mint)?.state
      result.set(mint, { decimals: info.decimals, name: metadata?.name, symbol: metadata?.symbol })
    })
    return result
  }

  function normalize(mint, token, pair, account) {
    const known = featured.get(mint)
    const stats = token?.stats1h
    const buys = number(stats?.buyVolume)
    const sells = number(stats?.sellVolume)
    return {
      mint,
      symbol: known?.symbol || label(token?.symbol || account?.symbol || pair?.baseToken.symbol, 24).replace(/^\$/, '') || mint.slice(0, 6) + '…',
      name: known?.name || label(token?.name || account?.name || pair?.baseToken.name, 64) || 'Unlisted SPL token',
      icon: icon(token?.icon) || icon(pair?.info?.imageUrl),
      price: number(token?.usdPrice) ?? number(pair?.priceUsd),
      marketCap: number(token?.mcap) ?? number(pair?.marketCap),
      volume: buys !== null && sells !== null ? buys + sells : number(pair?.volume?.h1),
      change: number(stats?.priceChange) ?? number(pair?.priceChange?.h1),
      decimals: account?.decimals ?? known?.decimals ?? decimals(token?.decimals),
      verified: !!known || token?.isVerified === true,
      pool: pair?.pairAddress || '',
      liquidity: number(token?.liquidity) ?? number(pair?.liquidity?.usd)
    }
  }

  async function lookup(query, exact, popular, signal) {
    checkAbort(signal)
    const key = popular ? 'popular' : 'query.' + (exact ? query : query.toLowerCase())
    const saved = cache.get(key)
    if (saved?.expires > Date.now()) return saved.rows.map(row => ({ ...row }))
    const [jupResult, dexResult, rpcResult] = await Promise.allSettled([
      jupiter(query, signal), pools(query, exact, popular, signal), exact ? mintAccounts([query], signal) : null
    ])
    checkAbort(signal)
    const accounts = rpcResult.value
    if (exact && accounts && !accounts.has(query)) return []
    const pairs = dexResult.value || new Map()
    const tokens = new Map()
    for (const token of jupResult.value || []) {
      if (isAddress(token?.id)) tokens.set(token.id, token)
    }
    const search = query.toLowerCase()
    const mints = new Set()
    if (popular) {
      for (const mint of featured.keys()) mints.add(mint)
    } else if (exact) {
      if (accounts?.has(query) || featured.has(query) || tokens.has(query) || pairs.has(query)) mints.add(query)
    } else {
      for (const [mint, { symbol, name }] of featured) {
        if (symbol.toLowerCase() === search || name.toLowerCase() === search) mints.add(mint)
      }
      for (const mint of tokens.keys()) mints.add(mint)
      for (const mint of pairs.keys()) mints.add(mint)
    }
    mints.delete(wrappedSOL)
    if (!mints.size && !jupResult.value && !dexResult.value) throw Error('Token search unavailable. Try again shortly.')

    let rows = Array.from(mints, mint => normalize(mint, tokens.get(mint), pairs.get(mint), accounts?.get(mint)))
    if (!exact && !popular) {
      // DEX search can also return pairs matching the quote token.
      const match = row => [row.symbol.toLowerCase(), row.name.toLowerCase()]
      const rank = row => (match(row).includes(search) ? 4 : 0) + (featured.has(row.mint) ? 2 : row.verified ? 1 : 0)
      rows = rows.filter(row => match(row).some(label => label.includes(search)))
        .sort((a, b) => rank(b) - rank(a) || (b.liquidity ?? 0) - (a.liquidity ?? 0)).slice(0, 24)
      const missing = rows.filter(row => row.decimals === null).map(row => row.mint)
      if (missing.length) {
        const resolved = await mintAccounts(missing, signal).catch(() => null)
        checkAbort(signal)
        if (resolved) rows = rows.filter(row => {
          if (row.decimals === null) row.decimals = resolved.get(row.mint)?.decimals ?? null
          return row.decimals !== null
        })
      }
    }
    if (rows.length && (jupResult.value || dexResult.value)) {
      if (cache.size >= 32) cache.delete(cache.keys().next().value)
      cache.set(key, { expires: Date.now() + (popular ? 45000 : 15000), rows })
    }
    return rows.map(row => ({ ...row }))
  }

  function popular(signal) {
    return lookup(Array.from(featured.keys()).join(','), false, true, signal)
  }

  async function search(input, signal) {
    checkAbort(signal)
    const value = String(input ?? '').trim().replace(/^\$/, '').trim()
    if (!value) return popular(signal)
    const query = value.match(/^https?:\/\/(?:www\.)?pump\.fun\/coin\/([a-zA-Z0-9]+)(?:[/?#].*)?$/i)?.[1] || value
    if (/^w?sol$/i.test(query) || query === wrappedSOL || query.length > 64 || /[,/:]/.test(query)) return []
    const exact = /^[a-zA-Z0-9]{32,}$/.test(query)
    if (exact && !isAddress(query)) return []
    return lookup(query, exact, false, signal)
  }

  window.InCentTokens = Object.freeze({ search, popular, reserveBuild })
})()
