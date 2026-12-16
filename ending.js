'use strict'

;(() => {
  for (const row of all('.answers details')) {
    const summary = row.querySelector('summary')
    let animation
    summary.addEventListener('click', event => {
      event.preventDefault()
      const open = !row.open || row.classList.contains('closing')
      const start = row.getBoundingClientRect().height
      animation?.cancel()
      const still = paused || motion.matches
      row.open = open || !still
      row.classList.toggle('closing', !open && !still)
      if (still) return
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
