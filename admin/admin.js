'use strict'

;(() => {
  const $ = id => document.getElementById(id)
  const {read, isAddress, short} = window.InCentCA
  const local = location.hostname === '127.0.0.1' && document.documentElement.dataset.publisher === 'local'
  let session = ''
  if (local) {
    session = new URLSearchParams(location.hash.slice(1)).get('session') || ''
    history.replaceState(null, '', location.pathname)
    try {
      if (session) sessionStorage.setItem('publisher', session)
      else session = sessionStorage.getItem('publisher') || ''
    } catch { /* The session also works in memory. */ }
  }

  let current, proposed
  const field = $('address')
  const publish = $('save')
  const github = $('github')
  const unset = $('unset')
  publish.hidden = !local
  github.hidden = local
  $('source').textContent = local
    ? 'Публикация с этого Mac через Git. Изменение увидят все посетители после обновления GitHub Pages.'
    : 'Для сохранения нужен доступ на запись в репозиторий Yato828/ghost-whale-demo. Подтверждение проходит на GitHub.'

  function notify(text = '', type = 'info') {
    $('status').hidden = !text
    $('status').dataset.type = type
    $('status').textContent = text
  }
  function value() { return unset.checked ? 'TBA' : field.value.trim() }
  function preview() {
    const next = value()
    const valid = unset.checked || isAddress(next)
    const invalid = !!next && !valid
    const displayed = next || current || 'TBA'
    $('preview').textContent = invalid ? '—' : short(displayed)
    $('copyIcon').hidden = !isAddress(displayed)
    field.disabled = unset.checked
    field.setAttribute('aria-invalid', String(invalid))
    $('validation').hidden = !invalid
    $('validation').textContent = invalid ? 'Проверьте адрес токена Solana. Укажите только адрес, без ссылки и пробелов.' : ''
    $('review').disabled = !valid || next === current || !current
  }
  function editing(active) {
    $('edit').hidden = !active
    $('confirmation').hidden = active
  }
  function showCurrent(address) {
    current = address
    $('current').textContent = address === 'TBA' ? 'TBA · Адрес ещё не опубликован' : address
    unset.disabled = address === 'TBA'
    if (unset.disabled) unset.checked = false
    $('fields').disabled = false
    preview()
  }
  async function readLatest() {
    if (!local) return read()
    const response = await fetch('/current', {
      headers:{Authorization:'Bearer ' + session}, redirect:'error', cache:'no-store'
    })
    const data = await response.json()
    if (!response.ok || !data.ok || !(isAddress(data.address) || data.address === 'TBA')) {
      throw Error(data.error || 'Не удалось загрузить адрес из GitHub.')
    }
    return data.address
  }
  async function load() {
    if (local && !session) {
      notify('Для новой сессии откройте In cent Admin.command на Mac.', 'error')
      return
    }
    $('refresh').disabled = true
    $('fields').disabled = true
    notify()
    try {
      showCurrent(await readLatest())
      editing(true)
    } catch (error) {
      notify(error.message || 'Не удалось прочитать contract.txt. Обновите страницу или проверьте файл в репозитории.', 'error')
    } finally {
      $('refresh').disabled = false
    }
  }
  $('refresh').onclick = load
  field.oninput = unset.onchange = () => { notify(); preview() }
  $('edit').onsubmit = event => {
    event.preventDefault()
    preview()
    if ($('review').disabled) return
    proposed = value()
    $('reviewTitle').textContent = proposed === 'TBA' ? 'Убрать адрес у всех посетителей?' : 'Сверьте адрес токена целиком'
    $('full').textContent = proposed
    $('explorer').hidden = proposed === 'TBA'
    $('explorer').href = 'https://explorer.solana.com/address/' + proposed
    $('instructions').textContent = local
      ? 'После подтверждения адрес в шапке обновится для всех посетителей. Транзакция и подключение кошелька не нужны.'
      : 'Нажмите кнопку ниже. В редакторе GitHub выделите всё содержимое contract.txt, вставьте скопированное значение и подтвердите Commit changes в ветку main.'
    editing(false)
    notify()
    $('back').focus()
  }
  $('back').onclick = () => { editing(true); notify(); (unset.checked ? unset : field).focus() }

  github.onclick = async () => {
    try {
      await navigator.clipboard.writeText(proposed)
      notify('Скопировано. После сохранения на GitHub вернитесь сюда и нажмите «Обновить».')
    } catch {
      notify('Скопируйте значение выше вручную и вставьте его в редакторе GitHub.', 'error')
    }
  }
  publish.onclick = async () => {
    if (!local || !session || (proposed !== 'TBA' && !isAddress(proposed))) return
    publish.disabled = $('back').disabled = $('refresh').disabled = true
    notify('Отправляем изменение в GitHub…')
    try {
      const result = await fetch('/publish', {
        method:'POST', redirect:'error', credentials:'omit', referrerPolicy:'same-origin',
        headers:{'Content-Type':'application/json',Authorization:'Bearer ' + session},
        body:JSON.stringify({address:proposed,previous:current})
      })
      const data = await result.json()
      if (!result.ok || !data.ok || data.address !== proposed) {
        if (result.status === 409 && (data.current === 'TBA' || isAddress(data.current))) {
          showCurrent(data.current)
          editing(true)
        }
        notify(data.error || 'Не удалось опубликовать изменение.', 'error')
        return
      }
      field.value = ''
      unset.checked = false
      showCurrent(data.address)
      editing(true)
      notify('Изменение сохранено в GitHub. Плашка обновится после публикации GitHub Pages.', 'success')
    } catch {
      notify('Нет ответа от локальной админки. Перед повтором сверьте текущий адрес.', 'error')
    } finally {
      publish.disabled = $('back').disabled = $('refresh').disabled = false
    }
  }
  load()
})()
