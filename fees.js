'use strict'

;(() => {
  const stage = $('#fees .fee-stage')
  const canvas = $('#feeCoins')
  const ctx = canvas.getContext('2d')
  const share = $('#feeShare')
  const receipt = $('.fee-paper')
  const radius = 84
  const thickness = 15
  const floor = 477
  const lanes = [
    {
      x: 168, ink: '#1028c6', rim: '#06158d', shine: '#c9e3ff',
      edge: ['#051995', '#3d6eff', '#9dbbff', '#2046f5', '#0a1ebe', '#1728bd', '#547aff', '#061895'],
      face: ['#668aff', '#3154ff', '#0c2be9', '#233aff'], logo: '#fbfdff'
    },
    {
      x: 472, ink: '#52678d', rim: '#44557a', shine: '#ffffff',
      edge: ['#626f93', '#b8c5de', '#fff', '#9caecf', '#57688c', '#8497b8', '#edf6ff', '#657296'],
      face: ['#fff', '#e9f0ff', '#bfceeb', '#f6faff'], logo: '#536891'
    }
  ]

  // Draw the rim in profile, then the stamped face in its own tilted plane.
  function disc(pen, lane, tilt, rotation) {
    const depth = thickness * Math.cos(tilt)
    const ry = radius * Math.sin(tilt)
    const edge = pen.createLinearGradient(-radius, 0, radius, 0)
    lane.edge.forEach((color, i) => edge.addColorStop(i / (lane.edge.length - 1), color))
    pen.fillStyle = edge
    pen.strokeStyle = lane.rim
    pen.lineWidth = 1.25
    pen.beginPath()
    pen.ellipse(0, 0, radius, ry, 0, 0, Math.PI)
    pen.ellipse(0, -depth, radius, ry, 0, Math.PI, 2 * Math.PI)
    pen.closePath()
    pen.fill()
    pen.stroke()
    pen.beginPath()
    for (let i = 1; i < 85; i++) {
      const angle = i * Math.PI / 85
      const x = radius * Math.cos(angle)
      const y = ry * Math.sin(angle)
      pen.moveTo(x, y - depth + 1)
      pen.lineTo(x, y - 1)
    }
    pen.lineWidth = .8
    pen.strokeStyle = lane.rim + 'ad'
    pen.stroke()
    pen.save()
    pen.translate(0, -depth)
    pen.scale(1, Math.sin(tilt))
    const face = pen.createLinearGradient(-48, -78, 41, 76)
    lane.face.forEach((color, i) => face.addColorStop(i / 3, color))
    pen.fillStyle = face
    function circle(r, color, stroke) {
      pen.beginPath()
      pen.arc(0, 0, r, 0, 2 * Math.PI)
      if (r === radius) pen.fill()
      pen.strokeStyle = color
      pen.lineWidth = stroke
      pen.stroke()
    }
    circle(radius, lane.rim, 1.6)
    circle(81, lane.shine, 2.3)
    circle(72, lane.ink, 1.8)
    circle(70, lane.shine, 1.2)
    pen.rotate(rotation)
    pen.beginPath()
    for (let i = 0; i < 90; i++) {
      const angle = i * Math.PI / 45
      const x = Math.cos(angle), y = Math.sin(angle)
      pen.moveTo(x * 75, y * 75)
      pen.lineTo(x * 79, y * 79)
    }
    pen.strokeStyle = lane.ink + 'b0'
    pen.lineWidth = 1.4
    pen.stroke()
    const logo = new Path2D()
    for (const y of [-38, -9, 20]) {
      const skew = y === -9 ? -14 : 14
      logo.moveTo(-36 + skew / 2, y)
      logo.lineTo(36 + skew / 2, y)
      logo.lineTo(36 - skew / 2, y + 18)
      logo.lineTo(-36 - skew / 2, y + 18)
      logo.closePath()
    }
    pen.fillStyle = lane.rim
    pen.translate(0, 5)
    pen.fill(logo)
    pen.translate(0, -5)
    pen.fillStyle = lane.logo
    pen.fill(logo)
    pen.restore()
  }

  // Cache the stationary layers. Only coins in flight change perspective.
  const tilt = .39
  for (const lane of lanes) {
    const layer = document.createElement('canvas')
    layer.width = 172 * 3
    layer.height = 84 * 3
    const pen = layer.getContext('2d')
    pen.scale(3, 3)
    pen.translate(86, 50)
    disc(pen, lane, tilt, 0)
    lane.layer = layer
  }

  const smooth = t => t * t * (3 - 2 * t)
  function track(lane, count) {
    const end = floor - count * thickness - 52
    const path = new Path2D()
    path.moveTo(320, 195)
    path.bezierCurveTo(320, 260, lane.x, 223, lane.x, end)
    ctx.save()
    ctx.strokeStyle = lane.ink
    ctx.globalAlpha = count ? .7 : .18
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.setLineDash([4, 7])
    ctx.stroke(path)
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(lane.x - 6, end - 6)
    ctx.lineTo(lane.x, end + 1)
    ctx.lineTo(lane.x + 6, end - 6)
    ctx.stroke()
    ctx.restore()
  }

  function stack(lane, count, bounce) {
    ctx.save()
    ctx.translate(lane.x, floor)
    ctx.save()
    ctx.scale(1, .33)
    const shadow = ctx.createRadialGradient(0, 14, 32, 0, 14, 123)
    shadow.addColorStop(0, lane.rim + (count ? '85' : '14'))
    shadow.addColorStop(1, lane.rim + '00')
    ctx.fillStyle = shadow
    ctx.fillRect(-124, -120, 248, 260)
    ctx.restore()
    for (let i = 0; i < Math.floor(count); i++) {
      const lift = i + 1 === count ? bounce : 0
      ctx.drawImage(lane.layer, -86, -50 - i * thickness - lift, 172, 84)
    }
    // A fractional SOL adds just that fraction of the reeded edge.
    const fraction = count % 1
    if (fraction > 0) {
      ctx.translate(0, -Math.floor(count) * thickness)
      ctx.beginPath()
      ctx.ellipse(0, 0, radius, radius * Math.sin(tilt), 0, 0, Math.PI)
      ctx.lineTo(-radius, -50)
      ctx.lineTo(radius, -50)
      ctx.clip()
      ctx.drawImage(lane.layer, -86, -50 + (1 - fraction) * thickness, 172, 84)
    }
    ctx.restore()
  }

  function drop(lane, level, progress) {
    const side = Math.sign(lane.x - 320)
    const across = smooth(Math.min(1, progress * 1.22))
    const x = 320 + (lane.x - 320) * across
    const destination = floor - level * thickness
    const y = 190 + (destination - 190) * (.46 * progress + .54 * progress ** 2)
    const swing = Math.sin(Math.PI * progress)
    const scale = .23 + .77 * smooth(progress)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(side * .28 * Math.sin(2 * Math.PI * progress))
    ctx.scale(scale, scale)
    disc(ctx, lane, tilt + .9 * swing, side * ((level % 3) + 2) * (progress - 1))
    ctx.restore()
  }

  // Sequence the two destinations proportionally so both stacks grow together.
  function sequence(percent) {
    const drops = []
    const amounts = [percent / 10, (100 - percent) / 10]
    amounts.forEach((amount, side) => {
      for (let i = 0; i < amount; i++) {
        drops.push({ side, level: i, portion: Math.min(1, amount - i), order: (i + .5) / amount })
      }
    })
    return drops.sort((a, b) => a.order - b.order)
  }

  let visible = false
  let frame = 0
  let started = false
  let elapsed = 0
  let previousTime
  let printing
  let drops = []
  let displayed = share.valueAsNumber
  const travel = 750
  const gap = 260
  const feedTime = 570
  const settleTime = 175

  function draw() {
    ctx.clearRect(0, 0, 640, 620)
    const amounts = [displayed / 10, (100 - displayed) / 10]
    const levels = drops.length ? [0, 0] : amounts
    const bounce = [0, 0]
    const inFlight = []
    drops.forEach((coin, i) => {
      const age = elapsed - feedTime - i * gap
      if (age < 0) return
      if (age < travel) {
        inFlight.push({ ...coin, progress: age / travel })
      } else {
        levels[coin.side] += coin.portion
        const landing = (age - travel) / settleTime
        if (landing < 1) bounce[coin.side] = 15 * landing * (1 - landing)
      }
    })
    lanes.forEach((lane, side) => {
      track(lane, amounts[side])
      stack(lane, levels[side], bounce[side])
    })
    inFlight.forEach(coin => drop(lanes[coin.side], coin.level, coin.progress))
  }

  function animate(time) {
    frame = 0
    const dt = Math.max(0, Math.min(60, time - previousTime))
    previousTime = time
    elapsed += dt
    if (elapsed >= feedTime + travel + (drops.length - 1) * gap + settleTime) drops = []
    const target = share.valueAsNumber
    displayed += (target - displayed) * (1 - Math.exp(-dt / 75))
    if (Math.abs(displayed - target) < .05) displayed = target
    draw()
    if (drops.length || displayed !== target) frame = requestAnimationFrame(animate)
  }

  function schedule() {
    if (!visible || document.hidden || paused || motion.matches) {
      cancelAnimationFrame(frame)
      frame = 0
      if (printing?.playState === 'running') printing.pause()
      return
    }
    if (printing?.playState === 'paused') printing.play()
    if (!frame && (drops.length || displayed !== share.valueAsNumber)) {
      previousTime = performance.now()
      frame = requestAnimationFrame(animate)
    }
  }

  function play() {
    if (paused || motion.matches) return
    started = true
    elapsed = 0
    displayed = share.valueAsNumber
    drops = sequence(displayed)
    printing?.cancel()
    printing = receipt.animate([
      { transform: 'translateY(-100%)' },
      { transform: 'translateY(-41%)', offset: .46 },
      { transform: 'translateY(-41%)', offset: .56 },
      { transform: 'translateY(0)' }
    ], { duration: 640, easing: 'cubic-bezier(.22,.58,.39,1)' })
    draw()
    schedule()
  }

  function updateSplit() {
    const percent = share.valueAsNumber
    const buyers = percent / 10 + ' SOL'
    const creator = (100 - percent) / 10 + ' SOL'
    out('#feePercent', percent + '%')
    out('#buyerTotal', buyers)
    out('#creatorTotal', creator)
    out('#splitSummary', 'Of 10 SOL in fees, ' + buyers + ' goes to the buyer pool and you keep ' + creator)
    share.setAttribute('aria-valuetext', percent + '%')
    share.style.setProperty('--fill', (percent - 1) / 99 * 100 + '%')
    if (drops.length || paused || motion.matches || !visible) displayed = percent
    drops = []
    printing?.cancel()
    printing = null
    if (displayed === percent) draw()
    schedule()
  }

  $('#fees a[href="#cashback"]').onclick = () => {
    $('#pool').value = share.valueAsNumber / 10
    calculate()
    issue($('#sample'))
  }
  share.oninput = () => {
    started = true
    updateSplit()
  }
  $('#replaySplit').onclick = play
  document.addEventListener('visibilitychange', schedule)
  document.addEventListener('motionChange', () => {
    if (paused || motion.matches) {
      started = false
      updateSplit()
    } else if (visible) play()
  })
  new IntersectionObserver(entries => {
    visible = entries.at(-1).intersectionRatio >= .2
    if (visible && !started && !paused && !motion.matches) play()
    else schedule()
  }, { threshold: .2 }).observe(stage)
  new ResizeObserver(() => {
    if (!canvas.clientWidth) return
    const scale = Math.min(3, Math.max(1.5, canvas.clientWidth * devicePixelRatio / 640))
    canvas.width = Math.round(640 * scale)
    canvas.height = Math.round(620 * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    draw()
  }).observe(canvas)
  updateSplit()
})()
