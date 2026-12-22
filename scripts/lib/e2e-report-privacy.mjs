import { readFile, writeFile, readdir } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { parse } from 'dotenv';
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { existingQaEnvironment } from './existing-qa.js';

export function artifactDirectory(value) {
  const path = resolve(value), parent = resolve('tmp/e2e-artifacts') + sep;
  if (!path.startsWith(parent) || path === resolve('tmp/e2e-artifacts')) throw Error('Privacy processing must stay inside one generated browser run');
  return path;
}

export async function privateValues({ env = process.env, readFileImpl = readFile, loadQa = existingQaEnvironment } = {}) {
  let file = {};
  try { file = parse(await readFileImpl(env.DOTENV_CONFIG_PATH || '.env')); }
  catch (error) { if (error.code !== 'ENOENT') throw Error('Could not load private QA report redaction configuration'); }
  const configuration = { ...file, ...env };
  if (configuration.E2E_QA_CONFIG) {
    let config;
    try { config = JSON.parse((await readFileImpl(configuration.E2E_QA_CONFIG)).toString().replace(/^\uFEFF/, '')); }
    catch { throw new Error('Private browser redaction configuration is unavailable'); }
    if (config.credentialFile) {
      if (configuration.OLLAMA_QA_CREDENTIAL_FILE && configuration.OLLAMA_QA_CREDENTIAL_FILE !== config.credentialFile) throw new Error('Conflicting private redaction credential sources');
      configuration.OLLAMA_QA_CREDENTIAL_FILE = config.credentialFile;
    }
  }
  if (configuration.OLLAMA_QA_CREDENTIAL_FILE) {
    try { Object.assign(configuration, await loadQa(configuration)); }
    catch { throw new Error('Private QA credential redaction is unavailable'); }
  }
  const values = Object.entries(configuration)
    .filter(([key, value]) => /PASSWORD|SECRET|TOKEN|API_KEY|ACCESS_KEY|DATABASE_URL/.test(key) && typeof value === 'string' && value.length >= 8)
    .map(([, value]) => value);
  // Optional private values for reviewing old artifacts after credentials have
  // changed. Never recover secrets by parsing application or test source code.
  if (configuration.E2E_REPORT_REDACTION_VALUES) {
    let historical;
    try { historical = JSON.parse(configuration.E2E_REPORT_REDACTION_VALUES); }
    catch { throw new Error('Invalid private report redaction configuration'); }
    if (!Array.isArray(historical) || historical.some(value => typeof value !== 'string' || value.length < 8)) throw new Error('Invalid private report redaction configuration');
    values.push(...historical);
  }
  return [...new Set(values)];
}

// Playwright HTML embeds a ZIP of test steps. Plain-text searches alone miss
// password values in API step titles. Preserve outcomes/assets; redact values.
export function redactArtifactData(input, secrets, depth = 0) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (depth > 8) throw Error('Unexpected nested browser report archive');
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 3 && bytes[3] === 4) {
    const archive = unzipSync(bytes); let changed = false;
    for (const [name, data] of Object.entries(archive)) {
      if (/\.(png|jpeg|jpg|webp|woff2?|ttf)$/i.test(name)) continue;
      const next = redactArtifactData(data, secrets, depth + 1);
      if (next.changed) { archive[name] = next.data; changed = true; }
    }
    return { data: changed ? zipSync(archive, { level: 6 }) : bytes, changed };
  }
  const original = strFromU8(bytes);
  const replacements = [...new Set(secrets.filter(value => value.length >= 8).flatMap(value => [value, JSON.stringify(value).slice(1, -1), encodeURIComponent(value)]))].sort((a, b) => b.length - a.length);
  const redact = value => replacements.reduce((text, secret) => text.replaceAll(secret, '[REDACTED]'), value);
  let text = redact(original);
  text = text.replace(/data:application\/zip;base64,([A-Za-z0-9+/=]+)/g, (match, encoded) => {
    const next = redactArtifactData(Buffer.from(encoded, 'base64'), secrets, depth + 1);
    return next.changed ? `data:application/zip;base64,${Buffer.from(next.data).toString('base64')}` : match;
  });
  // JSON attachments may themselves be base64-encoded JSON/text.
  if (/^\s*[\[{]/.test(text)) {
    let object; try { object = JSON.parse(text); } catch {}
    let attachmentsChanged = false;
    const walk = value => {
      if (!value || typeof value !== 'object') return;
      if (typeof value.body === 'string' && typeof value.contentType === 'string') {
        const next = redactArtifactData(Buffer.from(value.body, 'base64'), secrets, depth + 1);
        if (next.changed) { value.body = Buffer.from(next.data).toString('base64'); attachmentsChanged = true; }
      }
      for (const child of Object.values(value)) if (typeof child === 'object') walk(child);
    };
    if (object) walk(object);
    if (attachmentsChanged) text = JSON.stringify(object);
  }
  return { data: text === original ? bytes : strToU8(text), changed: text !== original };
}

export async function sanitizeRun(value, secrets = null) {
  const directory = artifactDirectory(value), values = secrets || await privateValues();
  const changedFiles = [];
  async function visit(path) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const file = resolve(path, entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (!/\.(png|jpeg|jpg|webp|woff2?|ttf)$/i.test(entry.name)) {
        const result = redactArtifactData(await readFile(file), values);
        if (result.changed) { await writeFile(file, result.data); changedFiles.push(file); }
      }
    }
  }
  await visit(directory);
  return { changedFiles, credentialValuesPrinted: false };
}
