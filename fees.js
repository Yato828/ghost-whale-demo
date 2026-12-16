'use strict'

;(() => {
  const stage = $('.fee-stage')
  const share = $('#feeShare')
  const pieces = [...stage.querySelectorAll('.stub')]
  let played = false
  let animations = []
  stage.classList.toggle('folded', !paused && !motion.matches)

  function settle() {
    stage.classList.remove('folded')
    for (const animation of animations) animation.cancel()
    animations = []
  }

  function play() {
    if (paused || motion.matches) return
    played = true
    settle()
    // Feed the intact slip, pull the left edge apart, then let the two pieces settle.
    pieces.forEach((piece, i) => {
      const end = getComputedStyle(piece).transform
      const pull = i ? 'translate(3%, 5%) rotate(-5deg)' : 'translate(-2%, -5%) rotate(5deg)'
      const release = i ? 'translate(18%, 14%) rotate(9deg) rotateX(-14deg)' :
        'translate(-15%, -13%) rotate(-12deg) rotateX(14deg)'
      animations.push(piece.animate([
        { transform: 'none' },
        { transform: 'none', offset: .54 },
        { transform: pull, offset: .64, easing: 'cubic-bezier(.12,.68,.24,1)' },
        { transform: release, offset: .82, easing: 'ease-out' },
        { transform: end }
      ], { duration: 2250 }))
      animations.push(piece.querySelector('strong').animate([
        { clipPath: 'inset(0 0 100%)' }, { clipPath: 'inset(0 0 0)' }
      ], { delay: 510 + i * 260, duration: 310, fill: 'backwards' }))
    })
  }

  function updateSplit() {
    const percent = share.valueAsNumber
    const buyers = percent / 10 + ' SOL'
    const creator = (100 - percent) / 10 + ' SOL'
    stage.style.setProperty('--offset', (percent - 60) / 7 + '%')
    out('#feePercent', percent + '%')
    out('#buyerShare', percent + '%')
    out('#creatorShare', 100 - percent + '%')
    out('#buyerTotal', buyers)
    out('#creatorTotal', creator)
    out('#splitSummary', 'If you earned 10 SOL in creator fees, you’d lock ' + buyers + ' to pay buyers and keep ' + creator + '.')
    share.setAttribute('aria-valuetext', percent + '%')
    share.style.setProperty('--fill', (percent - 1) / 99 * 100 + '%')
  }

  share.oninput = () => {
    played = true
    settle()
    updateSplit()
  }
  $('#fees a[href="#cashback"]').onclick = () => {
    $('#pool').value = share.valueAsNumber / 10
    calculate()
    issue($('#sample'))
  }
  $('#replaySplit').onclick = play
  document.addEventListener('motionChange', () => {
    if (paused || motion.matches) settle()
  })
  new IntersectionObserver(entries => {
    if (!played && entries.at(-1).intersectionRatio >= .38) play()
  }, { threshold: .38 }).observe(stage)
  updateSplit()
})()
