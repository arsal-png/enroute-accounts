// Signs the app without needing Android tools on this computer (APK Signature Scheme v2).
//   node android/sign.mjs unsigned.apk public/enroute.apk
// The key is in private-data/android-signing. Phones only accept an update signed with the same key, so keep a backup.
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash, createSign, createPublicKey, X509Certificate } from 'node:crypto'
const [input, output] = process.argv.slice(2), dir = new URL('../private-data/android-signing/', import.meta.url)
const key = readFileSync(new URL('key.pem', dir)), cert = new X509Certificate(readFileSync(new URL('cert.pem', dir))), apk = readFileSync(input)
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b }
const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b }
const lp = (...parts) => { const b = Buffer.concat(parts); return Buffer.concat([u32(b.length), b]) }
const sha = (...parts) => { const h = createHash('sha256'); parts.forEach((p) => h.update(p)); return h.digest() }
const end = apk.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])), dirAt = apk.readUInt32LE(end + 16)
if (end < 0 || apk.subarray(dirAt - 16, dirAt).toString('latin1') === 'APK Sig Block 42') throw new Error('Expected an unsigned APK')
const chunks = []
for (const part of [apk.subarray(0, dirAt), apk.subarray(dirAt, end), apk.subarray(end)])
  for (let i = 0; i < part.length; i += 1048576) { const c = part.subarray(i, i + 1048576); chunks.push(sha(Buffer.from([0xa5]), u32(c.length), c)) }
const digest = sha(Buffer.from([0x5a]), u32(chunks.length), ...chunks), RSA_SHA256 = u32(0x0103)
const signed = Buffer.concat([lp(lp(RSA_SHA256, lp(digest))), lp(lp(cert.raw)), lp()])
const signature = createSign('sha256').update(signed).sign(key)
const signer = lp(lp(signed), lp(lp(RSA_SHA256, lp(signature))), lp(createPublicKey(key).export({ type: 'spki', format: 'der' })))
const value = lp(signer), pair = Buffer.concat([u64(4 + value.length), u32(0x7109871a), value]), size = u64(pair.length + 24)
const block = Buffer.concat([size, pair, size, Buffer.from('APK Sig Block 42', 'latin1')])
const tail = Buffer.from(apk.subarray(end)); tail.writeUInt32LE(dirAt + block.length, 16)
writeFileSync(output, Buffer.concat([apk.subarray(0, dirAt), block, apk.subarray(dirAt, end), tail]))
console.log(`Signed ${output}`)
