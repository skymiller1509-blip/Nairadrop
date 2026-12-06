// verify-tag.mjs — offline check that the attribution suffix round-trips.
//
// No network, no funds. Encodes the tag with toDataSuffix() and decodes it
// back with fromDataSuffix(), exactly as an indexer would read it off a
// transaction's calldata.
//
// Usage: npm run verify-tag
import { toDataSuffix, fromDataSuffix, verifyTx } from '@celo/attribution-tags'
import { TAG } from './client.mjs'

const suffix = toDataSuffix(TAG)
console.log(`Tag: ${TAG}`)
console.log(`Suffix: ${suffix}`)
console.log(`Decoded: ${JSON.stringify(fromDataSuffix(suffix))}`)

// A plain value transfer's calldata is just the suffix — the EVM ignores it.
const fakeCalldata = '0x' + suffix.slice(2)
console.log(`Decoded from bare calldata: ${JSON.stringify(fromDataSuffix(fakeCalldata))}`)
console.log(`verifyTx is exported for on-chain checks: ${typeof verifyTx}`)
