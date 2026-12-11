# Rig — product end state (draft, 2026-12-11)

## Product
**rig** — your personal agent operating environment, self-hosted on your own Cloudflare account. One install command creates your cell: identity keys, memory, guard/checkpoint layer, disposable work boxes, tool registry, token ledger, and a control surface. Use the hosted rig to try it; clone it to own it. Rigs federate by signed exchange, so no central owner is required and exit stays possible.

## User and job
First user: one engineer who builds with agents daily (indie or enterprise). Job: turn token spend into durable capability — tools, tiny models, evals, and lessons that make the next task cheaper, faster, safer, or newly possible — without giving up ownership of data, identity, or infrastructure.

## Core loop
Give the rig a goal and a budget. It selects hammers (models, tools, boxes), runs work in sandboxed forks, checks results against proof gates, and writes signed receipts. Useful outputs become new hammers in the registry. Variants compete in an archive; promotion requires beating the incumbent on held-out tasks, cost, latency, and safety. The ledger shows capability gained per token spent. Repeat: up-rig.

## Surfaces
- Install: one command / one click into the user's Cloudflare account; hosted trial cell with operator limits.
- Control plane: web UI + CLI + MCP server, so any harness (Pi, Muse, Codex) can drive the rig.
- Registry: hammers with provenance — code, tiny-model weights, prompts, evals — each with receipts, version, and proof level.
- Ledger: token/dollar/time spend vs capability delta, reuse count, and decay.
- Federation: cell discovery, signed proposals, target re-run gates, cascade revocation.

## Architecture (existing projects as organs)
Spore = forge, boxes, federation. Sundog = guard, checker, tiny models, proof-carrying updates. Terrarium = parallel trials. Gateproof/airlock/write-judge = promotion gates. Memory projects = durable memory. Hark/t2t = voice. Cloudterm/hand/echo = hands. Capa/inbox.dog = external API access without credential handoff. Cloudflare = substrate (Workers, Durable Objects, Queues, R2, D1, Workers AI, MCP).

## Business shape
Open-source core for adoption and hill-climbing. Hosted rigs for people who do not want to operate. Proprietary bench and receipt data (especially Cloudflare-internal usage) as the moat that makes the hosted/default rig better than a bare clone. Marketplace later: hammers with signed proof, revenue share to builders.

## End state
Every builder has a rig the way every builder has a laptop and a GitHub account, except the rig is theirs: their identity, memory, models, and tools, portable across providers and federated with other rigs. One person plus a rig does work that used to need a team, at a cost curve that falls as their hammers stack. The network effect is not lock-in; it is shared proof — hammers, lessons, and checkpoints that other rigs can verify and adopt.

## V1 scope
Installable cell, box runtime, guard/checkpoint, registry, ledger, one up-rig loop with real before/after numbers, MCP surface. Non-goals for v1: marketplace, zk proofs, full federation economy, consumer UI polish.

## Operating guidelines applied (Jordan, 2026-12-11)
Simple product, real pain, big market. Ship live fast; real usage over planning. Build what users already want, then raise expectations. Measure and iterate; deploy speed decides reach. Obvious goals. Small teams own outcomes. Tight feedback loops. Performance is a feature. Language and details matter. Experimentation tools early. Define our culture. Reveal complexity gradually. Remove friction, keep users informed. Measure what matters. Repeat the story. Momentum beats polish.

## V0 wedge (guidelines applied)
Pain: agent work today is scattered across harnesses, unsafe by default, hard to repeat, and impossible to audit; token spend leaves nothing durable behind.
Simple product: `rig run` — one command runs one agent task in a disposable box with a guard in front, a checker behind, and a signed receipt plus cost ledger entry at the end. Install into the user's Cloudflare account; hosted cell for trial.
Why this wedge: it uses Spore boxes and the Sundog guard as they exist, it is live in days not months, and every run produces the data (receipts, costs, pass/fail) that the registry, ledger, evolution loop, and federation layers need later. Complexity reveals in order: run, then registry, then up-rig evolution, then federation.
Metrics from day one: time to first receipt, task pass rate, cost per passed task, guard catches, repeat usage, hammer reuse count.
Story, repeated until instinct: stack tokens into hammers; every run leaves proof; your rig, your rules, federated by choice.
