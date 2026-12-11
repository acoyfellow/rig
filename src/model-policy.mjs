const operations = new Map([
  ['check-workspace', 'pwd'],
  ['check-runtime', 'uname -s'],
]);

export function selectModelOperation(proposal) {
  if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) return null;
  if (Object.keys(proposal).length !== 1 || !Object.hasOwn(proposal, 'operation')) return null;
  return operations.get(proposal.operation) ?? null;
}
