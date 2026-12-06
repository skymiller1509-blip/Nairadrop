// swap.mjs — execute one Textile FX swap: USDT -> cNGN on Celo mainnet.
//
// DO NOT RUN without an explicit go-ahead: this moves real funds (the sell
// amount) and spends gas. Steps:
//   1. Check the wallet holds the sell amount + gas.
//   2. Request a firm quote (takerProof signed by the agent wallet).
//   3. Approve takerPays of USDT to quote.spender (clearing a non-zero
//      allowance first — USDT-style tokens refuse to change one).
//      The approval goes through the TAGGED wallet client.
//   4. Broadcast transactions.swap with the attribution tag appended to its
//      data (toDataSuffix). Textile adds no tag for keyless callers, so one
//      append by us is exactly right. Never append a second suffix.
//   5. Report the hash to Textile and print the status.
//
// Usage:
//   SWAP_SELL_AMOUNT=1000000 node src/swap.mjs   (1.00 USDT; default 0.10)
//   Set EXECUTE_SWAP=yes to actually send. Without it, this script only
//   previews and exits — a dry run that moves nothing.
import { encodeFunctionData, erc20Abi, concat } from 'viem'
import { toDataSuffix, verifyTx } from '@celo/attribution-tags'
import {
  account,
  publicClient,
  walletClient,
  TAG,
  USDT,
  CNGN,
} from './client.mjs'
import { requestFirmQuote, submitQuote, quoteStatus } from './textile.mjs'

const SELL_AMOUNT = BigInt(process.env.SWAP_SELL_AMOUNT ?? '100000') // 0.10 USDT default
const EXECUTE = process.env.EXECUTE_SWAP === 'yes'

async function send(tx) {
  const hash = await walletClient.sendTransaction({
    to: tx.to,
    data: tx.data,
    value: BigInt(tx.value ?? 0),
  })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Transaction ${hash} reverted`)
  return hash
}

async function main() {
  console.log(`Taker: ${account.address} | sell ${SELL_AMOUNT} USDT -> cNGN | execute=${EXECUTE}`)
  if (!EXECUTE) {
    console.log('Dry run only (EXECUTE_SWAP=yes not set). Nothing will be sent.')
    console.log('Run the preview instead: npm run preview')
    return
  }

  const [sellBalance, gasBalance] = await Promise.all([
    publicClient.readContract({ address: USDT, abi: erc20Abi, functionName: 'balanceOf', args: [account.address] }),
    publicClient.getBalance({ address: account.address }),
  ])
  console.log(`USDT balance: ${sellBalance} | CELO balance: ${gasBalance}`)
  if (sellBalance < SELL_AMOUNT || gasBalance === 0n) {
    throw new Error(`Needs ${SELL_AMOUNT} USDT and gas; wallet has ${sellBalance} USDT, ${gasBalance} CELO`)
  }

  const firm = await requestFirmQuote({ sellToken: USDT, buyToken: CNGN, sellAmount: SELL_AMOUNT })
  if (firm.status === 'no_quote') throw new Error(`No firm quote: ${firm.reason}`)
  const { rfqId, claimToken, quote, transactions } = firm
  console.log(`Firm quote ${rfqId}: pay ${quote.takerPays}, receive ${quote.buyAmount} cNGN, fee ${quote.feeAmount}`)
  console.log(`Rate: ${quote.rateRay} ray | expiresAt: ${quote.expiresAt}`)

  const allowance = await publicClient.readContract({
    address: USDT, abi: erc20Abi, functionName: 'allowance', args: [account.address, quote.spender],
  })
  if (allowance < BigInt(quote.takerPays)) {
    if (allowance > 0n) {
      await send({
        to: USDT,
        data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [quote.spender, 0n] }),
      })
      console.log('Cleared old allowance')
    }
    await send(transactions.approval)
    console.log('Approved')
  }

  if (Date.now() + 5_000 > Date.parse(quote.expiresAt)) {
    throw new Error('The quote ran out during the approval. Run this again for a fresh quote.')
  }

  // The tag goes on the swap data. toDataSuffix appends exactly one suffix.
  const taggedSwapData = concat([transactions.swap.data, toDataSuffix(TAG)])
  const txHash = await send({ ...transactions.swap, data: taggedSwapData })
  console.log(`Swapped: ${txHash}`)
  const tagCheck = await verifyTx({ client: publicClient, hash: txHash })
  console.log(`Tag on swap tx: ${JSON.stringify(tagCheck)}`)

  try {
    await submitQuote(rfqId, claimToken, txHash)
    console.log(`Textile status: ${JSON.stringify(await quoteStatus(rfqId, claimToken))}`)
  } catch (err) {
    console.log(`Swapped, but the report to Textile failed: ${err.message}`)
  }
  console.log(`Verify: https://celoscan.io/tx/${txHash}`)
}

main().catch((err) => {
  console.error(`FAILED: ${err.shortMessage ?? err.message}`)
  process.exit(1)
})
