'use strict'

;(() => {
  const coin = $('#questionCoin')
  const rows = all('.answers details')
  let active = rows[0]
  const follow = row => {
    active = row
    if (paused || motion.matches) return
    const box = row.querySelector('summary').getBoundingClientRect()
    const offset = box.top + box.height / 2 - $('.question-art').getBoundingClientRect().top
    coin.style.setProperty('--row', offset + 'px')
    coin.style.setProperty('--tilt', (-24 + rows.indexOf(row) * 21) + 'deg')
  }
  new ResizeObserver(() => follow(active)).observe($('.answers'))
  document.addEventListener('motionChange', () => follow(active))

  for (const row of rows) {
    const summary = row.querySelector('summary')
    let animation
    summary.addEventListener('pointerenter', () => follow(row))
    summary.addEventListener('focus', () => follow(row))
    summary.addEventListener('click', event => {
      event.preventDefault()
      const open = !row.open || row.classList.contains('closing')
      const start = row.getBoundingClientRect().height
      animation?.cancel()
      const still = paused || motion.matches
      row.open = open || !still
      row.classList.toggle('closing', !open && !still)
      if (still) return
      follow(row)
      coin.animate([{scale:1},{scale:1.16,offset:.33},{scale:1}],{duration:500,easing:'ease-out'})
      const end = open ? row.getBoundingClientRect().height : summary.getBoundingClientRect().height + 1
      animation = row.animate({ height:[start+'px',end+'px'] },
        {duration:open ? 460 : 310,easing:'cubic-bezier(.25,.75,.18,1)'})
      animation.onfinish = () => {
        row.open = open
        row.classList.remove('closing')
      }
    })
  }
})()
