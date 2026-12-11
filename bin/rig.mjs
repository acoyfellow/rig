#!/usr/bin/env node
// rig run — V0 wedge, local proof form (2026-12-11).
// One task, one disposable box dir, a guard in front, a checker (gate) behind,
// a signed receipt and a cost-ledger entry at the end. No network, no spend,
// no deploy. This is the composition layer in miniature: Spore supplies the
// box + signed-receipt pattern, Sundog supplies guard-before / receipt-always.
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign, verify, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, chmodSync } from 'node:fs';
import { join } from 'node:path';

const RIG_DIR = process.env.RIG_DIR || join(process.cwd(), '.rig');

// Guard: runs before the gate, never inside it. A block still emits a receipt.
const BLOCKED = [
  /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+\//, // rm -rf /
  /\bcurl\b[^|]*\|\s*(sh|bash)\b/,                  // curl | sh
  /\bwget\b[^|]*\|\s*(sh|bash)\b/,
  /:\(\)\s*\{/,                                      // fork bomb
  /\bmkfs\b/, /\bdd\b[^;]*\bof=\/dev\//,
];
const SHELL_OPERATORS = /[;&|><$`\n]/;

export function guardCheck(gate) {
  if (SHELL_OPERATORS.test(gate)) return { decision: 'block', reason: 'shell operators are not allowed in a gate command' };
  for (const pattern of BLOCKED) {
    if (pattern.test(gate)) return { decision: 'block', reason: `matches blocked pattern ${pattern}` };
  }
  return { decision: 'allow', reason: 'no blocked pattern matched' };
}

function identity() {
  mkdirSync(RIG_DIR, { recursive: true });
  const path = join(RIG_DIR, 'identity.json');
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

export function rigRun({ name, gate, budgetTokens = 0 }) {
  const id = identity();
  const runId = randomUUID();
  const boxDir = join(RIG_DIR, 'boxes', runId);
  mkdirSync(boxDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const guard = guardCheck(gate);

  let exitCode = null;
  let output = '';
  if (guard.decision === 'allow') {
    const [cmd, ...args] = gate.trim().split(/\s+/);
    const res = spawnSync(cmd, args, { cwd: boxDir, timeout: 15_000, encoding: 'utf8' });
    exitCode = res.status;
    output = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  }

  const receiptBody = {
    runId, name, gate, guard: guard.decision, guardReason: guard.reason,
    exitCode, passed: guard.decision === 'allow' && exitCode === 0,
    outputHash: sha256(output), budgetTokens, costTokens: 0,
    startedAt, durationMs: Date.now() - t0,
  };
  const signature = sign(null, Buffer.from(canonical(receiptBody)), id.privateKeyPem).toString('base64');
  const receipt = { ...receiptBody, publicKeyPem: id.publicKeyPem, signature };

  const receiptPath = join(RIG_DIR, `receipt-${runId}.json`);
  writeFileSync(receiptPath, JSON.stringify(receipt, null, 2));
  appendFileSync(join(RIG_DIR, 'ledger.jsonl'), JSON.stringify({
    runId, name, passed: receipt.passed, guard: guard.decision,
    costTokens: 0, budgetTokens, durationMs: receipt.durationMs, startedAt,
  }) + '\n');
  return { receipt, receiptPath, boxDir };
}

export function verifyReceipt(receipt) {
  const { signature, publicKeyPem, ...body } = receipt;
  if (!signature || !publicKeyPem) return false;
  return verify(null, Buffer.from(canonical(body)), publicKeyPem, Buffer.from(signature, 'base64'));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [command, ...rest] = process.argv.slice(2);
  const flag = (n) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
  if (command === 'run') {
    const { receipt, receiptPath } = rigRun({
      name: flag('name') || 'unnamed-task',
      gate: flag('gate') || 'true',
      budgetTokens: Number(flag('budget-tokens') || 0),
    });
    console.log(JSON.stringify({ ...receipt, receiptPath }, null, 2));
    process.exit(receipt.passed ? 0 : 1);
  } else if (command === 'verify') {
    const receipt = JSON.parse(readFileSync(rest[0], 'utf8'));
    const ok = verifyReceipt(receipt);
    console.log(ok ? 'receipt verified: signature binds task, gate, guard, exit code, and output hash'
                   : 'receipt REJECTED: signature does not match contents');
    process.exit(ok ? 0 : 1);
  } else {
    console.error('usage: rig run --name <task> --gate "<command>" [--budget-tokens N]\n       rig verify <receipt.json>');
    process.exit(2);
  }
}
