// payout.mjs — send cNGN from the agent wallet to one payee.
//
// DO NOT RUN without an explicit go-ahead AND a confirmed payee: this moves
// real funds to a real person. The payee must be a freelancer friend outside
// the team — never Eddie herself, never a team member.
//
// The transfer goes through the TAGGED wallet client, so the payout tx
// carries the attribution tag.
//
// Usage:
//   PAYEE_ADDRESS=0x... PAYEE_AMOUNT=1500000 node src/payout.mjs
//   (amount is in cNGN atomic units, 6 decimals: 1500000 = 1.5 cNGN)
//   Set EXECUTE_PAYOUT=yes to actually send. Without it, dry run only.
import { encodeFunctionData, erc20Abi } from 'viem'
import { verifyTx } from '@celo/attribution-tags'
import { account, publicClient, walletClient, TAG, CNGN } from './client.mjs'

const PAYEE = process.env.PAYEE_ADDRESS
const AMOUNT = BigInt(process.env.PAYEE_AMOUNT ?? '0')
const EXECUTE = process.env.EXECUTE_PAYOUT === 'yes'

async function main() {
  if (!PAYEE) throw new Error('PAYEE_ADDRESS is required')
  if (AMOUNT <= 0n) throw new Error('PAYEE_AMOUNT must be > 0 (cNGN atomic units, 6 decimals)')
  if (PAYEE.toLowerCase() === account.address.toLowerCase()) {
    throw new Error('Payee is the agent wallet itself — refusing')
  }
  console.log(`Payee: ${PAYEE} | amount: ${AMOUNT} cNGN units | execute=${EXECUTE}`)
  if (!EXECUTE) {
    console.log('Dry run only (EXECUTE_PAYOUT=yes not set). Nothing will be sent.')
    return
  }
  const balance = await publicClient.readContract({
    address: CNGN, abi: erc20Abi, functionName: 'balanceOf', args: [account.address],
  })
  console.log(`cNGN balance: ${balance}`)
  if (balance < AMOUNT) throw new Error(`Needs ${AMOUNT} cNGN; wallet has ${balance}`)
  const hash = await walletClient.writeContract({
    address: CNGN,
    abi: erc20Abi,
    functionName: 'transfer',
    args: [PAYEE, AMOUNT],
  })
  console.log(`Payout sent: ${hash}`)
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Payout tx reverted: ${hash}`)
  const tagCheck = await verifyTx({ client: publicClient, hash })
  console.log(`Tag on payout tx: ${JSON.stringify(tagCheck)}`)
  if (!tagCheck || !tagCheck.codes.includes(TAG)) {
    throw new Error('Attribution tag NOT found on the payout transaction')
  }
  console.log(`Verify: https://celoscan.io/tx/${hash}`)
}

main().catch((err) => {
  console.error(`FAILED: ${err.shortMessage ?? err.message}`)
  process.exit(1)
})
