'use strict'

// A local simulation. Every timeframe uses the same price and volume stream.
class SlipMarket {
  constructor(coin, index, now) {
    this.coin = coin
    this.frames = [5, 15, 30, 60].map(seconds => ({
      seconds, bars: [], lastMarker: -Infinity
    }))
    let seed = 1
    for (const letter of coin.symbol) seed = Math.imul(seed, 31) + letter.charCodeAt(0)
    this.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }

    const cap = [84200, 156400, 37500, 218600, 65400, 28300][index] ?? 5000 + this.random() * 40000
    this.startCap = cap
    const growth = [0.463, -0.128, 0.187, 0.314, -0.086, 0.227][index] ?? this.random() * 0.45 - 0.15
    this.seedHistory(now, cap, growth, index === 0)
  }

  seedHistory(now, cap, growth, featured) {
    // Each pair is a number of 5s candles ago and a fraction of today's cap.
    // Guide the featured chart through a breakout, consolidation and retrace.
    const turns = featured ? [
      [100, .74], [86, .65], [78, .72], [72, .69], [64, .82], [58, .79],
      [53, .85], [45, .74], [39, .78], [35, .76], [27, .93], [23, .89],
      [20, .94], [13, .85], [8, .96], [5, .93], [2, 1.03], [1, .98]
    ] : []
    const targets = [[720, 1 / (1 + growth)], ...turns, [0, 1]]
    const wallets = ['5NM…mTs', '8yp…jGT', 'F3e…kK9', '9ZA…3vR', 'BuL…Er8']
    let left = 1260
    let open = cap / (1 + growth)
    for (const [age, fraction] of targets) {
      while (left > age) {
        const steps = left - age
        const noise = steps === 1 ? 0 : (this.random() - .5) * .044 * open
        const close = open + (cap * fraction - open) / steps + noise
        const volume = .06 + 1.7 * this.random() ** 3 + 26 * Math.abs(close / open - 1)
        left--
        this.record(now - left * 5000, open, close, volume, {
          wallet: wallets[left % wallets.length]
        })
        open = close
      }
    }
  }

  record(time, open, close, volume, buy) {
    const high = Math.max(open, close) + open * this.random() * .012
    const low = Math.min(open, close) - open * this.random() * .012
    for (const frame of this.frames) {
      const duration = frame.seconds * 1000
      const start = Math.floor(time / duration) * duration
      const bars = frame.bars
      let bar = bars.at(-1)
      if (bar?.time !== start) {
        bar = { time: start, open, high, low, close, volume }
        bars.push(bar)
        if (bars.length > 120) bars.shift()
      } else {
        bar.high = Math.max(bar.high, high)
        bar.low = Math.min(bar.low, low)
        bar.close = close
        bar.volume += volume
      }
      if (buy && (buy.mine || start - frame.lastMarker >= duration * 19)) {
        bar.buyer = buy.wallet
        frame.lastMarker = start
      }
    }
  }

  tick(time, buy) {
    // Let idle ticks drift toward the original range during long demos.
    const drift = .006 * Math.log(this.startCap / this.cap)
    const move = buy ? Math.min(.026, .007 * Math.sqrt(buy.amount)) : (this.random() - .58) * .017 + drift
    const close = this.cap * (1 + move)
    this.record(time, this.cap, close, buy?.amount ?? this.random() * .24, buy)
  }

  bars(seconds) {
    return this.frames.find(frame => frame.seconds === seconds).bars.slice(-105)
  }

  get cap() {
    return this.frames[0].bars.at(-1).close
  }

  // The most recent 120 half-minute bars form the rolling hourly summary.
  get hour() {
    return this.frames.find(frame => frame.seconds === 30).bars
  }

  get change() {
    return (this.cap / this.hour[0].open - 1) * 100
  }

  get volume() {
    return this.hour.reduce((total, bar) => total + bar.volume, 0)
  }

  get spark() {
    return this.hour.filter((_, i) => i % 3 === 2).map(bar => bar.close)
  }
}
