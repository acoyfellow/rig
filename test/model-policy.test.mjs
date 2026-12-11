import assert from 'node:assert/strict';
import test from 'node:test';
import { selectModelOperation } from '../src/model-policy.mjs';

test('model chooses an operation, never a command or arguments', () => {
  assert.equal(selectModelOperation({ operation: 'check-workspace' }), 'pwd');
  assert.equal(selectModelOperation({ operation: 'check-runtime' }), 'uname -s');
  for (const proposal of [null, 'pwd', ['check-workspace'], { command: 'pwd' }, { operation: 'sh' }, { operation: 'check-runtime', args: [] }, Object.create({ operation: 'check-runtime' })]) {
    assert.equal(selectModelOperation(proposal), null);
  }
});
