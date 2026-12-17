'use strict'

// Current Mainnet capabilities. Keep the public notice and transaction summaries
// together. Update these facts when the corresponding on-chain operations change.
const inCentStatus = Object.freeze({
  title: 'Buyer rewards are estimates',
  rewards: 'Fee locks and buyer payouts are in development.',
  seller: 'In\u00a0cent doesn’t charge the 10% seller fee.',
  swap: 'Swaps don’t earn buyer rewards.',
  launch: 'No creator fees are locked, no rewards are paid and no In cent seller fee applies.'
})

for (const node of document.querySelectorAll('[data-product-status]')) {
  node.textContent = inCentStatus[node.dataset.productStatus] || ''
}
const productNotice = document.querySelector('.product-status')
if (productNotice) productNotice.hidden = !inCentStatus.title
