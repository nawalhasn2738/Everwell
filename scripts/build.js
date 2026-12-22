import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import ejs from 'ejs';

async function files(directory) {
  const output = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await files(path)); else output.push(path);
  }
  return output;
}
const sourceFiles = (await Promise.all(['src', 'public', 'scripts', 'api'].map(files))).flat();
let javascript = 0, templates = 0;
for (const file of sourceFiles.sort()) {
  if (file.endsWith('.js')) {
    const check = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (check.status !== 0) throw new Error(`JavaScript syntax check failed: ${file}\n${check.stderr || check.error?.code || ''}`);
    javascript++;
  } else if (file.endsWith('.ejs')) {
    ejs.compile(await readFile(file, 'utf8'), { filename: file });
    templates++;
  }
}
const types = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--project', 'tsconfig.json'], { encoding: 'utf8' });
if (types.status !== 0) throw new Error(`Neon policy/function type check failed:\n${types.stdout || types.stderr || types.error?.code || ''}`);
console.log(`Build passed: ${javascript} JavaScript modules, ${templates} EJS templates, Neon policy and function types. Express runs native JavaScript; no client bundler is required.`);
