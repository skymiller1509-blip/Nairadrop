// textile.mjs — Textile FX v2 RFQ API (keyless, wallet-only caller).
//
// Flow (docs: https://docs.textilecredit.com/api/v2/rfq):
//   1. POST /v2/rfq/preview — free estimate, no taker, no signature.
//   2. POST /v2/rfq/request — firm quote. Needs taker + takerProof (EIP-712
//      TakerControl v1 signature by the taker wallet; first request only,
//      covers the wallet + chain for ~12h). Client timeout 75 s.
//   3. Approve takerPays of the sell token to quote.spender.
//   4. Broadcast transactions.swap from the taker wallet. Always broadcast
//      transactions.swap (never the top-level encodedOrder — that is only
//      the first order of a possibly bundled quote).
//   5. POST /v2/rfq/{id}/submit with X-Rfq-Claim: claimToken, then GET status.
//
// Attribution: Textile only adds an ERC-8021 tag for partner API keys
// (includeAttribution + builderCodes). Keyless callers get NO tag from
// Textile (attributionSuffix is null), so our wallet client appends the tag
// itself to transactions.swap.data with toDataSuffix() before broadcasting.
// The docs warn never to append a second suffix — since Textile adds none
// for keyless callers, one append by us is exactly right.
//
// MAINNET FLOOR: a firm request needs at least $1 of notional in the named
// token (default corridor floor). 0.10 USDT is below it and will be refused.
import { randomBytes } from 'node:crypto'
import { toHex } from 'viem'
import { account, TEXTILE_API } from './client.mjs'

const CHAIN_ID = 42220 // Celo mainnet

async function api(path, { method = 'GET', body, claim } = {}) {
  const res = await fetch(`${TEXTILE_API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(claim ? { 'X-Rfq-Claim': claim } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(75_000),
  })
  const json = await res.json()
  if (!res.ok) {
    const { code, message, details } = json.error ?? {}
    throw Object.assign(new Error(message ?? `HTTP ${res.status}`), {
      status: res.status,
      code,
      reason: details?.reason,
      details,
    })
  }
  return json.data
}

// EIP-712 TakerControl v1 — proves the taker wallet is ours. Moves nothing.
export async function signTakerProof() {
  const nonce = toHex(randomBytes(32))
  const issuedAt = Date.now()
  const signature = await account.signTypedData({
    domain: { name: 'Textile Taker Control', version: '1', chainId: CHAIN_ID },
    types: {
      TakerControl: [
        { name: 'taker', type: 'address' },
        { name: 'chainId', type: 'uint256' },
        { name: 'nonce', type: 'bytes32' },
        { name: 'issuedAt', type: 'uint256' },
      ],
    },
    primaryType: 'TakerControl',
    message: {
      taker: account.address,
      chainId: BigInt(CHAIN_ID),
      nonce,
      issuedAt: BigInt(issuedAt),
    },
  })
  return { nonce, issuedAt, signature }
}

export function preview({ sellToken, buyToken, sellAmount }) {
  return api('/rfq/preview', {
    method: 'POST',
    body: { chainId: CHAIN_ID, sellToken, buyToken, sellAmount: sellAmount.toString() },
  })
}

export async function requestFirmQuote({ sellToken, buyToken, sellAmount }) {
  const body = {
    chainId: CHAIN_ID,
    sellToken,
    buyToken,
    sellAmount: sellAmount.toString(),
    taker: account.address,
  }
  // First try without a proof (a grant from an earlier proof may cover us).
  let res = await fetch(`${TEXTILE_API}/rfq/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(75_000),
  })
  if (res.status === 401) {
    const { error } = await res.clone().json()
    if (error?.details?.reason === 'proof_of_control_required') {
      res = await fetch(`${TEXTILE_API}/rfq/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, takerProof: await signTakerProof() }),
        signal: AbortSignal.timeout(75_000),
      })
    }
  }
  const json = await res.json()
  if (!res.ok) {
    const { code, message, details } = json.error ?? {}
    throw Object.assign(new Error(message ?? `HTTP ${res.status}`), {
      status: res.status,
      code,
      reason: details?.reason,
      details,
    })
  }
  return json.data
}

export async function submitQuote(rfqId, claimToken, txHash) {
  return api(`/rfq/${rfqId}/submit`, {
    method: 'POST',
    body: { txHash },
    claim: claimToken,
  })
}

export async function quoteStatus(rfqId, claimToken) {
  return api(`/rfq/${rfqId}`, { claim: claimToken })
}

export { CHAIN_ID }
