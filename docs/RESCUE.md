# Feed the pups — Vault arcade

Small retrofit instead of a separate game: reuse choice, gem and timing code. Keep the timing pilot free of rescue cues. No change to odds or sample count.

1. Test ten-pick rescue boundaries and final payout in test/rescue.test.mjs before adding games/rescue.js. Four puppies, five hits per ten choices earns a full bowl. Extra hits still count for gems. No early ending.
2. Check the arcade and pilot paths in scripts/vault-smoke.cjs. Add an inline SVG pup, storm and food to vault/index.html. Drive animations and end cards from recorded hits in vault/app.js and vault/vault.css. Disable interaction during reveals. Respect reduced motion.
3. Run npm test, play all 40 on mobile layout, check the final result, reset, pilot isolation and export. Verify the deployed version at /pkgames/vault/.
