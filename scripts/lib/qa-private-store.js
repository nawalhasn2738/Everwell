import fs from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { parse } from 'dotenv';
import { QA, qaError, requireQaIdentity } from './qa-identity.js';

const windowsScript = String.raw`
$ErrorActionPreference='Stop'
try {
  $r=[Console]::In.ReadToEnd() | ConvertFrom-Json
  $sid=[Security.Principal.WindowsIdentity]::GetCurrent().User
  if ($r.action -eq 'protect' -or $r.action -eq 'unprotect') {
    Add-Type -AssemblyName System.Security
    $bytes=[Convert]::FromBase64String($r.bytes)
    if ($r.action -eq 'protect') { $out=[Security.Cryptography.ProtectedData]::Protect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser) }
    else { $out=[Security.Cryptography.ProtectedData]::Unprotect($bytes,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser) }
    [Console]::Out.Write([Convert]::ToBase64String($out))
  } else {
    if ($r.action -eq 'restrict-new-directory') {
      $acl=New-Object Security.AccessControl.DirectorySecurity
      $acl.SetOwner($sid); $acl.SetAccessRuleProtection($true,$false)
      $rule=New-Object Security.AccessControl.FileSystemAccessRule($sid,'FullControl','ContainerInherit,ObjectInherit','None','Allow')
      $acl.AddAccessRule($rule); Set-Acl -LiteralPath $r.path -AclObject $acl
    }
    $acl=Get-Acl -LiteralPath $r.path
    $allowed=@($sid.Value,'S-1-5-18','S-1-5-32-544')
    $bad=@($acl.Access | Where-Object { $_.AccessControlType -eq 'Allow' -and $_.IdentityReference.Translate([Security.Principal.SecurityIdentifier]).Value -notin $allowed })
    if ($bad.Count -gt 0) { throw 'ACL_REJECTED' }
    [Console]::Out.Write('ok')
  }
} catch { [Console]::Error.Write('PRIVATE_STORAGE_OPERATION_FAILED'); exit 1 }
`;
// execFile does not have an input option: feed stdin explicitly, never a secret
// argument, inherited stdio, shell interpolation, script file, or debug logger.
async function windows(request) {
  if (process.platform !== 'win32') throw qaError('WINDOWS_DPAPI_REQUIRED');
  return new Promise((accept, reject) => {
    const child = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', windowsScript], { windowsHide: true, maxBuffer: 4 * 1024 * 1024, timeout: 20000 }, (error, stdout) => error ? reject(qaError('PRIVATE_STORAGE_OPERATION_FAILED')) : accept(stdout.trim()));
    child.on('error', () => reject(qaError('PRIVATE_STORAGE_OPERATION_FAILED')));
    child.stdin.on('error', () => reject(qaError('PRIVATE_STORAGE_OPERATION_FAILED')));
    child.stdin.end(JSON.stringify(request));
  });
}
export async function assertPrivatePath(path) {
  const info = await fs.lstat(path);
  if (info.isSymbolicLink()) throw qaError('PRIVATE_SYMLINK_REJECTED');
  await windows({ action: 'check-acl', path: resolve(path) });
}
export function credentialPath(root, file = 'tmp/qa-secrets/credentials.dpapi.json') {
  const base = resolve(root, 'tmp/qa-secrets'), value = resolve(root, file);
  if (dirname(value) !== base || basename(value) !== 'credentials.dpapi.json') throw qaError('PRIVATE_STORE_PATH_REJECTED');
  return value;
}
async function readOptional(path) { try { return await fs.readFile(path); } catch (e) { if (e.code === 'ENOENT') return null; throw qaError('PRIVATE_FILE_READ_FAILED'); } }
async function atomic(path, bytes, expected) {
  await assertPrivatePath(dirname(path));
  const prior = await readOptional(path);
  if (prior) await assertPrivatePath(path);
  if ((prior?.toString('base64') ?? null) !== (expected?.toString('base64') ?? null)) throw qaError('PRIVATE_FILE_CONCURRENT_CHANGE');
  const temp = resolve(dirname(path), `.${basename(path)}.${randomUUID()}.pending`);
  let handle, created = false;
  try {
    handle = await fs.open(temp, 'wx', 0o600); created = true; await handle.writeFile(bytes); await handle.sync(); await handle.close(); handle = null;
    await assertPrivatePath(temp);
    const current = await readOptional(path);
    if ((current?.toString('base64') ?? null) !== (expected?.toString('base64') ?? null)) throw qaError('PRIVATE_FILE_CONCURRENT_CHANGE');
    await fs.rename(temp, path);
  } finally { if (handle) await handle.close(); if (created) await fs.unlink(temp).catch(e => { if (e.code !== 'ENOENT') throw qaError('PRIVATE_TEMP_CLEANUP_FAILED'); }); }
}
export function parsePrivateEnv(text) {
  const keys = [...text.matchAll(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)].map(m => m[1]);
  if (new Set(keys).size !== keys.length) throw qaError('AMBIGUOUS_PRIVATE_ENV');
  return parse(text);
}
export async function createPrivateStore(root, { publicationPreflight = async () => {} } = {}) {
  const file = credentialPath(root), dir = dirname(file);
  let expected, lock;
  return {
    file,
    async preflight() {
      const rootPath = resolve(root), tmp = resolve(root, 'tmp');
      if (await fs.realpath(rootPath) !== rootPath || await fs.realpath(tmp) !== tmp) throw qaError('PRIVATE_PARENT_SYMLINK_REJECTED');
      try { await fs.mkdir(dir); await windows({ action: 'restrict-new-directory', path: dir }); }
      catch (e) { if (e.code !== 'EEXIST') throw qaError('PRIVATE_DIRECTORY_SETUP_FAILED'); }
      await assertPrivatePath(dir);
      // Check DPAPI is available with disposable bytes before making a request.
      const probe = Buffer.from(randomUUID()), encrypted = await windows({ action: 'protect', bytes: probe.toString('base64') });
      const plain = await windows({ action: 'unprotect', bytes: encrypted });
      if (!Buffer.from(plain, 'base64').equals(probe)) throw qaError('DPAPI_PREFLIGHT_FAILED');
      await publicationPreflight();
      try { lock = await fs.open(resolve(dir, 'rotation.lock'), 'wx', 0o600); } catch { throw qaError('PRIVATE_STORE_LOCKED'); }
      expected = await readOptional(file);
      if (expected) await assertPrivatePath(file);
    },
    async load() { return expected ? decrypt(expected) : null; },
    async save(state) {
      if (!lock) throw qaError('PRIVATE_STORE_NOT_LOCKED');
      requireQaIdentity(state.target);
      const protectedBytes = await windows({ action: 'protect', bytes: Buffer.from(JSON.stringify(state)).toString('base64') });
      const bytes = Buffer.from(JSON.stringify({ format: 'everwell-qa-dpapi-current-user-v1', protectedBytes }) + '\n');
      await atomic(file, bytes, expected); expected = bytes;
    },
    async close() { if (lock) { await lock.close(); lock = null; await fs.unlink(resolve(dir, 'rotation.lock')); } },
  };
}
async function decrypt(bytes) {
  let envelope;
  try { envelope = JSON.parse(bytes); } catch { throw qaError('PRIVATE_STORE_FORMAT_REJECTED'); }
  if (envelope.format !== 'everwell-qa-dpapi-current-user-v1' || typeof envelope.protectedBytes !== 'string') throw qaError('PRIVATE_STORE_FORMAT_REJECTED');
  try {
    const state = JSON.parse(Buffer.from(await windows({ action: 'unprotect', bytes: envelope.protectedBytes }), 'base64'));
    requireQaIdentity(state.target); return state;
  } catch { throw qaError('PRIVATE_STORE_DECRYPT_FAILED'); }
}
export async function readQaCredentialStore(root, file) {
  const value = credentialPath(root, file);
  await assertPrivatePath(dirname(value)); await assertPrivatePath(value);
  const state = await decrypt(await fs.readFile(value));
  if (state.status !== 'verified') throw qaError('QA_STORE_NOT_VERIFIED');
  return state;
}
export function publication(root) {
  const config = resolve(root, 'tmp/e2e/qa.local.json');
  const output = resolve(root, 'tmp/qa-secrets/browser.qa.json');
  let initial;
  const prepare = async () => {
    // Preserve mixed production/QA .env and the original private browser file.
    // Publish an explicit new QA config inside the owner-only DPAPI directory.
    const jsonBytes = await fs.readFile(config); let cfg;
    try { cfg = JSON.parse(jsonBytes.toString().replace(/^\uFEFF/, '')); } catch { throw qaError('PRIVATE_BROWSER_CONFIG_REJECTED'); }
    requireQaIdentity(cfg.target);
    for (const key of ['target', 'project', 'branch', 'database', 'reuseExistingTestCredentials']) {
      if ([...jsonBytes.toString().matchAll(new RegExp('"' + key + '"\\s*:', 'g'))].length > 1) throw qaError('AMBIGUOUS_PRIVATE_BROWSER_CONFIG');
    }
    await assertPrivatePath(dirname(output));
    const prior = await readOptional(output);
    if (prior) {
      await assertPrivatePath(output);
      let old; try { old = JSON.parse(prior); } catch { throw qaError('PRIVATE_BROWSER_OUTPUT_CONFLICT'); }
      if (old.credentialFile !== 'tmp/qa-secrets/credentials.dpapi.json') throw qaError('PRIVATE_BROWSER_OUTPUT_CONFLICT');
      requireQaIdentity(old.target);
    }
    initial = { jsonBytes, prior };
  };
  return {
    preflight: prepare,
    async publish() {
      if (!initial) throw qaError('PUBLICATION_NOT_PREFLIGHTED');
      if (!(await fs.readFile(config)).equals(initial.jsonBytes)) throw qaError('PRIVATE_BROWSER_SOURCE_CHANGED');
      const cfg = JSON.parse(initial.jsonBytes.toString().replace(/^\uFEFF/, ''));
      const browser = Buffer.from(JSON.stringify({ ...cfg, reuseExistingTestCredentials: false, credentialFile: 'tmp/qa-secrets/credentials.dpapi.json' }, null, 2) + '\n');
      await atomic(output, browser, initial.prior); initial.prior = browser;
    },
  };
}
