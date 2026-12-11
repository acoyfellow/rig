# Vendored Sundog guard

Source: https://github.com/acoyfellow/sundog at commit
`2c85690efc99690be1b6894b7c2cdfcecf6af312`, MIT license (see LICENSE).

Files copied with only import-path adjustments:
- `handwired-guard.mjs` from `edge/handwired-guard.mjs`
- `warden-arbiter.mjs` from `edge/warden_arbiter.mjs`
- `warden-core.mjs` from `warden/core.mjs`
- `warden_gen1.b64` is `warden/weights/warden_gen1.bin` base64-encoded
  (byte-identical after decoding; text form keeps the repo snapshot-pushable)
- `sequence-guard.mjs` trimmed from `edge/sequence-guard.mjs` (residual
  adapter re-exports omitted; rig does not use them)

Why vendored instead of `github:acoyfellow/sundog`: measured 2026-12-11, the
git dependency installs the whole Sundog repo (15 MB, ~32 s) because the
package has no `files` allowlist. The guard rig actually runs is ~96 KB of
dependency-free modules plus 17 KB of weights. When Sundog publishes a
guard-only package or a `files` allowlist, rig should switch to the real
dependency and delete this directory.
