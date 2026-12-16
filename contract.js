'use strict'

;(() => {
  const file = new URL('contract.txt', document.currentScript.src)
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  // A Solana address encodes 32 bytes. Each initial "1" represents a zero byte.
  function isAddress(value) {
    if (typeof value !== 'string' || value.length < 32 || value.length > 44) return false
    let number = 0n
    for (const char of value) {
      const digit = alphabet.indexOf(char)
      if (digit < 0) return false
      number = number * 58n + BigInt(digit)
    }
    const zeros = value.match(/^1*/)[0].length
    return number !== 0n && zeros + Math.ceil(number.toString(2).length / 8) === 32
  }
  function short(value, size = 5) {
    return value === 'TBA' ? value : value.slice(0, size) + '…' + value.slice(-size)
  }
  async function read() {
    const url = new URL(file)
    url.searchParams.set('r', Math.floor(Date.now() / 30000))
    const response = await fetch(url, { cache:'no-store', credentials:'omit', redirect:'error' })
    if (!response.ok) throw Error('Не удалось загрузить адрес.')
    const value = (await response.text()).trim()
    if (value !== 'TBA' && !isAddress(value)) throw Error('Проверьте содержимое contract.txt на GitHub.')
    return value
  }
  window.InCentCA = Object.freeze({ read, short, isAddress })

  const badge = document.getElementById('contractBadge')
  if (!badge) return
  const label = badge.querySelector('.ca-value')
  const notice = document.getElementById('caNotice')
  const narrow = matchMedia('(max-width:680px)')
  const mini = matchMedia('(max-width:365px)')
  let address = 'TBA'
  let timer, loading = false
  function display() {
    clearTimeout(timer)
    const ready = isAddress(address)
    badge.classList.remove('copied')
    badge.disabled = !ready
    badge.title = ready ? address : 'Contract address not announced'
    badge.setAttribute('aria-label', ready ? 'Copy Solana contract address ' + address : badge.title)
    label.textContent = short(address, mini.matches ? 2 : narrow.matches ? 3 : 5)
    notice.textContent = ''
  }
  async function refresh() {
    if (loading || document.hidden) return
    loading = true
    try {
      const value = await read()
      if (address !== value) {
        address = value
        display()
      }
    } catch {
      // Do not offer a stale or malformed address for copying.
      address = 'TBA'
      display()
      badge.title = 'Contract address unavailable'
    } finally {
      loading = false
    }
  }
  badge.addEventListener('click', async () => {
    const value = address
    if (!isAddress(value)) return
    try {
      await navigator.clipboard.writeText(value)
      if (value !== address) return
      label.textContent = 'Copied'
      notice.textContent = 'Contract address copied'
      badge.classList.add('copied')
      clearTimeout(timer)
      timer = setTimeout(display, 1700)
    } catch {
      window.prompt('Copy the Solana contract address', value)
    }
  })
  display()
  refresh()
  narrow.addEventListener('change', display)
  mini.addEventListener('change', display)
  document.addEventListener('visibilitychange', refresh)
  setInterval(refresh, 60000)
})()
