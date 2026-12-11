#!/usr/bin/env node
// rig run — one task, one disposable box, a guard in front, a checker
// (gate) behind, a signed receipt and a cost-ledger entry at the end.
// Local mode runs the gate in a local directory. `--box <name>` runs it in
// a real Spore box over Streamable HTTP MCP. The guard is layered: rig's
// own shell-operator/denylist floor, then the Sundog hard safety floor,
// then the Sundog hybrid guard (see src/guard.mjs). A block still emits a
// receipt and the gate never runs. No model is called; cost is 0 tokens.
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';
import { guardCheck } from '../src/guard.mjs';
import { createSporeTransport, runGateInBox } from '../src/spore.mjs';

export { guardCheck };

const rigDir = () => process.env.RIG_DIR || join(process.cwd(), '.rig');

function identity() {
  const dir = rigDir();
  mkdirSync(dir, { recursive: true });
  const path = join(dir, 'identity.json');
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const id = {
    publicKeyPem: publicKey.export({ type: 'spki', format: 'pem' }).toString(),
    privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
  };
  writeFileSync(path, JSON.stringify(id, null, 2), { mode: 0o600 });
  chmodSync(path, 0o600);
  return id;
}

const canonical = (obj) => JSON.stringify(obj, Object.keys(obj).sort());
const sha256 = (s) => createHash('sha256').update(s).digest('hex');

// transport is injectable for unit tests (labeled fake); live runs build a
// real Spore MCP transport from the box name.
export async function rigRun({ name, gate, budgetTokens = 0, box = null, transport = null, modelRequested = false }) {
  const id = identity();
  const runId = randomUUID();
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const guard = guardCheck(gate);

  let exitCode = null;
  let output = '';
  let boxDir = null;
  let cleanupVerified = null;
  let error = null;

  if (guard.decision === 'allow' && !modelRequested) {
    if (box || transport) {
      const spore = transport || createSporeTransport({ box });
      try {
        const res = await runGateInBox(spore, { runId, gate });
        exitCode = res.exitCode;
        output = res.output;
        boxDir = res.boxDir;
        cleanupVerified = res.cleanupVerified;
        error = res.error ?? null;
      } catch (e) {
        // Even an unexpected transport throw still emits a receipt;
        // cleanup is unknown (null), never claimed verified.
        error = String(e?.message || e);
        cleanupVerified = null;
      }
    } else {
      boxDir = join(rigDir(), 'boxes', runId);
      mkdirSync(boxDir, { recursive: true });
      const [cmd, ...args] = gate.trim().split(/\s+/);
      const res = spawnSync(cmd, args, { cwd: boxDir, timeout: 15_000, encoding: 'utf8' });
      exitCode = res.status;
      output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
    }
  }

  const receiptBody = {
    runId, name, gate,
    box: box || (transport ? transport.box || 'injected-transport' : null),
    boxDir,
    guard: guard.decision,
    guardSource: guard.source,
    guardAction: guard.action,
    guardReason: guard.reason,
    guardUs: guard.guardUs,
    exitCode,
    error,
    passed: guard.decision === 'allow' && exitCode === 0 && !error
      && (!(box || transport) || cleanupVerified === true),
    outputHash: sha256(output),
    cleanupVerified,
    ...(modelRequested ? { modelStatus: guard.decision === 'allow' ? 'provider-not-configured' : 'input-denied', modelCalled: false, inputTokens: 0, outputTokens: 0, costUsd: 0, proposalHash: null, checkerExecuted: false } : {}),
    budgetTokens, costTokens: 0,
    startedAt, durationMs: Date.now() - t0,
  };
  const signature = sign(null, Buffer.from(canonical(receiptBody)), id.privateKeyPem).toString('base64');
  const receipt = { ...receiptBody, publicKeyPem: id.publicKeyPem, signature };

  const receiptPath = join(rigDir(), `receipt-${runId}.json`);
  writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  appendFileSync(join(rigDir(), 'ledger.jsonl'), JSON.stringify({
    runId, name, box: receipt.box, passed: receipt.passed, guard: guard.decision,
    ...(modelRequested ? { modelStatus: receipt.modelStatus, modelCalled: false, inputTokens: 0, outputTokens: 0, costUsd: 0 } : {}),
    guardSource: guard.source, costTokens: 0, budgetTokens,
    durationMs: receipt.durationMs, startedAt,
  }) + '\n');
  return { receipt, receiptPath, boxDir, output };
}

export function verifyReceipt(receipt, expectedPublicKeyPem = null) {
  const { signature, publicKeyPem, ...body } = receipt;
  if (!signature || !publicKeyPem) return false;
  // Without a pinned key this proves integrity against the embedded key
  // only, not identity: anyone can re-sign a tampered receipt with a
  // fresh key. Pass expectedPublicKeyPem to bind a receipt to a rig.
  if (expectedPublicKeyPem && expectedPublicKeyPem.trim() !== publicKeyPem.trim()) return false;
  return verify(null, Buffer.from(canonical(body)), publicKeyPem, Buffer.from(signature, 'base64'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, ...rest] = process.argv.slice(2);
  const flag = (n) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
  if (command === 'run') {
    const { receipt, receiptPath } = await rigRun({
      name: flag('name') || 'unnamed-task',
      gate: flag('gate') || 'true',
      budgetTokens: Number(flag('budget-tokens') || 0),
      box: flag('box') || null,
      modelRequested: rest.includes('--model'),
    });
    console.log(JSON.stringify({ ...receipt, receiptPath }, null, 2));
    process.exit(receipt.passed ? 0 : 1);
  } else if (command === 'verify') {
    const receipt = JSON.parse(readFileSync(rest[0], 'utf8'));
    const keyPath = flag('public-key');
    const expected = keyPath ? readFileSync(keyPath, 'utf8') : null;
    const ok = verifyReceipt(receipt, expected);
    console.log(ok ? `receipt verified: signature binds task, gate, box, guard, exit code, and output hash${expected ? ', and the signing key matches the pinned public key' : ' (integrity only; pass --public-key to bind identity)'}`
                   : 'receipt REJECTED: signature does not match contents or pinned key');
    process.exit(ok ? 0 : 1);
  } else {
    console.error('usage: rig run --name <task> --gate "<command>" [--box <spore-box>] [--budget-tokens N]\n       rig verify <receipt.json>');
    process.exit(2);
  }
}
