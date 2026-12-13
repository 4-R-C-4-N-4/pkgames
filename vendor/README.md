# vendor

`bls-verify.js` checks a drand beacon's BLS signature in the browser, so the
page doesn't have to trust whichever relay served the round.

It's a single-file bundle of [@noble/curves](https://github.com/paulmillr/noble-curves)
2.5.0 and [@noble/hashes](https://github.com/paulmillr/noble-hashes) 2.5.0,
both MIT, (c) Paul Miller. Their license notice is kept at the end of the file.
It exports one function, `verifyUnchainedG1(publicKeyHex, round, signatureHex)`,
for drand's `bls-unchained-g1-rfc9380` scheme (quicknet).

To rebuild it from `src/bls-verify.entry.js`:

```sh
npm install @noble/curves@2.5.0 @noble/hashes@2.5.0 esbuild@0.28.2
npx esbuild vendor/src/bls-verify.entry.js --bundle --format=esm --minify \
  --legal-comments=eof --outfile=vendor/bls-verify.js
```

The tests check it against a published quicknet round.
