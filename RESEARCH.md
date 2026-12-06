# NairaDrop — research notes (verified 6 Dec 2026, all from primary docs)

## 1. Attribution tag — ERC-8021, @celo/attribution-tags 0.7.0
- Source: https://docs.celo.org/build/agents/attribution-tags and
  https://github.com/celo-org/attribution-tags (sdk/README.md).
- Mechanism: the tag is a small suffix appended to a transaction's calldata.
  The EVM discards trailing bytes, so it never changes what a call does.
- Code `celo_3f280d78c303` is valid (17 chars, `[a-z0-9_]`, max 32).
- Implementation: `withAttribution("celo_3f280d78c303")` extends the viem
  wallet client once; EVERY `sendTransaction` / `writeContract` it makes
  carries the suffix — including plain value transfers and the ERC-8004
  registration call. So YES, the tag can and does go on the registration tx.
- Manual single-tx tagging: `toDataSuffix(code)`; verify with
  `verifyTx({ client, hash })` -> `{ codes: [...], schemaId: 0 }` or null.
- Offline round-trip verified by `npm run verify-tag`:
  suffix `0x63656c6f5f336632383064373863333033110080218021802180218021802180218021`
  decodes to `{ codes: ["celo_3f280d78c303"], schemaId: 0 }`.
- Layering rule: only add our own code. Never add a platform code (e.g.
  `minipay`) — that would falsely claim the tx ran inside that platform.

## 2. ERC-8004 registration (Celo mainnet)
- Source: https://docs.celo.org/build/agents/8004, EIP-8004.
- Identity Registry: 0x8004A169FB4a3325136EB29fA0ceB6D2e539a432
- Reputation Registry: 0x8004BAa17C55a88189AE136b182e5fdA19dE9b63
- `register(string agentURI) returns (uint256 agentId)` — mints the agent NFT,
  sets agentWallet to the sender. Agent ID must be read from the `Registered`
  event (`Registered(uint256 agentId, string agentURI, address owner)`), not
  from the simulated return value.
- agentURI may be a `data:application/json;base64,...` URI holding the
  registration file (registration-v1). Updatable later with setAgentURI().
- No protocol fee, gas only (docs: under $0.01 on Celo).

## 3. Textile FX v2 RFQ (keyless, wallet-only caller)
- Source: https://docs.textilecredit.com/api/v2/rfq,
  /api/v2/authentication, /guides/swap-from-a-script.
- API base: https://api.textilecredit.com/v2. Chain ID for Celo: 42220.
- `POST /v2/rfq/preview` — free estimate, no taker, no signature.
- `POST /v2/rfq/request` — firm quote. Body: chainId, sellToken, buyToken,
  sellAmount (exact-input, gross fee-inclusive cap), taker, takerProof.
  takerProof is an EIP-712 `TakerControl` v1 signature by the taker wallet:
  domain { name: "Textile Taker Control", version: "1", chainId },
  message { taker, chainId, nonce (32 random bytes), issuedAt (unix ms) }.
  First request only; covers the wallet + chain ~12h. Client timeout 75 s.
  The API also checks the wallet actually holds the sell token (proof of
  funds) — a firm request with 0 USDT in the wallet will fail that check.
- Quote response: rfqId, claimToken, quote { takerPays, buyAmount, feeAmount,
  rateRay, expiresAt, orderDeadline, reactor, spender, encodedOrder,
  signature, orders[] }, transactions { approval, swap }.
- Execute: approve takerPays of the sell token to quote.spender (clear a
  non-zero USDT allowance first), then broadcast `transactions.swap` from
  the taker. Always broadcast transactions.swap, never the top-level
  encodedOrder (first order only). Then POST /rfq/{id}/submit with
  X-Rfq-Claim: claimToken, then GET status.
- Attribution on the swap: Textile adds an ERC-8021 tag ONLY for partner API
  keys (includeAttribution + builderCodes). Keyless callers get NO tag from
  Textile (attributionSuffix is null). So our wallet client appends the tag
  to transactions.swap.data itself with toDataSuffix() — exactly one append
  (the docs warn never to append a second suffix; indexers read only the
  last tag). The approval tx is plain approve calldata from Textile, but ours
  goes through the tagged wallet client too, so it also carries the tag.
- MAINNET FLOOR: a firm request needs at least $1 of notional in the named
  token (default corridor floor; below that is a 400). The faucet USDT is
  0.10 — below the documented floor.

## 4. Price check (live preview, 6 Dec 2026, free, nothing moved)
- USDT -> cNGN, Celo mainnet, rate about 1460 cNGN per USDT:
  - sell 0.10 USDT (100000): status preview, buy 146,007,967 atomic cNGN
    (146.0 cNGN), fee 19, takerPays 100000.
  - sell 1.00 USDT (1000000): status preview, buy 1,460,066,533 atomic cNGN
    (1460.07 cNGN), fee 199, takerPays 1000000.
  - Maker liquidity available: availableSellAmount 26,585,200,312 atomic.
- The preview prices 0.10 USDT, but the docs warn a preview is not a promise
  and a size that previews fine can still come back no_quote — and the
  documented $1 floor applies to the FIRM request. Whether a firm request
  for 0.10 USDT works is UNTESTED (it also needs the wallet to hold the
  USDT first — proof of funds). Test it once the faucet USDT lands; if it
  400s on size, the swap needs ~$0.90 more USDT in the agent wallet.

## 5. Agent wallet state (verified on-chain via Forno, 6 Dec 2026)
- 0xA3B0755e148A43EA1Bc9aA0AD99be580Bbc6A062
- CELO: 0.25 exactly before registration (0x3782dace9d90000 wei — this is
  0.25 CELO, NOT 1.0 as first misread; correction recorded here 6 Dec 2026).
  The 0.25 is exactly the faucet amount, so the CELO faucet looks already
  claimed for this wallet (nonce was 0, funds arrived by receive). Eddie's
  "1 CELO" lives in her own wallet, not this agent wallet. Do not claim the
  CELO faucet twice blindly — the browser claim should report what happens.
- After registration: 0.1159 CELO (gas cost ~0.134 CELO, about $0.006 at
  $0.045/CELO — matches the docs' "under $0.01"). Nonce: 1.
- USDT: 0. cNGN: 0. Chain ID: 42220.

## 7. Registration VERIFIED (6 Dec 2026)
- Tx 0xc03859aee46e97e75b6cde153bac226f9fd2e61483fd639bd15cf19133162cfe,
  block 84664587, status success, gas used 662112.
- Agent ERC-8004 ID: 10293 (from the Registered event on the receipt).
- ownerOf(10293) = agent wallet; balanceOf(agent) = 1;
  getAgentWallet(10293) = agent wallet; tokenURI(10293) returns our
  data: URI registration file.
- Tag verified on the registration tx: verifyTx returns
  { codes: ["celo_3f280d78c303"], schemaId: 0 }; calldata ends with the
  ERC-8021 marker.
- NOTE: the first tokenURI read inside register.mjs reverted with
  ERC721NonexistentToken right after the receipt arrived — a transient
  read-after-write lag on the public Forno RPC, not a contract problem.
  The same call seconds later returns the URI. The script should retry
  reads instead of failing on the first attempt (known rough edge, not fixed).

## 6. Open items (not done by this build)
- Faucets: CELO PM2M4C (0.25) + USDT QXO4ND (0.10) at faucetdrops.io.
  Needs a browser + captcha — a browser agent must do it. Verify both
  balances on-chain afterwards.
- Firm-request floor test for 0.10 USDT (after the faucet USDT lands).
- Swap execution: needs faucet USDT confirmed + Eddie's explicit yes.
- Payout: payee UNCONFIRMED. Eddie sent "Princess" /
  0x170d24bd72c774807ede3716ccd43e8e98914fe2, which is her OWN wallet.
  Do not pay that address. Needs a freelancer friend's name + address.
- GitHub repo `nairadrop`: Eddie's step (token cannot create repos).
