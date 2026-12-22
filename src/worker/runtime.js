import { setTimeout as delay } from 'node:timers/promises';
import { createServer } from 'node:http';

export async function verifyLocalModels(config, fetchImpl = fetch) {
  let response;
  try { response = await fetchImpl(`${config.ollamaBaseUrl}/api/tags`, { signal: AbortSignal.timeout(5000), redirect: 'error' }); }
  catch { throw Error('Local inference service is unavailable'); }
  if (!response.ok) throw Error('Local inference service is unavailable');
  let result; try { result = await response.json(); } catch { throw Error('Local inference model inventory is invalid'); }
  const names = new Set((result.models || []).map(model => model.name));
  for (const name of [config.model,config.embeddingModel]) if (!names.has(name) && !names.has(`${name}:latest`)) throw Error('A configured local inference model is missing');
}

export async function workerHealth(state, port) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw Error('Invalid worker health port');
  const server = createServer((req,res) => {
    const healthy = state.ready && !state.stopping && Date.now()-state.lastActivity < 900000;
    res.writeHead(req.url === '/health' && healthy ? 200 : 503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ status: healthy && req.url === '/health' ? 'ok' : 'unavailable' }));
  });
  await new Promise((resolve,reject) => { server.once('error',reject); server.listen(port,'127.0.0.1',resolve); });
  return server;
}

export async function runWorker({ pool, processJob, maintenance, signal, state, reportError, pollMs = 1000 }) {
  let lastMaintenance = 0;
  while (!signal.aborted) {
    try {
      state.lastActivity = Date.now();
      if (maintenance && Date.now()-lastMaintenance >= 30000) { await maintenance(); lastMaintenance = Date.now(); }
      if (signal.aborted) break;
      const worked = await processJob(pool, { signal, onHeartbeat: () => { state.lastActivity = Date.now(); } });
      state.lastActivity = Date.now();
      if (!worked) await delay(pollMs,undefined,{ signal });
    } catch (error) {
      if (signal.aborted) break;
      reportError(error); state.lastActivity = Date.now();
      try { await delay(2000,undefined,{ signal }); } catch { break; }
    }
  }
}
