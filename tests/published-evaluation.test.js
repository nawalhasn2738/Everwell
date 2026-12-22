import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,copyFile,readFile,writeFile,symlink,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {resolve,join,dirname,sep} from 'node:path';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';

test('published baseline scores and generates its report without private caches, credentials or Ollama',async()=>{
  const root=resolve('.'),dir=await mkdtemp(join(tmpdir(),'everwell-published-evaluation-'));
  try{
    const files=[...new Set([...execFileSync('git',['ls-tree','-r','--name-only','-z','HEAD'],{cwd:root,encoding:'utf8'}).split('\0').filter(f=>/^(scripts|src|evaluation|examples|config)\//.test(f)||f==='package.json'),'scripts/lib/followup-report.js','scripts/lib/execution-report.js','scripts/lib/results-summary.js','scripts/lib/requirements-signoff.js','src/analysis/classify-responses.js','src/analysis/finalize-classifications.js'])];
    // Include new modules in the uncommitted candidate copy; all baseline
    // artifacts and the offline/no-private-cache assertions remain unchanged.
    files.push('src/analysis/provenance.js', 'src/analysis/source-policy.js','src/analysis/membership-review.js', 'src/analysis/embedding-task.js');
    for(const file of files){
      await mkdir(dirname(join(dir,file)),{recursive:true});
      if(file.startsWith('evaluation/'))await writeFile(join(dir,file),execFileSync('git',['show',`HEAD:${file}`],{cwd:root,maxBuffer:20*1024*1024}));
      else await copyFile(join(root,file),join(dir,file));
    }
    // Use the committed source bytes, so platform Git normalization cannot be
    // hidden by copying an uncommitted local dataset into this test.
    await writeFile(join(dir,'examples/synthetic-survey.csv'),execFileSync('git',['show','HEAD:examples/synthetic-survey.csv'],{cwd:root}));
    await writeFile(join(dir,'examples/adversarial-cases.json'),execFileSync('git',['show','HEAD:examples/adversarial-cases.json'],{cwd:root}));
    await mkdir(join(dir,'docs'));
    const manifest=JSON.parse(await readFile(join(dir,'evaluation/live-local-ollama-qwen2.5_7b-instruct-nomic-embed-text-768d-latest.json'),'utf8'));
    const expected=JSON.parse(await readFile(join(dir,'evaluation',manifest.files.metrics),'utf8'));
    await symlink(join(root,'node_modules'),join(dir,'node_modules'),'junction');
    await assert.rejects(access(join(dir,'.env')));await assert.rejects(access(join(dir,'tmp')));await assert.rejects(access(join(dir,'evaluation/diagnostics')));
    const env={...process.env,LLM_PROVIDER:'ollama',OLLAMA_BASE_URL:'http://127.0.0.1:1',OLLAMA_LLM_MODEL:'qwen2.5:7b-instruct',OLLAMA_EMBEDDING_MODEL:'nomic-embed-text',EMBEDDING_DIMENSIONS:'768',OPENAI_API_KEY:''};
    const run=promisify(execFile);
    await run(process.execPath,['scripts/evaluate.js','--score'],{cwd:dir,env,timeout:30000,maxBuffer:2*1024*1024});
    await run(process.execPath,['scripts/generate-results.js'],{cwd:dir,env,timeout:30000,maxBuffer:1024*1024});
    const summary=await readFile(join(dir,'docs/RESULTS.md'),'utf8'),appendix=await readFile(join(dir,'docs/RESULTS_APPENDIX.md'),'utf8'),report=summary+'\n'+appendix;
    assert.ok(summary.split('\n').length<180,'The readable summary must stay concise');
    const actual=JSON.parse(await readFile(join(dir,'evaluation',manifest.files.metrics),'utf8'));
    assert.deepEqual(actual.categories,expected.categories);assert.equal(actual.sentimentAccuracy,expected.sentimentAccuracy);
    assert.ok(report.includes((actual.sentimentAccuracy*100).toFixed(2)+'%'));
    for(const category of actual.categories)for(const id of [...category.falsePositiveIds,...category.falseNegativeIds])assert.ok(report.includes(id));
    assert.match(report,/not measured/);await assert.rejects(access(join(dir,'tmp')));
  }finally{
    const resolved=resolve(dir),allowed=resolve(tmpdir())+sep;
    assert.ok(resolved.startsWith(allowed)&&resolved!==resolve(tmpdir()),'Cleanup must stay inside the generated temporary directory');
    await rm(resolved,{recursive:true,force:true});
  }
});
