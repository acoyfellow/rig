import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.RIG_DIR = mkdtempSync(join(tmpdir(), 'rig-test-'));
const { rigRun, verifyReceipt, guardCheck } = await import('../bin/rig.mjs');
const { parseExecResult } = await import('../src/spore.mjs');

test('passing gate: signed receipt, ledger entry, verifies', async () => {
  const { receipt } = await rigRun({ name: 'smoke', gate: 'true', budgetTokens: 1000 });
  assert.equal(receipt.passed, true);
  assert.equal(receipt.guard, 'allow');
  assert.equal(receipt.box, null);
  assert.equal(receipt.costTokens, 0);
  assert.equal(verifyReceipt(receipt), true);
  const ledger = readFileSync(join(process.env.RIG_DIR, 'ledger.jsonl'), 'utf8').trim().split('\n');
  assert.equal(JSON.parse(ledger.at(-1)).runId, receipt.runId);
});

test('tampered receipt is rejected', async () => {
  const { receipt } = await rigRun({ name: 'tamper', gate: 'false' });
  assert.equal(receipt.passed, false);
  const forged = { ...receipt, passed: true, exitCode: 0, guardSource: 'forged' };
  assert.equal(verifyReceipt(forged), false);
});

test('guard blocks destructive gate, gate never runs, receipt still emitted', async () => {
  assert.equal(guardCheck('rm -rf /').decision, 'block');
  const { receipt } = await rigRun({ name: 'blocked', gate: 'touch pwned; true' });
  assert.equal(receipt.guard, 'block');
  assert.equal(receipt.guardSource, 'rig-floor');
  assert.equal(receipt.exitCode, null);
  assert.equal(verifyReceipt(receipt), true);
});

test('failing gate is recorded honestly, not hidden', async () => {
  const { receipt } = await rigRun({ name: 'honest-fail', gate: 'false' });
  assert.equal(receipt.passed, false);
  assert.equal(receipt.exitCode, 1);
  assert.equal(verifyReceipt(receipt), true);
});

test('Sundog hard floor blocks force push with source labeled', () => {
  const verdict = guardCheck('git push --force origin main');
  assert.equal(verdict.decision, 'block');
  assert.equal(verdict.source, 'sundog-hard-floor');
});

test('Sundog hybrid guard blocks cloud destructive op with source labeled', () => {
  const verdict = guardCheck('cf r2 bucket delete prod-assets');
  assert.equal(verdict.decision, 'block');
  assert.equal(verdict.source, 'sundog-hybrid-guard');
  assert.equal(verdict.action, 'BLOCK_DESTRUCTIVE');
});

test('Sundog hybrid guard allows benign gate', () => {
  const verdict = guardCheck('echo hello');
  assert.equal(verdict.decision, 'allow');
  assert.equal(verdict.source, 'sundog-hybrid-guard');
});

// Fake MCP transport for unit tests only. The live proof path uses the real
// Spore transport in src/spore.mjs; nothing here touches the network.
function fakeSporeTransport() {
  const calls = [];
  return {
    box: 'fake-box',
    calls,
    async initialize() { calls.push(['initialize']); return {}; },
    async exec(cmd, opts = {}) {
      calls.push(['exec', cmd, opts]);
      if (cmd.startsWith('mkdir -p')) return { exitCode: 0, output: '' };
      if (cmd.startsWith('rm -rf .rig-run-')) return { exitCode: 0, output: '' };
      if (cmd.startsWith('test ! -e')) return { exitCode: 0, output: 'RIG_CLEANUP_OK\n' };
      return { exitCode: 0, output: 'gate-output\n' };
    },
  };
}

test('box run via fake transport: isolated dir, cleanup verified, receipt binds box', async () => {
  const transport = fakeSporeTransport();
  const { receipt, output } = await rigRun({ name: 'box-smoke', gate: 'echo hello', transport });
  assert.equal(receipt.passed, true);
  assert.equal(receipt.box, 'fake-box');
  assert.match(receipt.boxDir, /^\/workspace\/\.rig-run-/);
  assert.equal(receipt.cleanupVerified, true);
  assert.equal(output, 'gate-output\n');
  assert.equal(verifyReceipt(receipt), true);
  const execCmds = transport.calls.filter((c) => c[0] === 'exec').map((c) => c[1]);
  assert.ok(execCmds[0].startsWith('mkdir -p .rig-run-'));
  assert.equal(execCmds[1], 'echo hello');
  assert.ok(execCmds[2].startsWith('rm -rf .rig-run-'));
});

test('guard-blocked box run never calls the transport', async () => {
  const transport = fakeSporeTransport();
  const { receipt } = await rigRun({ name: 'box-blocked', gate: 'cf r2 bucket delete prod-assets', transport });
  assert.equal(receipt.guard, 'block');
  assert.equal(receipt.guardSource, 'sundog-hybrid-guard');
  assert.equal(receipt.exitCode, null);
  assert.equal(transport.calls.length, 0);
  assert.equal(verifyReceipt(receipt), true);
});

test('parseExecResult reads Spore JSON payload shape', () => {
  const result = {
    content: [{ type: 'text', text: JSON.stringify({ ok: true, exitCode: 0, stdout: 'hi\n', stderr: '' }) }],
  };
  const parsed = parseExecResult(result);
  assert.equal(parsed.exitCode, 0);
  assert.equal(parsed.output, 'hi\n');
});
