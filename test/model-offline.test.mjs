import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { rigRun, verifyReceipt } from '../bin/rig.mjs';

test('missing provider never contacts the box and writes a signed failure and ledger entry', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'rig-offline-'));
  const prior = process.env.RIG_DIR;
  t.after(() => {
    if (prior === undefined) delete process.env.RIG_DIR;
    else process.env.RIG_DIR = prior;
    rmSync(dir, { recursive: true, force: true });
  });
  process.env.RIG_DIR = dir;
  const transport = { box: 'unit-only', initialize: assert.fail, exec: assert.fail };
  const { receiptPath } = await rigRun({ name: 'offline', gate: 'pwd', transport, modelRequested: true });
  const receipt = JSON.parse(readFileSync(receiptPath, 'utf8'));
  const ledger = JSON.parse(readFileSync(join(dir, 'ledger.jsonl'), 'utf8'));
  assert.equal(receipt.passed, false);
  assert.equal(receipt.checkerExecuted, false);
  assert.equal(receipt.boxDir, null);
  assert.equal(receipt.modelStatus, 'provider-not-configured');
  assert.equal(receipt.costTokens, 0);
  assert.equal(ledger.runId, receipt.runId);
  assert.equal(ledger.modelCalled, false);
  assert.equal(ledger.costUsd, 0);
  assert.equal(verifyReceipt(receipt), true);
  assert.equal(verifyReceipt({ ...receipt, checkerExecuted: true }), false);
});
