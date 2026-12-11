// Spore box adapter: executes a gate command inside a real Spore box via
// Streamable HTTP MCP (JSON-RPC tools/call, tool `exec`, arguments
// {cmd, cwd, timeoutMs} per spore src/core/schema.mjs ExecInput).
// The gate runs in an isolated directory under /workspace; the caller is
// responsible for cleanup via cleanupBoxDir(), which also verifies removal.

export const SPORE_BASE = process.env.RIG_SPORE_BASE || 'https://spore.customer0.dev';

export function createSporeTransport({ box, base = SPORE_BASE, fetchFn = fetch }) {
  const url = `${base}/mcp?box=${encodeURIComponent(box)}`;
  let nextId = 1;
  async function rpc(method, params) {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: nextId++, method, params }),
    });
    const text = await res.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      // Streamable HTTP may answer with SSE framing; take the last data line.
      const dataLines = text.split('\n').filter((l) => l.startsWith('data:'));
      if (!dataLines.length) throw new Error(`spore MCP ${method}: HTTP ${res.status}, unparseable body`);
      payload = JSON.parse(dataLines.at(-1).slice(5).trim());
    }
    if (payload.error) throw new Error(`spore MCP ${method}: ${JSON.stringify(payload.error)}`);
    return payload.result;
  }
  return {
    box,
    async initialize() {
      return rpc('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'rig', version: '0.0.1' },
      });
    },
    async exec(cmd, { cwd = '/workspace', timeoutMs = 15_000 } = {}) {
      const result = await rpc('tools/call', { name: 'exec', arguments: { cmd, cwd, timeoutMs } });
      return parseExecResult(result);
    },
  };
}

// Spore exec returns MCP content blocks; the payload is JSON text with
// exit code and output fields. Parse defensively across shapes.
export function parseExecResult(result) {
  // Fail closed: a missing, malformed, or MCP-error result is never a
  // passing gate. exitCode is null and isError true unless the payload
  // carries an explicit exit code (or ok boolean).
  const texts = (result?.content || []).filter((c) => c.type === 'text').map((c) => c.text);
  const joined = texts.join('\n');
  if (!result || result.isError) {
    return { exitCode: null, output: joined, raw: null, isError: true };
  }
  for (const text of texts) {
    try {
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed === 'object') {
        const exitCode = parsed.exitCode ?? parsed.exit_code ?? parsed.code ?? (parsed.ok === true ? 0 : parsed.ok === false ? 1 : null);
        if (exitCode === null) continue;
        const output = [parsed.stdout, parsed.stderr, parsed.output, parsed.result]
          .filter((v) => typeof v === 'string' && v.length)
          .join('');
        return { exitCode, output: output || joined, raw: parsed, isError: false };
      }
    } catch { /* not JSON; fall through to fail-closed */ }
  }
  return { exitCode: null, output: joined, raw: null, isError: true };
}

export async function runGateInBox(transport, { runId, gate }) {
  const dirName = `.rig-run-${runId}`;
  const boxDir = `/workspace/${dirName}`;
  let res = null;
  let error = null;
  let created = false;
  try {
    await transport.initialize();
    // Mark cleanup necessary before dispatching mkdir: the directory may
    // be created even if the response is lost. A failed initialize sends
    // no mkdir, so it stays cleanup-free.
    created = true;
    const mk = await transport.exec(`mkdir -p ${dirName}`, { timeoutMs: 15_000 });
    if (mk.exitCode !== 0) throw new Error(`spore box mkdir failed: ${mk.output || 'no output'}`);
    res = await transport.exec(gate, { cwd: boxDir, timeoutMs: 15_000 });
    if (res.isError || res.exitCode === null) {
      error = `spore exec returned no usable exit code: ${res.output || 'empty result'}`;
    }
  } catch (e) {
    error = String(e?.message || e);
  }
  // Cleanup runs on every path once the directory may exist. Unknown
  // cleanup (transport threw, or dir never confirmed created) is null,
  // never true; a checked-but-present dir is false.
  let cleanupVerified = null;
  if (created) {
    try {
      const cleanup = await cleanupBoxDir(transport, boxDir);
      cleanupVerified = cleanup.removed && cleanup.verified;
    } catch {
      cleanupVerified = null;
    }
  }
  return {
    exitCode: res?.exitCode ?? null,
    output: res?.output ?? '',
    boxDir,
    cleanupVerified,
    error,
  };
}

export async function cleanupBoxDir(transport, boxDir) {
  const dirName = boxDir.split('/').at(-1);
  const rm = await transport.exec(`rm -rf ${dirName}`, { timeoutMs: 15_000 });
  const check = await transport.exec(`test ! -e ${dirName} && echo RIG_CLEANUP_OK`, { timeoutMs: 15_000 });
  return {
    removed: rm.exitCode === 0,
    verified: check.exitCode === 0 && check.output.includes('RIG_CLEANUP_OK'),
  };
}
