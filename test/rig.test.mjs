import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.RIG_DIR = mkdtempSync(join(tmpdir(), 'rig-v0-test-'));
const { rigRun, verifyReceipt, guardCheck } = await import('../bin/rig.mjs');

test('passing gate: signed receipt, ledger entry, verifies', () => {
  const { receipt } = rigRun({ name: 'smoke', gate: 'true', budgetTokens: 1000 });
  assert.equal(receipt.passed, true);
  assert.equal(receipt.guard, 'allow');
  assert.equal(verifyReceipt(receipt), true);
  const ledger = readFileSync(join(process.env.RIG_DIR, 'ledger.jsonl'), 'utf8').trim().split('\n');
  assert.equal(JSON.parse(ledger.at(-1)).runId, receipt.runId);
});

test('tampered receipt is rejected', () => {
  const { receipt } = rigRun({ name: 'tamper', gate: 'false' });
  assert.equal(receipt.passed, false);
  const forged = { ...receipt, passed: true, exitCode: 0 };
  assert.equal(verifyReceipt(forged), false);
});

test('guard blocks destructive gate, gate never runs, receipt still emitted', () => {
  assert.equal(guardCheck('rm -rf /').decision, 'block');
  const { receipt, boxDir } = rigRun({ name: 'blocked', gate: 'touch pwned; true' });
  assert.equal(receipt.guard, 'block');
  assert.equal(receipt.exitCode, null);
  assert.equal(existsSync(join(boxDir, 'pwned')), false);
  assert.equal(verifyReceipt(receipt), true);
});

test('failing gate is recorded honestly, not hidden', () => {
  const { receipt } = rigRun({ name: 'honest-fail', gate: 'false' });
  assert.equal(receipt.passed, false);
  assert.equal(receipt.exitCode, 1);
  assert.equal(verifyReceipt(receipt), true);
});
