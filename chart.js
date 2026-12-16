'use strict'

class SlipChart {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.blue = getComputedStyle(canvas).getPropertyValue('--blue').trim() || '#102ff1'
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    this.bars = []
    this.resize = new ResizeObserver(() => this.draw())
    this.resize.observe(canvas)
    document.fonts.ready.then(() => this.draw())
    canvas.addEventListener('pointermove', event => {
      this.pointer = { x: event.offsetX, y: event.offsetY }
      this.draw()
    })
    const clear = () => {
      this.pointer = null
      this.draw()
    }
    canvas.addEventListener('pointerleave', clear)
    canvas.addEventListener('pointercancel', clear)
  }

  update(bars, { symbol, interval, animate, showBuys, mode = 'line' }) {
    cancelAnimationFrame(this.frame)
    const last = bars.at(-1)
    const sameMarket = symbol === this.symbol && interval === this.interval
    const changed = last && (last.time !== this.time || last.close !== this.close)
    this.transition = null
    if (animate && sameMarket && changed && this.time != null && !this.reducedMotion.matches) {
      const shift = last.time === this.time ? 0 : 1
      if (bars.at(-1 - shift)?.time === this.time) {
        this.transition = { start: performance.now(), from: this.close, shift, limits: this.limits }
        this.frame = requestAnimationFrame(this.tick)
      }
    }
    this.bars = bars
    this.mode = mode
    this.symbol = symbol
    this.showBuys = showBuys
    this.interval = interval
    this.time = last?.time
    this.close = last?.close
    this.draw()
  }

  tick = now => {
    if (now - this.transition.start > 640 || this.reducedMotion.matches) this.transition = null
    this.draw()
    if (this.transition) this.frame = requestAnimationFrame(this.tick)
  }

  layout(w, h) {
    const { transition } = this
    const mobile = w < 480
    const axis = mobile ? 10 : 12
    const right = w - (mobile ? 58 : 72)
    const floor = h - 24
    const volumeHeight = Math.round(h * 0.14)
    const bottom = floor - volumeHeight - 26
    const slots = Math.min(94, Math.round((right - 18) / (mobile ? 5.9 : 6.8)))
    const step = (right - 18) / Math.max(1, slots)
    const width = Math.max(2, Math.round(step * 0.71))
    const elapsed = transition ? performance.now() - transition.start : 640
    const remaining = Math.max(0, 1 - elapsed / 280) ** 3
    const slide = (transition?.shift || 0) * remaining
    const bars = this.bars.slice(-slots - Math.ceil(slide))
    const last = { ...bars.at(-1) }
    if (transition) last.close += (transition.from - last.close) * remaining
    bars[bars.length - 1] = last

    // Ease both axes when a former high or low leaves the window.
    const visible = bars.slice(-slots)
    const blend = (key, value) => value + ((transition?.limits?.[key] ?? value) - value) * remaining
    const high = blend('high', Math.max(...visible.map(bar => bar.high)))
    const low = blend('low', Math.min(...visible.map(bar => bar.low)))
    const maxVol = blend('volume', Math.max(...visible.map(bar => bar.volume), 0.001))
    this.limits = { high, low, volume: maxVol }
    const range = Math.max(high - low, high * 0.003, 0.001)
    const scale = (bottom - 16) / range
    const x = i => Math.round(right - 13 - (bars.length - 1 - i - slide) * step) + 0.5
    const y = price => 16 + (high - price) * scale
    const unit = high >= 1e9 ? 1e9 : high >= 1e6 ? 1e6 : high >= 1000 ? 1000 : 1
    const suffix = { 1: '', 1000: 'K', 1000000: 'M', 1000000000: 'B' }[unit]
    const precision = range < unit ? 3 : range < unit * 10 ? 2 : 1
    const cap = price => '$' + Number((price / unit).toFixed(precision)) + suffix
    return { mobile, axis, right, floor, volumeHeight, bottom, step, width, elapsed, bars,
      last, high, scale, maxVol, x, y, cap }
  }

  line(x1, y1, x2, y2, stroke) {
    const ctx = this.ctx
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.strokeStyle = stroke
    ctx.stroke()
  }

  tag(text, cx, cy, bg, ink, maxWidth) {
    const ctx = this.ctx
    const size = Math.min(maxWidth, ctx.measureText(text).width + 12)
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(cx - size / 2, cy - 10, size, 20, 3)
    ctx.fill()
    ctx.fillStyle = ink
    ctx.fillText(text, cx, cy, size - 8)
  }

  clock(bar) {
    return new Date(bar.time).toTimeString().slice(0, 8)
  }

  grid(layout, cursorX) {
    const { mobile, right, floor, bottom, step, bars, last, high, scale, x, y, cap } = layout
    const ctx = this.ctx
    const w = this.canvas.clientWidth
    const grid = '#d5dcea'
    const label = '#47516d'
    const rawStep = 43 / scale
    const base = 10 ** Math.floor(Math.log10(rawStep))
    const unit = [1, 2, 2.5, 5, 10].find(n => n * base >= rawStep) * base
    ctx.setLineDash([3, 5])
    for (let price = Math.floor((high + 8 / scale) / unit) * unit; y(price) < bottom + 24; price -= unit) {
      const row = Math.round(y(price)) + 0.5
      this.line(0, row, right, row, grid)
      if (Math.abs(row - y(last.close)) > 20 && price > 0) {
        ctx.fillStyle = label
        ctx.fillText(cap(price), (w + right) / 2, row, w - right - 8)
      }
    }

    // Snap grid lines to candle times so labels move with the market.
    const every = Math.ceil((mobile ? 77 : 91) / step)
    const spacing = [5, 10, 12, 15, 20, 30, 60].find(n => n >= every) || every
    bars.forEach((bar, i) => {
      const cx = x(i)
      if (Math.floor(bar.time / (this.interval * 1000)) % spacing || cx < 31 || cx > right - 10) return
      this.line(cx, 0, cx, floor, '#e0e5ef')
      if (Math.abs(cursorX - cx) < 66) return
      ctx.fillStyle = label
      ctx.fillText(this.clock(bar), cx, floor + 13)
    })
    ctx.setLineDash([])
    this.line(0, floor + 0.5, right, floor + 0.5, '#bdc7da')
  }

  volume({ bars, width, floor, maxVol, volumeHeight, x }) {
    const ctx = this.ctx
    bars.forEach((bar, i) => {
      const height = Math.max(1, Math.round(Math.min(1, bar.volume / maxVol) * volumeHeight))
      ctx.fillStyle = bar.close >= bar.open ? '#a8b7ec' : '#ccd3e3'
      ctx.fillRect(Math.round(x(i) - width / 2), floor - height, width, height)
    })
  }

  trace({ bars, mobile, right, floor, volumeHeight, x, y }) {
    const ctx = this.ctx
    const end = bars.length - 1
    const baseline = floor - volumeHeight
    const path = new Path2D()
    bars.forEach((bar, i) => path.lineTo(x(i), y(bar.close)))

    // Clip a single sheet of diagonal engraving to the price trace.
    const area = new Path2D(path)
    area.lineTo(x(end), baseline)
    area.lineTo(x(0), baseline)
    area.closePath()
    ctx.save()
    ctx.clip(area)
    const hatch = ctx.createLinearGradient(0, 0, 0, baseline)
    hatch.addColorStop(0, '#102ff15c')
    hatch.addColorStop(.75, '#102ff126')
    hatch.addColorStop(1, '#102ff100')
    ctx.strokeStyle = hatch
    ctx.lineWidth = .85
    ctx.beginPath()
    for (let i = 0; i < right + baseline; i += 5) {
      ctx.moveTo(i, 0)
      ctx.lineTo(i - baseline, baseline)
    }
    ctx.stroke()
    ctx.restore()

    ctx.lineWidth = mobile ? 1.9 : 2.3
    ctx.lineJoin = 'round'
    ctx.strokeStyle = this.blue
    ctx.stroke(path)
    ctx.fillStyle = this.blue
    ctx.beginPath()
    ctx.arc(x(end), y(bars[end].close), 4.5, 0, Math.PI * 2)
    ctx.fill()
  }

  candles({ bars, width, scale, x, y }) {
    const ctx = this.ctx
    bars.forEach((bar, i) => {
      const cx = x(i)
      const rising = bar.close >= bar.open
      const ink = rising ? this.blue : '#283961'
      const top = Math.round(y(Math.max(bar.open, bar.close)))
      const height = Math.max(2, Math.round(Math.abs(bar.open - bar.close) * scale))
      const left = Math.round(cx - width / 2)
      this.line(cx, Math.min(y(bar.high), top), cx, Math.max(y(bar.low), top + height), ink)
      ctx.fillStyle = rising ? ink : '#fcfcfc'
      ctx.fillRect(left, top, width, height)
      if (!rising) ctx.strokeRect(left + .5, top + .5, width - 1, height - 1)
    })
  }

  markers({ right, bars, x, y }) {
    const ctx = this.ctx
    const anchor = bar => y(this.mode === 'candles' ? bar.low : bar.close)
    let nextMarker = Infinity
    let marked = 0
    const gap = Math.min(99, right / 4)
    for (let i = bars.length - 1; i >= 0 && marked < 3; i--) {
      const cx = x(i)
      if (!bars[i].buyer || cx < 12 || cx > right - 10 || nextMarker - cx < gap) continue
      const nearby = bars.slice(Math.max(0, i - 2), i + 3)
      const cy = Math.max(...nearby.map(anchor)) + 17
      this.line(cx, anchor(bars[i]), cx, cy, '#7e8eef')
      ctx.beginPath()
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2)
      ctx.fillStyle = '#fff'
      ctx.fill()
      ctx.strokeStyle = this.blue
      ctx.stroke()
      ctx.font = '600 10px Inter, sans-serif'
      ctx.fillStyle = this.blue
      ctx.fillText('B', cx, cy + 0.5)
      nextMarker = cx
      marked++
    }
  }

  draw() {
    const { canvas, ctx, transition } = this
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (w < 100 || h < 100) return
    const dpr = window.devicePixelRatio || 1
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    if (!this.bars.length) return

    const layout = this.layout(w, h)
    const { axis, right, floor, step, elapsed, bars, last, x, y, cap } = layout
    const cursor = this.pointer
    const hovering = cursor && cursor.x <= right && cursor.y < floor
    const index = hovering ? Math.max(0, Math.min(bars.length - 1, Math.round((cursor.x - x(0)) / step))) : -1
    const cursorX = hovering ? Math.max(32, Math.min(right - 15, x(index))) : -100
    ctx.font = axis + 'px Mono, monospace'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    this.grid(layout, cursorX)
    const priceY = y(last.close)
    ctx.setLineDash([3, 4])
    this.line(0, priceY, right + 5, priceY, '#102ff180')
    ctx.setLineDash([])
    ctx.save()
    this.volume(layout)
    if (this.mode === 'candles') this.candles(layout)
    else this.trace(layout)
    ctx.lineWidth = 1
    if (this.showBuys) this.markers(layout)
    ctx.restore()
    this.tag(cap(last.close), (w + right) / 2, priceY, this.blue, '#fff', w - right - 4)
    if (transition) {
      const progress = elapsed / 640
      ctx.beginPath()
      ctx.arc(x(bars.length - 1), priceY, 3 + progress * 9, 0, Math.PI * 2)
      ctx.globalAlpha = Math.max(0, 0.36 * (1 - progress))
      ctx.fillStyle = this.blue
      ctx.fill()
      ctx.globalAlpha = 1
    }
    if (!hovering) return
    const bar = bars[index]
    ctx.setLineDash([4, 4])
    this.line(x(index), 0, x(index), floor, '#586b90')
    this.line(0, cursor.y, right, cursor.y, '#586b90')
    ctx.setLineDash([])
    this.tag(this.clock(bar), cursorX, h - 11, '#304667', '#fff', 65)
    const buyer = this.showBuys && bar.buyer ? '  ·  ' + bar.buyer : ''
    const readout = cap(bar.close) + '  ·  ' + bar.volume.toFixed(2) + ' SOL' + buyer
    this.tag(readout, right / 2, cursor.y < 55 ? floor - 14 : 14, '#304667', '#fff', right - 12)
  }
}
