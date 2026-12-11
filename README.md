# rig

Your personal agent operating environment, self-hosted on your own Cloudflare account. Stack tokens into hammers: every run leaves proof, and useful outputs become tools that make the next run cheaper, faster, safer, or newly possible.

## `rig run`

One command runs one agent task in a disposable box, with a guard in front, a checker behind, and a signed receipt plus a cost-ledger entry at the end. A guard block still emits a receipt and the gate never runs. Tampered receipts are rejected.

```bash
# Local box (disposable directory)
node bin/rig.mjs run --name smoke --gate "true" --budget-tokens 1000

# Real Spore box over Streamable HTTP MCP
node bin/rig.mjs run --name smoke --gate "echo rig-live-ok" --box muse-test

node bin/rig.mjs verify .rig/receipt-<runId>.json
node --test test/rig.test.mjs
```

The guard is layered, and the receipt names the layer that decided: rig's own shell-operator/denylist floor, then the Sundog hard safety floor, then the Sundog hybrid guard (sequence guard plus branchless safety circuit, vendored under `vendor/sundog/` with provenance — see that directory's README for why vendored instead of a git dependency). Gate commands may not contain shell operators. Box runs execute in an isolated `/workspace/.rig-run-<runId>` directory, which is removed afterward with cleanup verified and recorded in the receipt.

Live proof, 2026-12-11, box `muse-test`: passing gate `echo rig-live-ok` allowed by the Sundog hybrid guard, exit 0, cleanup verified, signed receipt in 1,493 ms at 0 tokens. Blocked gate `cf r2 bucket delete prod-assets` stopped by the Sundog hybrid guard (`BLOCK_DESTRUCTIVE`) before any box execution, receipt still emitted.

## Honest limits

Cost is 0 because no model is called yet; the ledger records budget and duration, not dollars. The identity key is a local file, not a cell key with discovery and rotation; `rig verify` proves receipt integrity against the embedded key, and identity only when you pin the expected key with `--public-key <file>`. A box run whose cleanup is not verified, or whose box reply carries no usable exit code, is recorded as not passed, never as a success. The Sundog guard is vendored at a pinned commit, not yet a published dependency. Box runs reuse an existing Spore box and clean up their directory; rig does not yet provision or destroy whole boxes. This proves the composition — Spore box, Sundog guard, signed receipt, ledger — not the full rig.

## Roadmap

1. Hammer registry: artifacts with provenance, version, and proof level.
2. Up-rig loop: variants compete in an archive, promotion requires beating the incumbent on held-out tasks, cost, latency, and safety.
3. Federation: rigs exchange signed proposals and checkpoints, target re-run gates, cascade revocation.

End state and product spec: [docs/end-state.md](docs/end-state.md).

Your rig, your rules, federated by choice.
