// register.mjs — register the NairaDrop agent on ERC-8004 (Identity Registry).
//
// Calls register(string agentURI) on 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
// (Celo mainnet) from the agent wallet, through the TAGGED wallet client, so
// the registration transaction itself carries the attribution tag.
// The agent ID is read from the Registered event on the receipt — the value
// register() returns is only correct at simulation time.
//
// The agentURI is a data: URI holding the registration file (EIP-8004
// registration-v1). It can be updated later with setAgentURI() once the
// GitHub repo exists.
//
// Usage: npm run register
//   Prints the tx hash, the agent ID, and verifies the tag on-chain.
import { parseAbi, decodeEventLog } from 'viem'
import { verifyTx } from '@celo/attribution-tags'
import {
  account,
  publicClient,
  walletClient,
  TAG,
  IDENTITY_REGISTRY,
} from './client.mjs'

const IDENTITY_ABI = parseAbi([
  'function register(string agentURI) external returns (uint256 agentId)',
  'function tokenURI(uint256 agentId) external view returns (string)',
  'function getAgentWallet(uint256 agentId) external view returns (address)',
  'event Registered(uint256 indexed agentId, string agentURI, address indexed owner)',
])

const registrationFile = {
  type: 'https://eips.ethereum.org/EIPS/eip-8004#registration-v1',
  name: 'NairaDrop',
  description:
    "An agent that pays Nigerian freelancers in cNGN from a client's USDT, converting on Textile FX. Built on Celo mainnet for Agents Open for Business, Stablecoin Corridors track.",
  services: [
    { name: 'web', endpoint: 'https://github.com/skymiller1509-blip/nairadrop' },
    { name: 'wallet', endpoint: account.address },
  ],
  x402Support: false,
  active: true,
  registrations: [],
  supportedTrust: ['reputation'],
}

const agentURI =
  'data:application/json;base64,' +
  Buffer.from(JSON.stringify(registrationFile)).toString('base64')

async function main() {
  console.log(`Agent wallet: ${account.address}`)
  console.log(`Tag: ${TAG}`)

  // 1. Registry must exist, and the wallet must not already own an agent.
  const code = await publicClient.getCode({ address: IDENTITY_REGISTRY })
  if (!code || code === '0x') throw new Error('Identity Registry has no code at its address')
  const balance = await publicClient.getBalance({ address: account.address })
  const owned = await publicClient.readContract({
    address: IDENTITY_REGISTRY,
    abi: parseAbi(['function balanceOf(address owner) external view returns (uint256)']),
    functionName: 'balanceOf',
    args: [account.address],
  })
  console.log(`CELO balance: ${balance} wei | agents already owned: ${owned}`)
  if (owned > 0n) {
    console.log('Wallet already owns an agent NFT — refusing to register a second one.')
    process.exit(2)
  }

  // 2. Simulate first (no state change, catches a revert before any gas is spent).
  const { result: simulatedId } = await publicClient.simulateContract({
    account,
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_ABI,
    functionName: 'register',
    args: [agentURI],
  })
  console.log(`Simulation OK (simulated id ${simulatedId} — real id comes from the receipt event)`)

  // 3. Send the tagged registration transaction.
  const hash = await walletClient.writeContract({
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_ABI,
    functionName: 'register',
    args: [agentURI],
  })
  console.log(`Registration tx sent: ${hash}`)

  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  if (receipt.status !== 'success') throw new Error(`Registration tx reverted: ${hash}`)
  console.log(`Mined in block ${receipt.blockNumber}, gas used ${receipt.gasUsed}`)

  // 4. Agent ID from the Registered event (the only reliable source).
  let agentId = null
  for (const log of receipt.logs) {
    try {
      const decoded = decodeEventLog({ abi: IDENTITY_ABI, ...log })
      if (decoded.eventName === 'Registered') agentId = decoded.args.agentId
    } catch { /* not our event */ }
  }
  if (agentId === null) throw new Error('No Registered event found on the receipt')
  console.log(`Agent ERC-8004 ID: ${agentId}`)

  // 5. Verify the on-chain record and the tag.
  const onChainURI = await publicClient.readContract({
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_ABI,
    functionName: 'tokenURI',
    args: [agentId],
  })
  const onChainWallet = await publicClient.readContract({
    address: IDENTITY_REGISTRY,
    abi: IDENTITY_ABI,
    functionName: 'getAgentWallet',
    args: [agentId],
  })
  console.log(`tokenURI matches: ${onChainURI === agentURI}`)
  console.log(`agentWallet on-chain: ${onChainWallet}`)
  const tagCheck = await verifyTx({ client: publicClient, hash })
  console.log(`Tag on registration tx: ${JSON.stringify(tagCheck)}`)
  if (!tagCheck || !tagCheck.codes.includes(TAG)) {
    throw new Error('Attribution tag NOT found on the registration transaction')
  }
  console.log(`Verify: https://celoscan.io/tx/${hash}`)
  console.log(`8004scan: https://8004scan.org/agent/${agentId} (or search the Identity Registry)`)
}

main().catch((err) => {
  console.error(`FAILED: ${err.shortMessage ?? err.message}`)
  process.exit(1)
})
