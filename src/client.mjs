// client.mjs — shared Celo clients for NairaDrop.
//
// The attribution tag (ERC-8021, @celo/attribution-tags) is wired into the
// wallet client ONCE here, before any mainnet transaction is sent. Every
// sendTransaction / writeContract the client makes carries the tag as a
// calldata suffix. The EVM discards the trailing bytes, so it never changes
// what a call does — it only marks the transaction as ours to indexers.
//
// Docs: https://docs.celo.org/build/agents/attribution-tags
//        https://github.com/celo-org/attribution-tags
import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublicClient, createWalletClient, http } from 'viem'
import { celo } from 'viem/chains'
import { privateKeyToAccount } from 'viem/accounts'
import { withAttribution } from '@celo/attribution-tags'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Minimal .env loader (no dependency). Lines: KEY=value, # comments, no quotes needed.
export function loadEnv() {
  const envPath = resolve(__dirname, '..', '.env')
  if (!existsSync(envPath)) return
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2]
  }
}

loadEnv()

export const TAG = process.env.ATTRIBUTION_TAG ?? 'celo_3f280d78c303'
export const RPC_URL = process.env.CELO_RPC ?? 'https://forno.celo.org'
export const TEXTILE_API = process.env.TEXTILE_API ?? 'https://api.textilecredit.com/v2'

export const USDT = '0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e'
export const CNGN = '0xF6829D7393dAe24509eb1E52eE8e572e2E271a4f'
export const TEXTILE_REACTOR = '0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3'
export const IDENTITY_REGISTRY = '0x8004A169FB4a3325136EB29fA0ceB6D2e539a432'
export const REPUTATION_REGISTRY = '0x8004BAa17C55a88189AE136b182e5fdA19dE9b63'

function loadPrivateKey() {
  if (process.env.AGENT_PRIVATE_KEY) return process.env.AGENT_PRIVATE_KEY
  const keyFile = process.env.AGENT_KEY_FILE
    ? resolve(__dirname, '..', process.env.AGENT_KEY_FILE)
    : resolve(__dirname, '..', '..', 'keys', 'agent-key.json')
  const raw = JSON.parse(readFileSync(keyFile, 'utf8'))
  const entry = Array.isArray(raw.data) ? raw.data[0] : raw
  if (!entry?.private_key) throw new Error(`no private_key in key file ${keyFile}`)
  return entry.private_key
}

export const account = privateKeyToAccount(loadPrivateKey())

export const publicClient = createPublicClient({
  chain: celo,
  transport: http(RPC_URL),
})

// THE tagged wallet client. All agent transactions go through this object.
export const walletClient = createWalletClient({
  account,
  chain: celo,
  transport: http(RPC_URL),
}).extend(withAttribution(TAG))
