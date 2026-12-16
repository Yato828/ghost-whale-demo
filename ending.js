'use strict'

;(() => {
  const coil = $('#coil')
  const ctx = coil.getContext('2d')
  const ink = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim()
  const still = () => paused || motion.matches
  const mix = (a, b, t) => a + (b - a) * t
  const ease = t => t * t * (3 - 2 * t)
  const tau = Math.PI * 2

  // Sample by arc length so the turns of the spring stay evenly spaced.
  function sample(path, steps) {
    const curve = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    curve.setAttribute('d', path)
    const length = curve.getTotalLength()
    return Array.from({length: steps + 1}, (_, i) => {
      const s = i / steps * length
      const p = curve.getPointAtLength(s)
      const a = curve.getPointAtLength(Math.max(0, s - 1))
      const b = curve.getPointAtLength(Math.min(length, s + 1))
      return { x: p.x, y: p.y, angle: Math.atan2(b.y - a.y, b.x - a.x) }
    })
  }
  const hook = sample('M68 109 C68 9 249 6 249 94 C249 155 155 141 155 204', 110)
  const tickMark = sample('M47 144 L102 209 Q119 231 139 211 L275 69', 110)
  let visible = false, frame = 0, last = 0, clock = 0
  let morph = 0, target = 0, pulse = 1, intro = 0

  function draw() {
    const t = ease(morph)
    const bounce = Math.sin(pulse * tau) * (1 - pulse)
    ctx.clearRect(0, 0, 320, 320)
    ctx.save()
    ctx.translate(160, 160)
    ctx.scale(.94, .94)
    ctx.rotate((t - 1) * -.14 + bounce * .15 + Math.sin(clock * .7) * .035)
    ctx.translate(-160, -160)
    ctx.strokeStyle = ink
    const small = coil.width < 380
    ctx.lineWidth = small ? 2.2 : 1.28
    for (let i = 0; i < hook.length; i += small ? 2 : 1) {
      const u = i / (hook.length - 1)
      const grow = ease(Math.max(0, Math.min(1, (intro - .67 * u) * 3.1)))
      if (!grow) continue
      const a = hook[i], b = tickMark[i]
      const wave = Math.sin(8 * u - 2.3 * clock)
      const theta = mix(a.angle, b.angle, t)
      const radius = grow * (31 + 3.2 * wave + 6 * bounce)
      const depth = .44 + .24 * Math.cos(10 * u - clock * 1.65)
      const x = mix(a.x, b.x, t) + 4 * wave * Math.cos(theta)
      const y = mix(a.y, b.y, t) + 9 * bounce * Math.cos(tau * u)
      ctx.beginPath()
      ctx.ellipse(x, y, depth * radius, radius, theta + .38 * wave, 0, tau)
      ctx.stroke()
    }
    // The separate dot rolls into the hook as the answer unfolds.
    const r = 32 * (1 - t) * ease(Math.max(0, (intro - .72) / .28))
    if (r > .1) {
      ctx.translate(155, 268 - t * 63 + 4 * Math.sin(clock * 2.3))
      for (let i = 0; i < 21; i += small ? 2 : 1) {
        ctx.beginPath()
        ctx.ellipse(0, 0, r * .44, r, i * Math.PI / 21 + clock * .32, 0, tau)
        ctx.stroke()
      }
    }
    ctx.restore()
  }
  function animate(now) {
    frame = 0
    const dt = Math.min(.05, (now - last) / 1000)
    last = now
    clock += dt
    intro = Math.min(1, intro + dt / .93)
    morph += Math.sign(target - morph) * Math.min(Math.abs(target - morph), dt / .58)
    pulse = Math.min(1, pulse + dt / .7)
    draw()
    frame = requestAnimationFrame(animate)
  }
  function sync() {
    cancelAnimationFrame(frame)
    if (!visible) return
    if (still()) {
      intro = pulse = 1
      morph = target
      draw()
    } else {
      last = performance.now()
      frame = requestAnimationFrame(animate)
    }
  }
  new ResizeObserver(() => {
    const size = Math.round(coil.clientWidth * Math.max(2, devicePixelRatio))
    if (!size) return
    coil.width = coil.height = size
    ctx.setTransform(size / 320, 0, 0, size / 320, 0, 0)
    sync()
  }).observe(coil)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    sync()
  }).observe(coil)
  document.addEventListener('motionChange', sync)

  // Keep native summary keyboard activation. Reverse in progress from the
  // rendered height, and keep the content available until the fold finishes.
  for (const row of all('.answers details')) {
    const summary = row.querySelector('summary')
    let animation
    summary.addEventListener('click', event => {
      event.preventDefault()
      const open = !row.open || row.classList.contains('closing')
      const start = row.getBoundingClientRect().height
      animation?.cancel()
      row.open = open || !still()
      row.classList.toggle('closing', !open && !still())
      target = Number(!!$('.answers details[open]:not(.closing)'))
      pulse = 0
      if (still()) return sync()
      const end = open ? row.getBoundingClientRect().height : summary.getBoundingClientRect().height + 1
      animation = row.animate({ height: [start + 'px', end + 'px'] },
        { duration: open ? 460 : 335, easing: 'cubic-bezier(.25,.75,.18,1)' })
      animation.onfinish = () => {
        row.open = open
        row.classList.remove('closing')
      }
    })
  }
})()

;(() => {
  // Engraved borders share a single print. Each band is a set of nested,
  // slightly phase-shifted curves, like the lines on a banknote.
  const [left, right] = all('.engraving')
  const ink = getComputedStyle(left).color
  let lastWidth = 0
  function engrave() {
    const width = left.clientWidth
    if (!width || Math.abs(width - lastWidth) < 80) return
    lastWidth = width
    const density = Math.min(1, Math.max(.38, width / 840))
    const size = Math.min(2600, Math.max(800, 2 * width))
    left.width = left.height = right.width = right.height = size
    const ctx = left.getContext('2d')
    ctx.translate(size / 2, size / 2)
    ctx.scale(size / 1000, size / 1000)
    ctx.strokeStyle = ink
    function band(radius, width, lobes, depth, offset, count, weight) {
      if (count > 5) count = Math.round(count * density)
      ctx.lineWidth = weight / density
      for (let i = 0; i < count; i++) {
        const u = i / (count - 1)
        const phase = offset * (u - .5)
        ctx.beginPath()
        for (let j = 0; j <= 960; j++) {
          const t = j / 960 * 2 * Math.PI
          const wave = lobes * t + phase
          const r = radius + width * u + depth * Math.cos(wave) + 10 * Math.sin(6 * t)
          ctx.lineTo(r * Math.cos(t), r * Math.sin(t))
        }
        ctx.closePath()
        ctx.stroke()
      }
    }
    band(362, 64, 12, 49, 3.6, 42, .87)
    band(362, 64, 12, 49, -3.6, 42, .87)
    band(319, 8, 12, 27, 0, 3, 1.35)
    band(207, 99, 24, 25, 5, 55, .95)
    band(210, 80, 24, 25, -4, 34, .9)
    band(165, 16, 12, 10, 0, 5, 1.6)
    band(56, 60, 12, 33, 5, 32, 1)
    right.getContext('2d').drawImage(left, 0, 0)
  }
  const appear = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return
    engrave()
    appear.disconnect()
    let resize
    new ResizeObserver(() => {
      clearTimeout(resize)
      resize = setTimeout(engrave, 160)
    }).observe(left)
    if (paused || motion.matches) return
    for (const el of [left, right]) {
      el.animate({transform:['rotate(-17deg)', 'rotate(0)']},
        {duration: 2100, easing: 'cubic-bezier(.22,.8,.26,1)'})
    }
  }, {rootMargin: '60px'})
  appear.observe($('.launch-slip'))

  // Code 39 narrow/wide bars for the ticker and its two guard characters.
  const patterns = [
    0x034,0x121,0x061,0x160,0x031,0x130,0x070,0x025,0x124,0x064,
    0x109,0x049,0x148,0x019,0x118,0x058,0x00d,0x10c,0x04c,0x01c,
    0x103,0x043,0x142,0x013,0x112,0x052,0x007,0x106,0x046,0x016,
    0x181,0x0c1,0x1c0,0x091,0x190,0x0d0,0x094
  ]
  const input = $('#startTicker')
  const barcode = $('.serial canvas')
  const pen = barcode.getContext('2d')
  function print() {
    const ticker = input.value.toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SLIP'
    $('.serial span').textContent = ticker
    const code = '*' + ticker + '*'
    const unit = barcode.width / (16 * code.length - 1)
    pen.clearRect(0, 0, barcode.width, barcode.height)
    pen.fillStyle = ink
    let x = 0
    for (const ch of code) {
      const pattern = patterns['0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ*'.indexOf(ch)]
      for (let i = 0; i < 9; i++) {
        const w = pattern & (256 >> i) ? 3 : 1
        if (i % 2 === 0) pen.fillRect(x * unit, 0, unit * w, barcode.height)
        x += w
      }
      x++
    }
  }
  input.addEventListener('input', print)
  print()
})()
