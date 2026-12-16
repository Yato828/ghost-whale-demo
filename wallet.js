'use strict'

;(() => {
  const id = name => document.getElementById(name)
  const dialog = id('walletDialog'), message = id('walletMessage')
  const list = id('walletList'), account = id('walletAccount')
  const header = id('walletButton'), choose = id('chooseWallet'), disconnect = id('walletDisconnect')
  const sign = 'solana:signTransaction'
  const registered = new Set()
  const missing = 'Open In cent in your wallet browser or install a Solana wallet extension.'
  const solana = x => x.chains?.some(c => c.startsWith('solana:'))
  const shorten = address => address.slice(0, 4) + '…' + address.slice(-4)
  let session = null, unsubscribe, busy = false, attempt = 0

  // Prefer the Wallet Standard interface when an extension exposes both APIs.
  function wallets() {
    const injected = {
      Phantom: window.phantom?.solana || (window.solana?.isPhantom && window.solana),
      Solflare: window.solflare,
      Backpack: window.backpack?.solana || window.backpack || window.xnft?.solana
    }
    const items = new Map()
    for (const [name, provider] of Object.entries(injected)) {
      const available = provider?.connect && provider?.signTransaction
      items.set(name.toLowerCase(), {name, provider: available ? provider : null})
    }
    for (const provider of registered) {
      if (solana(provider) && provider.features['standard:connect'] && provider.features[sign]) {
        items.set(provider.name.toLowerCase(), {name: provider.name, provider, standard: true})
      }
    }
    return [...items.values()]
  }

  function render() {
    const address = session?.address
    header.textContent = address ? shorten(address) : 'Connect wallet'
    header.classList.toggle('connected', !!address)
    header.setAttribute('aria-label', address ? 'Manage wallet ' + address : 'Connect wallet')
    choose.textContent = address ? session.name + ' · ' + shorten(address) : 'Connect wallet'
    account.hidden = disconnect.hidden = !address
    disconnect.disabled = busy
    account.replaceChildren()
    if (address) {
      const label = document.createElement('span'), copy = document.createElement('button')
      label.textContent = address
      copy.type = 'button'
      copy.textContent = 'Copy address'
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(address); copy.textContent = 'Copied' }
        catch { message.textContent = 'Select the wallet address to copy it manually.' }
      }
      account.append(label, copy)
    }
    const options = wallets()
    if (!busy && (!message.textContent || message.textContent === missing)) {
      message.textContent = options.some(x => x.provider) ? '' : missing
    }
    list.replaceChildren(...options.map(option => {
      const current = option.provider === session?.provider
      const button = document.createElement('button')
      const name = document.createElement('span'), status = document.createElement('span')
      name.textContent = option.name
      status.textContent = current ? 'Connected' : option.provider ? 'Connect' : 'Not detected'
      button.type = 'button'
      button.disabled = busy || current || !option.provider
      button.onclick = () => connect(option)
      button.append(name, status)
      return button
    }))
  }

  function change(option, selected) {
    const previous = session
    const address = selected?.address || selected?.toString()
    if (previous && previous.provider === option?.provider && address === previous.address) {
      previous.selected = selected
      return
    }
    session = address ? {...option, selected, address} : null
    if (previous?.provider !== session?.provider) {
      unsubscribe?.()
      unsubscribe = null
    }
    if (session && previous?.provider !== session.provider) {
      const {provider, standard} = session
      const update = next => {
        if (session?.provider === provider) change(option, next)
      }
      if (standard) {
        unsubscribe = provider.features['standard:events']?.on('change', ({accounts}) => {
          if (accounts) update(accounts.find(solana))
        })
      } else {
        const onDisconnect = () => update(null)
        provider.on?.('accountChanged', update)
        provider.on?.('disconnect', onDisconnect)
        unsubscribe = () => {
          const off = provider.off || provider.removeListener
          off?.call(provider, 'accountChanged', update)
          off?.call(provider, 'disconnect', onDisconnect)
        }
      }
    }
    message.textContent = ''
    render()
    document.dispatchEvent(new Event('walletChange'))
  }

  async function connect(option) {
    if (busy) return
    const token = ++attempt
    const {provider, standard} = option
    busy = true
    message.textContent = 'Approve the connection in ' + option.name + '.'
    render()
    try {
      const result = standard ? await provider.features['standard:connect'].connect() : await provider.connect()
      if (token !== attempt) return
      const selected = standard ? result.accounts.find(solana) : provider.publicKey || result?.publicKey
      if (!selected) throw Error()
      change(option, selected)
      dialog.close()
    } catch (err) {
      if (token === attempt) message.textContent = err?.code === 4001
        ? 'Connection cancelled.' : 'Could not connect. Unlock the wallet and select a Solana account.'
    } finally {
      if (token === attempt) { busy = false; render() }
    }
  }

  disconnect.onclick = async () => {
    if (!session || busy) return
    const {provider, standard} = session
    busy = true
    change(null, null)
    try {
      if (standard) await provider.features['standard:disconnect']?.disconnect()
      else await provider.disconnect?.()
    } catch { message.textContent = 'Disconnected from In cent. Check permissions in your wallet.' }
    finally { busy = false; render() }
  }
  function open() {
    message.textContent = ''
    render()
    dialog.showModal()
  }
  header.onclick = choose.onclick = open
  id('walletDismiss').onclick = () => dialog.close()
  dialog.onclose = () => { attempt++; busy = false }

  const registry = Object.freeze({
    register(...providers) {
      const added = providers.filter(p => !registered.has(p))
      added.forEach(p => registered.add(p))
      if (dialog.open) render()
      return () => {
        added.forEach(p => registered.delete(p))
        if (added.includes(session?.provider)) change(null, null)
        else if (dialog.open) render()
      }
    }
  })
  window.addEventListener('wallet-standard:register-wallet', e => e.detail(registry))
  window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', {detail: registry}))

  async function signTransaction(tx, chain) {
    const current = session
    if (!current) throw Error('Connect a wallet first.')
    const {provider, standard, address, selected} = current
    const versioned = !!tx.message
    const payer = versioned ? tx.message.staticAccountKeys[0] : tx.feePayer
    if (payer?.toBase58() !== address) throw Error('Wallet changed. Review the transaction again.')
    const bytes = t => versioned ? t.message.serialize() : t.serializeMessage()
    const original = Uint8Array.from(bytes(tx))
    const serialize = t => t.serialize({requireAllSignatures: false, verifySignatures: false})
    const parse = raw => versioned ? tx.constructor.deserialize(raw) : tx.constructor.from(raw)
    let signed
    if (standard) {
      const feature = provider.features[sign]
      if (!selected.chains.includes(chain) || !feature.supportedTransactionVersions.includes(tx.version ?? 'legacy')) {
        throw Error('This wallet does not support the selected network or transaction version.')
      }
      const [result] = await feature.signTransaction({account: selected, chain, transaction: serialize(tx)})
      signed = parse(result.signedTransaction)
    } else {
      signed = parse(serialize(await provider.signTransaction(tx)))
    }
    const returned = bytes(signed)
    if (original.length !== returned.length || !original.every((b, i) => b === returned[i])) {
      throw Error('The wallet changed the transaction. Nothing was sent.')
    }
    const signature = versioned ? signed.signatures[0] : signed.signature
    const key = await crypto.subtle.importKey('raw', payer.toBytes(), 'Ed25519', false, ['verify'])
    if (!signature || !await crypto.subtle.verify('Ed25519', key, signature, original) || session !== current) {
      throw Error('Wallet or signature changed. Review the transaction again.')
    }
    return signed
  }
  window.inCentWallet = Object.freeze({
    get address() { return session?.address || '' },
    get name() { return session?.name || '' },
    open, signTransaction
  })
  render()
})()
