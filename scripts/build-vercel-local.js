import fs from 'node:fs/promises';
import { resolve, join, dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { pipeline } from 'node:stream/promises';
import { createWriteStream } from 'node:fs';

// Official Node builder in a new secret-free staging tree. No Vercel account,
// link, pull, environment mutation, deployment or database access is involved.
const root = resolve('tmp/vercel-build', randomUUID()), stage = join(root, 'app');
await fs.mkdir(stage, { recursive: true });
const files = [];
async function copy(relative) {
  const info = await fs.lstat(relative);
  if (info.isSymbolicLink()) throw Error('Unexpected source symlink');
  if (info.isDirectory()) for (const entry of await fs.readdir(relative)) await copy(join(relative, entry));
  else { const destination = join(stage, relative); await fs.mkdir(dirname(destination), { recursive: true }); await fs.copyFile(relative, destination, fs.constants.COPYFILE_EXCL); files.push(relative.replaceAll('\\', '/')); }
}
for (const path of ['src', 'api', 'config/playbook.v1.json', 'config/deployment-targets.json', 'public', 'package.json', 'package-lock.json']) await copy(path);
const env = { ...process.env, DOTENV_CONFIG_PATH: join(stage, 'absent.env') };
for (const key of Object.keys(env)) if (/DATABASE_URL|PASSWORD|SECRET|TOKEN|API_KEY|ACCESS_KEY|^NEON_|^E2E_/.test(key)) delete env[key];
const installArgs = ['ci', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'];
const npmCli = process.platform === 'win32' ? join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js') : null;
await promisify(execFile)(npmCli ? process.execPath : 'npm', npmCli ? [npmCli, ...installArgs] : installArgs, { cwd: stage, env, windowsHide: true, timeout: 240000, maxBuffer: 1024 * 1024 });
const require = createRequire(import.meta.url), builder = require('@vercel/node');
const utils = require(require.resolve('@vercel/build-utils', { paths: [dirname(require.resolve('@vercel/node'))] }));
// download() copies into workPath: source references must point at the original
// read-only inputs, not at its destination (which would truncate a self-copy).
const input = Object.fromEntries(files.map(path => [path, new utils.FileFsRef({ fsPath: resolve(path) })]));
const config = JSON.parse(await fs.readFile('vercel.json', 'utf8'));
const result = await builder.build({ files: input, entrypoint: 'api/index.js', workPath: stage, repoRootPath: stage,
  config: { ...config.functions['api/index.js'], functions: { 'api/index.js': { installCommand: '' } }, projectSettings: { nodeVersion: '24.x' } }, meta: { isDev: false, env: {}, buildEnv: {} } });
const output = result.output, names = Object.keys(output.files || {});
const required = ['src/views/login.ejs', 'src/views/results.ejs', 'config/playbook.v1.json', 'config/deployment-targets.json', 'public/app.css', 'public/direct-upload.js'];
const missing = required.filter(path => !names.some(name => name.replaceAll('\\', '/').endsWith(path)));
const privateFiles = names.filter(path => /(?:^|\/)(?:\.env(?:\.|$)|\.neon(?:\/|$)|tmp\/qa-secrets|\.git\/|uploads\/)/.test(path));
if (missing.length || privateFiles.length) throw Error('Function packaging boundary failed');
if (output.runtime !== 'nodejs24.x') throw Error('Function runtime differs from the tested Node 24 baseline');
const bundle = join(root, 'function'); await fs.mkdir(bundle);
for (const [name, file] of Object.entries(output.files)) {
  const destination = resolve(bundle, name);
  if (!destination.startsWith(bundle + (process.platform === 'win32' ? '\\' : '/'))) throw Error('Function output path escapes its generated directory');
  await fs.mkdir(dirname(destination), { recursive: true });
  await pipeline(await file.toStream(), createWriteStream(destination, { flags: 'wx' }));
}
const verification = join(root, 'verify-entry.mjs');
await fs.writeFile(verification, `import assert from 'node:assert/strict';\nimport request from ${JSON.stringify(pathToFileURL(require.resolve('supertest')).href)};\nconst imported=await import(${JSON.stringify(pathToFileURL(join(bundle, output.handler)).href)});\nconst handler=imported.default;assert.equal(typeof handler,'function');\nfor(const path of ['/health','/login']){const response=await request(handler).get(path).expect(503);assert.deepEqual(response.body,{status:'unavailable'});}\nawait handler.close?.();console.log('compiled unconfigured routes fail closed');\n`, { flag: 'wx' });
await promisify(execFile)(process.execPath, [verification], { cwd: bundle, env: { ...env, NODE_ENV: 'production' }, windowsHide: true, timeout: 30000, maxBuffer: 1024 * 1024 });
const report = { builder: '@vercel/node 43.0.0', runtime: output.runtime, handler: output.handler, functionFiles: names.length, requiredAssets: required, missing, privateFiles,
  compiledEntryRouteChecks: { healthWithoutConfiguration: 503, loginWithoutConfiguration: 503, passed: true },
  rewrites: config.rewrites, maxDuration: config.functions['api/index.js'].maxDuration, stage, deployed: false, linked: false, hostedOperations: 0, boundary: 'Official Node function build and fail-closed compiled routes only; configured production workflow/deployment remain gated.' };
await fs.writeFile(join(root, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
