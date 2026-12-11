import assert from 'node:assert/strict';
import test from 'node:test';
import { accountModelResponse, reserveModelCall } from '../src/model-budget.mjs';

const limits = { budgetTokens: 10, maxInputTokens: 7, maxOutputTokens: 3, maxMicroUsd: 2, inputMicroUsdPerMillion: 100000, outputMicroUsdPerMillion: 200000 };

test('reserve worst-case billed usage, rounding fractional microdollars up', () => {
  assert.equal(reserveModelCall(limits).reservedMicroUsd, 2);
  for (const changed of [{ maxMicroUsd: 1 }, { budgetTokens: 9 }, { maxInputTokens: -1 }, { outputMicroUsdPerMillion: undefined }, { maxOutputTokens: Infinity }]) {
    assert.equal(reserveModelCall({ ...limits, ...changed }), null);
  }
});

test('do not truncate overspend or turn unknown usage into zero', () => {
  const reservation = reserveModelCall(limits);
  assert.deepEqual(accountModelResponse(reservation, { inputTokens: 3 }), { status: 'unknown-usage', inputTokens: 3, outputTokens: null });
  assert.deepEqual(accountModelResponse(reservation, { inputTokens: 8, outputTokens: 1 }), { status: 'over-budget', inputTokens: 8, outputTokens: 1 });
  assert.equal(accountModelResponse(reservation, { inputTokens: 7, outputTokens: 3 }).status, 'within-budget');
});
