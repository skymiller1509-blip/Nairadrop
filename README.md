# NairaDrop

An agent that pays Nigerian freelancers in cNGN from a client's USD₮, converting on Textile FX. Built on Celo mainnet for Agents Open for Business, Stablecoin Corridors track.

- Attribution tag: `celo_3f280d78c303`
- Agent ERC-8004 ID: 10293 (registered 6 Dec 2026, Celo mainnet)
- Agent wallet: 0xA3B0755e148A43EA1Bc9aA0AD99be580Bbc6A062

## Problem

Foreign clients pay in dollars. Nigerian freelancers need naira. Wires and platforms are slow and take a big cut. NairaDrop does the conversion and payout in one agent flow.

## Flow

1. Client funds the agent wallet with USD₮ and submits payees (wallet + naira amount)
2. Agent requests a Textile FX RFQ quote for USD₮ to cNGN
3. Agent appends the attribution tag to `transactions.swap.data` and executes the swap
4. Agent transfers cNGN to each payee
5. Receipts list the rate and Celoscan links

## Contracts and tokens (Celo mainnet)

| Item | Address |
| --- | --- |
| USD₮ | 0x48065fbBE25f71C9282ddf5e1cD6D6A887483D5e |
| cNGN | 0xF6829D7393dAe24509eb1E52ee8e572e2E271a4f |
| Textile LimitOrderReactor | 0xa9AA0a64769cBed4d3B1Ceb4Df01CdE915C235b3 |

## Attribution

The tag is appended in the wallet client that sends every transaction, before the first mainnet tx. Textile quotes are requested with the wallet only, so our tag is the only one on each swap.

## Setup

    git clone https://github.com/skymiller1509-blip/nairadrop
    cd nairadrop
    npm install
    cp .env.example .env   # CELO_RPC, AGENT_PRIVATE_KEY, ATTRIBUTION_TAG=celo_3f280d78c303
    npm run register   # ERC-8004 registration (done, ID 10293)
    npm run preview    # free Textile price check, moves nothing
    npm run swap       # dry run unless EXECUTE_SWAP=yes
    npm run payout     # dry run unless EXECUTE_PAYOUT=yes

## Onchain records

- Textile FX conversions: https://celoscan.io/tx/0xe64a53cd67b19cfb657d08863865f442f33e3c8bad8fc42b37edfe4f3877b7f2 (1.00 USDT -> 1,460.07 cNGN, block 84666175, tag celo_3f280d78c303 verified on the tx; RFQ rfq_ZFsvNSjGlCVj9y3Y, fee 199 atomic USDT; USDT approval https://celoscan.io/tx/0xc2837a62822bbd817cbd19efe76f3f35717b4ad580c03552e09ae60612100dd8, block 84666172)
- cNGN payouts: https://celoscan.io/tx/0x86bf92bc79e13f42e1ddc227920d4d762b0c3c894f2d5e1654a3b478f00ddf2b (1,460.07 cNGN to Lilian 0x42df9fcc062a73efed312ab4d313993249334014, block 84666608, tag celo_3f280d78c303 verified on the tx)
- ERC-8004 registration: https://celoscan.io/tx/0xc03859aee46e97e75b6cde153bac226f9fd2e61483fd639bd15cf19133162cfe (agent ID 10293, block 84664587; also searchable on 8004scan.org)

## Users

Lilian — 0x42df9fcc062a73efed312ab4d313993249334014 — freelancer friend outside the team, confirmed 6 Dec 2026. Paid 1,460.07 cNGN on 6 Dec 2026 (tx https://celoscan.io/tx/0x86bf92bc79e13f42e1ddc227920d4d762b0c3c894f2d5e1654a3b478f00ddf2b, block 84666608).


Demo video: https://www.youtube.com/watch?v=eMNbDlPHWj0 (2:30, Public, English captions)

## Built during the hackathon

All code written from 20 Nov 2026.

## Roadmap

- Recurring payroll for agencies
- IDRX and wFIAT corridors
- Bank off-ramp links
