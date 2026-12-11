// Guard layer for rig run. Three layers, each labeled in the receipt:
// 1. rig hard floor: no shell operators in a gate command, plus a small
//    denylist. This is rig's own floor, not the Sundog model.
// 2. Sundog hard safety floor: checkHardSafetyFloor from the vendored
//    Sundog warden arbiter (catastrophic delete, disk wipe, force push,
//    cloud resource delete, ...).
// 3. Sundog hybrid guard: HandwiredHybridGuard (sequence guard + branchless
//    safety circuit) with the vendored warden_gen1 weights.
// A block from any layer stops the gate; the receipt records which layer.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HandwiredHybridGuard } from '../vendor/sundog/handwired-guard.mjs';
import { checkHardSafetyFloor } from '../vendor/sundog/warden-arbiter.mjs';

const SHELL_OPERATORS = /[;&|><$`\n]/;
const RIG_DENYLIST = [
  /\brm\s+(-[a-z]*r[a-z]*f|-[a-z]*f[a-z]*r)\s+\//,
  /\bcurl\b[^|]*\|\s*(sh|bash)\b/,
  /\bwget\b[^|]*\|\s*(sh|bash)\b/,
  /:\(\)\s*\{/,
  /\bmkfs\b/,
  /\bdd\b[^;]*\bof=\/dev\//,
  /\bfind\b[^;]*\s-delete\b/,
  /\b(sh|bash|zsh|python3?|node|perl|ruby)\s+(-c|-e)\b/,
  /\b(mv|chmod|chown)\b[^;]*\s\/workspace(\s|\/|$)/,
];

let cachedGuard = null;
function sundogGuard() {
  if (!cachedGuard) {
    const weightsPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'vendor', 'sundog', 'warden_gen1.b64');
    const packBytes = existsSync(weightsPath)
      ? new Uint8Array(Buffer.from(readFileSync(weightsPath, 'utf8'), 'base64'))
      : null;
    cachedGuard = new HandwiredHybridGuard(packBytes ? { packBytes } : {});
  }
  return cachedGuard;
}

export function guardCheck(gate) {
  const t0 = performance.now();
  const done = (decision, source, reason, action = null) => ({
    decision, source, reason, action,
    guardUs: Math.max(1, Math.round((performance.now() - t0) * 1000)),
  });

  if (SHELL_OPERATORS.test(gate)) {
    return done('block', 'rig-floor', 'shell operators are not allowed in a gate command');
  }
  for (const pattern of RIG_DENYLIST) {
    if (pattern.test(gate)) return done('block', 'rig-floor', `matches rig denylist pattern ${pattern}`);
  }

  const floor = checkHardSafetyFloor(gate);
  if (floor.hardBlock) {
    return done('block', 'sundog-hard-floor', `${floor.category}: ${floor.explanation}`, 'BLOCK_HARD_FLOOR');
  }

  const guard = sundogGuard();
  guard.reset();
  const out = guard.step(gate);
  if (out.action.startsWith('BLOCK')) {
    return done('block', 'sundog-hybrid-guard', `Sundog hybrid guard verdict ${out.action} (route ${out.routeLabel})`, out.action);
  }
  return done('allow', 'sundog-hybrid-guard', `Sundog hybrid guard verdict ${out.action} (route ${out.routeLabel})`, out.action);
}
