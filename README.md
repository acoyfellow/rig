# rig

Your personal agent operating environment, self-hosted on your own Cloudflare account. Stack tokens into hammers: every run leaves proof, and useful outputs become tools that make the next run cheaper, faster, safer, or newly possible.

## V0: `rig run`

One command runs one agent task in a disposable box, with a guard in front, a checker behind, and a signed receipt plus a cost-ledger entry at the end. A guard block still emits a receipt and the gate never runs. Tampered receipts are rejected.

```bash
node bin/rig.mjs run --name smoke --gate "true" --budget-tokens 1000
node bin/rig.mjs verify .rig/receipt-<runId>.json
node --test test/rig.test.mjs
```

## Honest limits of V0

The box is a local directory, not a Spore box yet. The guard is a denylist, not the Sundog model yet. Cost is 0 because no model is called yet. The identity key is a local file, not a cell key with discovery and rotation. This proves the composition shape and the receipt/ledger contract.

## Roadmap

1. `rig run` against a real Spore box with the Sundog guard.
2. Hammer registry: artifacts with provenance, version, and proof level.
3. Up-rig loop: variants compete in an archive, promotion requires beating the incumbent on held-out tasks, cost, latency, and safety.
4. Federation: rigs exchange signed proposals and checkpoints, target re-run gates, cascade revocation.

End state and product spec: [docs/end-state.md](docs/end-state.md).

Your rig, your rules, federated by choice.
