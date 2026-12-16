'use strict'

class InCentChart {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.blue = '#638aff'
    this.up = '#29d6a2'
    this.down = '#fa607d'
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

  update(bars, { symbol, interval, animate, showBuys, mode = 'candles', live = false, notice = '' }) {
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
    this.live = live
    this.notice = notice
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
    const compact = h <= 225
    const axis = mobile ? 10 : 11
    const right = w - (this.live ? (mobile ? 75 : 86) : (mobile ? 61 : 74))
    const top = compact ? 12 : 16
    const floor = h - (compact ? 22 : 24)
    const volumeHeight = Math.round(h * (compact ? .10 : .13))
    const markerGap = compact ? (this.showBuys ? 22 : 8) : 26
    const bottom = floor - volumeHeight - markerGap
    const gutter = mobile ? 16 : 28
    const slots = Math.min(94, Math.max(1, Math.round((right - gutter) / (mobile ? 6.3 : 7.8))))
    const step = (right - gutter) / slots
    const width = Math.max(3, 2 * Math.floor(step * .34) + 1)
    const elapsed = transition ? performance.now() - transition.start : 640
    const remaining = Math.max(0, 1 - elapsed / 430) ** 3
    const slide = (transition?.shift || 0) * remaining
    const bars = this.bars.slice(-slots - Math.ceil(slide))
    const last = { ...bars.at(-1) }
    if (transition) last.close += (transition.from - last.close) * remaining
    bars[bars.length - 1] = last

    // Ease both axes when a former high or low leaves the window.
    const visible = bars.slice(-slots)
    const blend = (key, value) => value + ((transition?.limits?.[key] ?? value) - value) * remaining
    const peak = blend('high', Math.max(...visible.map(bar => bar.high)))
    const low = blend('low', Math.min(...visible.map(bar => bar.low)))
    const maxVol = blend('volume', Math.max(...visible.map(bar => bar.volume), 0.001))
    this.limits = { high: peak, low, volume: maxVol }
    // Micro-priced tokens often trade entirely below one thousandth of a dollar.
    const range = Math.max(peak - low, peak * .003, this.live ? 1e-40 : .001)
    const high = peak + (range - (peak - low)) / 2
    const scale = (bottom - top) / range
    const x = i => Math.round(right - gutter - (bars.length - 1 - i - slide) * step) + 0.5
    const y = price => top + (high - price) * scale
    const unit = high >= 1e12 ? 1e12 : high >= 1e9 ? 1e9 : high >= 1e6 ? 1e6 : high >= 1e3 ? 1e3 : 1
    const suffix = { 1: '', 1e3: 'K', 1e6: 'M', 1e9: 'B', 1e12: 'T' }[unit]
    const precision = range < unit * .02 ? 4 : range < unit ? 3 : range < unit * 10 ? 2 : 1
    const cap = price => {
      if (!this.live) return '$' + Number((price / unit).toFixed(precision)) + suffix
      if (price < 1e-8 || price >= 1e6) return '$' + price.toExponential(3)
      if (price < .001) return '$' + price.toFixed(3 - Math.floor(Math.log10(price)))
      return '$' + Number(price.toPrecision(6))
    }
    return { mobile, compact, axis, right, top, floor, volumeHeight, bottom, step, width, elapsed, bars,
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
    const date = new Date(bar.time)
    if (this.interval >= 3600) return (date.getMonth() + 1) + '/' + date.getDate() + ' ' + date.toTimeString().slice(0, 2) + 'h'
    return date.toTimeString().slice(0, this.interval >= 60 ? 5 : 8)
  }

  grid(layout, cursorX) {
    const { mobile, compact, right, floor, bottom, step, bars, last, high, scale, x, y, cap } = layout
    const ctx = this.ctx
    const w = this.canvas.clientWidth
    const grid = '#20242d'
    const label = '#8c97aa'
    const tick = this.live && high < .001 ? 10 ** (Math.floor(Math.log10(high)) - 3) : 0
    const rawStep = Math.max(tick, (compact ? (mobile ? 24 : 29) : mobile ? 33 : 42) / scale)
    const base = 10 ** Math.floor(Math.log10(rawStep))
    const unit = [1, 2, 2.5, 5, 10].find(n => n * base >= rawStep) * base
    const firstPrice = Math.floor((high + (compact ? 5 : 8) / scale) / unit) * unit
    const gridBottom = bottom + (compact ? 9 : 24)
    for (let rowIndex = 0; rowIndex < 100; rowIndex++) {
      const price = firstPrice - rowIndex * unit
      if (!(y(price) < gridBottom)) break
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
    let previous = -Infinity
    bars.forEach((bar, i) => {
      const cx = x(i)
      if (Math.floor(bar.time / (this.interval * 1000)) % spacing ||
          cx < 31 || cx > right - 25 || cx - previous < 68) return
      previous = cx
      this.line(cx, 0, cx, floor, grid)
      if (Math.abs(cursorX - cx) < 66) return
      ctx.fillStyle = label
      ctx.fillText(this.clock(bar), cx, floor + 13)
    })
    this.line(0, floor + 0.5, right, floor + 0.5, '#292e39')
  }

  volume({ bars, width, floor, maxVol, volumeHeight, x }) {
    const ctx = this.ctx
    bars.forEach((bar, i) => {
      if (!bar.volume) return
      const height = Math.max(1, Math.round(Math.min(1, bar.volume / maxVol) * volumeHeight))
      ctx.fillStyle = (bar.close >= bar.open ? this.up : this.down) + '68'
      ctx.fillRect(Math.round(x(i) - width / 2), floor - height, width, height)
    })
  }

  trace({ bars, mobile, floor, volumeHeight, x, y }) {
    const ctx = this.ctx
    const end = bars.length - 1
    const baseline = floor - volumeHeight
    const path = new Path2D()
    bars.forEach((bar, i) => path.lineTo(x(i), y(bar.close)))

    const area = new Path2D(path)
    area.lineTo(x(end), baseline)
    area.lineTo(x(0), baseline)
    area.closePath()
    const fill = ctx.createLinearGradient(0, 0, 0, baseline)
    fill.addColorStop(0, '#416cff60')
    fill.addColorStop(.66, '#395cf41e')
    fill.addColorStop(1, '#3159f300')
    ctx.fillStyle = fill
    ctx.fill(area)

    ctx.lineWidth = mobile ? 1.6 : 2
    ctx.lineJoin = 'round'
    ctx.strokeStyle = this.blue
    ctx.stroke(path)
    ctx.fillStyle = this.blue
    ctx.beginPath()
    ctx.arc(x(end), y(bars[end].close), 3.5, 0, Math.PI * 2)
    ctx.fill()
  }

  candles({ bars, width, scale, x, y }) {
    const ctx = this.ctx
    bars.forEach((bar, i) => {
      const cx = x(i)
      const ink = bar.close >= bar.open ? this.up : this.down
      const top = Math.round(y(Math.max(bar.open, bar.close)))
      const height = Math.max(2, Math.round(Math.abs(bar.open - bar.close) * scale))
      const left = Math.round(cx - width / 2)
      this.line(cx, Math.min(y(bar.high), top), cx, Math.max(y(bar.low), top + height), ink)
      ctx.fillStyle = ink
      ctx.fillRect(left, top, width, height)
    })
  }

  markers({ right, bars, x, y, compact }) {
    const ctx = this.ctx
    const anchor = bar => y(this.mode === 'candles' ? bar.low : bar.close)
    let nextMarker = Infinity
    let marked = 0
    const gap = Math.min(99, right / 4)
    const limit = compact && right < 350 ? 2 : 3
    for (let i = bars.length - 1; i >= 0 && marked < limit; i--) {
      const cx = x(i)
      if (!bars[i].buyer || cx < 12 || cx > right - 10 || nextMarker - cx < gap) continue
      const nearby = bars.slice(Math.max(0, i - 2), i + 3)
      const cy = Math.max(...nearby.map(anchor)) + (compact ? 13 : 17)
      this.line(cx, anchor(bars[i]) + 2, cx, cy, '#668cfe99')
      ctx.beginPath()
      ctx.arc(cx, cy, compact ? 7.5 : 8.5, 0, Math.PI * 2)
      ctx.fillStyle = '#192954'
      ctx.fill()
      ctx.strokeStyle = '#6c96ff'
      ctx.stroke()
      ctx.font = '600 10px Inter, sans-serif'
      ctx.fillStyle = '#c3d6ff'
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
    const { axis, right, floor, step, elapsed, bars, last, high, scale, bottom, x, y, cap } = layout
    const cursor = this.pointer
    const hovering = cursor && cursor.x <= right && cursor.y < floor
    const index = hovering ? Math.max(0, Math.min(bars.length - 1, Math.round((cursor.x - x(0)) / step))) : -1
    const cursorX = hovering ? Math.max(33, Math.min(right - 32, x(index))) : -100
    ctx.font = axis + 'px Mono, monospace'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'center'
    this.grid(layout, cursorX)
    const priceY = y(last.close)
    const accent = this.mode === 'candles' ? (last.close >= last.open ? this.up : this.down) : this.blue
    ctx.setLineDash([3, 3])
    this.line(0, priceY, right + 4, priceY, accent + '9c')
    ctx.setLineDash([])
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, right, floor)
    ctx.clip()
    this.volume(layout)
    if (this.mode === 'candles') this.candles(layout)
    else this.trace(layout)
    ctx.lineWidth = 1
    if (this.showBuys) this.markers(layout)
    ctx.restore()
    this.tag(cap(last.close), (w + right) / 2, priceY, accent, '#070b14', w - right - 4)
    if (transition && this.mode === 'line') {
      const progress = elapsed / 640
      ctx.beginPath()
      ctx.arc(x(bars.length - 1), priceY, 3 + progress * 9, 0, Math.PI * 2)
      ctx.globalAlpha = Math.max(0, 0.36 * (1 - progress))
      ctx.fillStyle = this.blue
      ctx.fill()
      ctx.globalAlpha = 1
    }
    if (!hovering) {
      if (this.notice) this.tag(this.notice, right / 2, 14, '#27334a', '#eef2ff', right - 12)
      return
    }
    const bar = bars[index]
    ctx.setLineDash([4, 4])
    this.line(x(index), 0, x(index), floor, '#8c97aabc')
    this.line(0, cursor.y, right, cursor.y, '#8c97aabc')
    ctx.setLineDash([])
    if (cursor.y >= 10 && cursor.y < bottom && Math.abs(priceY - cursor.y) > 21) {
      const price = high - (cursor.y - layout.top) / scale
      this.tag(cap(price), (w + right) / 2, cursor.y, '#38455e', '#fff', w - right - 4)
    }
    this.tag(this.clock(bar), cursorX, h - 11, '#38455e', '#fff', 65)
    const buyer = this.showBuys && bar.buyer ? '  ·  ' + bar.buyer : ''
    const volume = bar.volume == null ? '' : '  ·  ' + (this.live
      ? '$' + bar.volume.toLocaleString('en-US', { maximumFractionDigits: 2 })
      : bar.volume.toFixed(2) + ' SOL')
    const readout = cap(bar.close) + volume + buyer
    const tagY = cursor.y < (layout.compact ? floor / 2 : 55) ? floor - 14 : 14
    this.tag(readout, right / 2, tagY, '#27334a', '#eef2ff', right - 12)
  }
}
