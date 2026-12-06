// preview.mjs — free Textile price check for USDT -> cNGN on Celo mainnet.
//
// No signature, no funds, nothing moves. Prints the indicative price for a
// given size, or the exact reason there is none.
//
// Usage:
//   node src/preview.mjs            (0.10 USDT — the faucet amount)
//   SELL_AMOUNT=1000000 node src/preview.mjs   (1.00 USDT)
import { preview } from './textile.mjs'
import { USDT, CNGN } from './client.mjs'

const sellAmount = BigInt(process.env.SELL_AMOUNT ?? '100000') // 0.10 USDT, 6 decimals

const result = await preview({ sellToken: USDT, buyToken: CNGN, sellAmount })
console.log(JSON.stringify(result, null, 2))
