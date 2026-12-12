// @vitest-environment node
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync, realpathSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';

// A workflow journal plus each agent's transcript; agents finish in entry order unless `at` gives a time.
let clock=Date.parse('2026-10-14T00:00:00Z');
function writeJournal(journal,entries,at={}){
 writeFileSync(journal,entries.map(JSON.stringify).join('\n'));
 for(const e of entries) if(e.type==='result') writeFileSync(join(dirname(journal),`agent-${e.agentId}.jsonl`),JSON.stringify({timestamp:new Date(at[e.agentId]??(clock+=1000)).toISOString()}));
}

test('publishSet never replaces conflicts and requires exact readback before availability', async () => {
 const { publishSet } = await import('./publish-set.mjs');
 const objects=new Map([['explanations/ib-hl/q.json','old']]);
 let writes=0;const receipts=[];
 const store={putIfAbsent:async(key,body)=>{if(objects.has(key)){const e=new Error('exists');e.name='PreconditionFailed';throw e;}writes++;objects.set(key,body);},get:async key=>objects.get(key)};
 const expected=[{key:'explanations/ib-hl/q.json',body:'new'}];
 await assert.rejects(publishSet(expected,store,{apply:true,receipt:r=>receipts.push(structuredClone(r))}),/read-back|conflict/i);
 assert.equal(objects.get(expected[0].key),'old');assert.equal(writes,0);
 assert.equal(receipts.at(-1).complete,false);
 const good=[{key:'explanations/ib-hl/new.json',body:'new'}];
 const result=await publishSet(good,store,{apply:true,receipt:r=>receipts.push(structuredClone(r))});
 assert.deepEqual(result,good.map(x=>x.key));assert.equal(receipts.at(-1).complete,true);
 assert.equal(receipts.at(-1).expected.length,1);assert.equal(receipts.at(-1).expected[0].sha256.length,64);
});
test('read-back failure holds a successful subset and persists incomplete evidence', async () => {
 const { publishSet } = await import('./publish-set.mjs');
 const receipts=[];let puts=0;
 const store={putIfAbsent:async()=>{puts++;},get:async key=>{if(key.endsWith('bad.json'))throw new Error('missing');return 'ok';}};
 await assert.rejects(publishSet([{key:'good.json',body:'ok'},{key:'bad.json',body:'ok'}],store,{apply:true,receipt:r=>receipts.push(structuredClone(r))}),/availability unchanged/);
 assert.equal(puts,2);assert.deepEqual(receipts.at(-1).verified,['good.json']);assert.equal(receipts.at(-1).failed[0].key,'bad.json');assert.equal(receipts.at(-1).complete,false);
});

test('local reader rejects traversal and a symlinked explanation file', async () => {
 const { loadLocalPath } = await import('./local-files.mjs');
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'explanation-path-'));
 mkdirSync(join(dir,'root'));writeFileSync(join(dir,'outside.json'),'{}');
 symlinkSync(join(dir,'outside.json'),join(dir,'root/link.json'));
 assert.throws(()=>loadLocalPath(join(dir,'root'),join(dir,'outside.json')),/Unsafe/);
 assert.throws(()=>loadLocalPath(join(dir,'root'),join(dir,'root/link.json')),/symlink/);
});

const script = join(import.meta.dirname, 'publish.mjs');

function replayFixture(entries, previous, { singleBank = false, expectStatus = 0 } = {}) {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-provenance-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 writeFileSync(join(dir,id+'.json'),'{}');
 if(previous) writeFileSync(join(dir,'_ledger.json'),JSON.stringify(previous));
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');writeJournal(journal,entries);
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,...(singleBank?['--single-bank-journal']:[]),journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,expectStatus,run.stderr);
 if(expectStatus!==0) return {run};
 return {projects,dir,id,ledger:JSON.parse(readFileSync(join(dir,'_ledger.json')))};
}
function outcome(label, bank) {
 return [{type:'started',agentId:'a',label},{type:'result',agentId:'a',result:{results:[{questionId:'2025-may-tz1-p1-q1',...(bank===undefined?{}:{bank}),verdict:'pass',issues:[]}]}}];
}
test('ambiguous or conflicting bank evidence cannot settle a row', () => {
 for(const [label,bank] of [['verify-q',undefined],['verify unknown v0',undefined],['verify ib-ai-sl v0','ib-hl'],['verify ib-hl v0','ib-ai-sl'],['verify-q','unknown']]) {
  const {ledger}=replayFixture(outcome(label,bank));
  assert.equal(ledger.rows[0].status,'needs-verify',`${label}/${bank}`);
 }
});
test('legacy passes are not inherited without scoped rematerialization', () => {
 const id='2025-may-tz1-p1-q1';
 const {ledger}=replayFixture([], {bank:'ib-hl',rows:[{questionId:id,status:'pass'}]});
 assert.equal(ledger.rows[0].status,'needs-verify');
});
test('publisher refuses legacy passes and header-only upgrades before reading content', () => {
 const {projects,dir,id}=replayFixture([]);
 const doc={schemaVersion:1,bank:'ib-hl',questionId:id,totalMarks:5,parts:[{label:'',marks:5,approach:'Test',answer:'Test',steps:[{text:'Test',marks:['B5']}]}]};
 writeFileSync(join(dir,id+'.json'),JSON.stringify(doc));
 for(const header of [{},{bankEvidenceVersion:1}]) {
  writeFileSync(join(dir,'_ledger.json'),JSON.stringify({bank:'ib-hl',...header,rows:[{questionId:id,status:'pass'}]}));
  const run=spawnSync(process.execPath,[script,'--bank','ib-hl'],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/0 publishable, 1 held back/);
  assert.match(run.stdout,/bank-scoped replay required/);
 }
});

test('scoped replay explicitly rematerializes legacy rows and remains publishable', () => {
 const id='2025-may-tz1-p1-q1';
 const {projects,dir,ledger}=replayFixture(outcome('verify ib-hl v0'),{bank:'ib-hl',rows:[{questionId:id,status:'pass'}]});
 assert.equal(ledger.bankEvidenceVersion,1);assert.equal(ledger.rows[0].bankEvidenceVersion,1);assert.equal(ledger.rows[0].bank,'ib-hl');
 assert.equal(replayFixture([],ledger).ledger.rows[0].status,'pass');
 writeFileSync(join(dir,id+'.json'),JSON.stringify({schemaVersion:1,bank:'ib-hl',questionId:id,totalMarks:5,parts:[{label:'',marks:5,approach:'Test',answer:'Test',steps:[{text:'Test',marks:['B5']}]}]}));
 const run=spawnSync(process.execPath,[script,'--bank','ib-hl'],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/1 publishable, 0 held back/);
});
test('subset replay never upgrades unproven rows outside its manifest', () => {
 const other='2025-may-tz1-p1-q2';
 for(const header of [{},{bankEvidenceVersion:1}]) {
  const {ledger}=replayFixture(outcome('verify ib-hl v0'),{bank:'ib-hl',...header,rows:[{questionId:other,status:'pass',...(header.bankEvidenceVersion?{}:{bank:'ib-hl',bankEvidenceVersion:1})}]});
  assert.equal(ledger.rows.find(r=>r.questionId===other).bankEvidenceVersion,undefined);
 }
});
test('unbanked repair and recheck cannot replace a scoped failure', () => {
 const id='2025-may-tz1-p1-q1';
 const entries=[{type:'started',agentId:'v',label:'verify ib-hl v0'},{type:'result',agentId:'v',result:{results:[{questionId:id,verdict:'fail',issues:[]}]}}];
 for(const label of ['fix-q','re-verify-q']) {
  const result={questionId:id,verdict:'pass',issues:[],fixed:true,validatorPassed:true};
  const {ledger}=replayFixture([...entries,{type:'started',agentId:'x',label},{type:'result',agentId:'x',result:{results:[result]}}]);
  assert.equal(ledger.rows[0].status,'needs-fix');
 }
});

test('explicit row bank or matching label bank remains legitimate evidence', () => {
 for(const [label,bank] of [['verify-q','ib-hl'],['verify ib-hl v0',undefined],['verify ib-hl v0','ib-hl']]) {
  assert.equal(replayFixture(outcome(label,bank)).ledger.rows[0].status,'pass');
 }
});

test('latest failed review supersedes previous ledger pass', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 writeFileSync(join(dir,'_ledger.json'),JSON.stringify({bank:'ib-hl',rows:[{questionId:id,status:'pass'}]}));
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');
 writeJournal(journal,[{type:'started',agentId:'a',label:'verify ib-hl v0'},{type:'result',agentId:'a',result:{results:[{questionId:id,verdict:'fail',issues:[{severity:'critical',part:'a',problem:'wrong'}]}]}}]);
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);
 assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows[0].status,'needs-fix');
});
test('later failed verification cannot be hidden by an older passing recheck', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');
 writeJournal(journal,[{type:'started',agentId:'old',label:'re-verify ib-hl v0'},{type:'result',agentId:'old',result:{results:[{questionId:id,verdict:'pass',issues:[]}]}},{type:'started',agentId:'new',label:'verify ib-hl v0'},{type:'result',agentId:'new',result:{results:[{questionId:id,verdict:'fail',issues:[{severity:'critical',part:'a',problem:'wrong'}]}]}}]);
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);
 assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows[0].status,'needs-fix');
});

test('journal outcomes from another bank cannot settle a shared question ID', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-ai-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-ai-hl',tasks:[{bank:'ib-ai-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');
 writeJournal(journal,[{type:'started',agentId:'hl',label:'verify ib-ai-hl v0'},{type:'result',agentId:'hl',result:{results:[{questionId:id,verdict:'fail',issues:[{severity:'critical',part:'a',problem:'wrong'}]}]}},{type:'started',agentId:'sl',label:'verify ib-ai-sl v0'},{type:'result',agentId:'sl',result:{results:[{questionId:id,verdict:'pass',issues:[]}]}}]);
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-ai-hl','--manifest',manifest,journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);
 assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows[0].status,'needs-fix');
});

test('a claimed minor repair whose validator failed is held for review', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');
 writeJournal(journal,[{type:'started',agentId:'v',label:'verify ib-hl v0'},{type:'result',agentId:'v',result:{results:[{questionId:id,verdict:'fix',issues:[{severity:'minor',part:'a',problem:'typo'}]}]}},{type:'started',agentId:'f',label:'fix ib-hl f0'},{type:'result',agentId:'f',result:{results:[{questionId:id,fixed:true,validatorPassed:false}]}}]);
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);
 assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows[0].status,'review');
});

test('a subset manifest does not discard previously verified bank rows', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1',other='2025-may-tz1-p1-q2';
 writeFileSync(join(dir,'_ledger.json'),JSON.stringify({bank:'ib-hl',bankEvidenceVersion:1,rows:[{questionId:other,status:'pass',bank:'ib-hl',bankEvidenceVersion:1}]}));
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);
 assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows.find(r=>r.questionId===other)?.status,'pass');
});

test('ledger refuses a foreign-bank manifest before writing', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-ai-sl',tasks:[{bank:'ib-ai-sl',questionId:'2025-may-tz1-p1-q1'}]}));
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.notEqual(run.status,0);assert.match(run.stderr,/bank|manifest/i);
 assert.equal(existsSync(join(dir,'_ledger.json')),false);
});

test('publisher holds structurally valid files with wrong runtime marks', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-marks-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 writeFileSync(join(dir,'_ledger.json'),JSON.stringify({bank:'ib-hl',bankEvidenceVersion:1,rows:[{questionId:id,status:'pass',bank:'ib-hl',bankEvidenceVersion:1}]}));
 writeFileSync(join(dir,id+'.json'),JSON.stringify({schemaVersion:1,bank:'ib-hl',questionId:id,totalMarks:999,parts:[{label:'',marks:999,approach:'Test',answer:'Test',steps:[{text:'Test',marks:['B999']}]}]}));
 const run=spawnSync(process.execPath,[script,'--bank','ib-hl'],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.equal(run.status,0,run.stderr);assert.match(run.stdout,/0 publishable, 1 held back/);
});

test('publisher rejects a symlinked bank directory before reading private content', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-test-'));
 mkdirSync(join(projects,'research/explanations'),{recursive:true});
 const outside=join(projects,'outside');mkdirSync(outside);
 writeFileSync(join(outside,'_ledger.json'),JSON.stringify({bank:'ib-hl',rows:[]}));
 symlinkSync(outside,join(projects,'research/explanations/ib-hl'));
 const run=spawnSync(process.execPath,[script,'--bank','ib-hl'],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.notEqual(run.status,0,'must not trust a symlinked ancestor');
 assert.match(run.stderr,/symlink|canonical|Unsafe/i);
});

test('a declared single-bank journal settles its unlabelled results for that bank only', () => {
 const {ledger}=replayFixture(outcome('verify g3',undefined), undefined, {singleBank:true});
 assert.equal(ledger.rows[0].status,'pass');
 assert.equal(ledger.rows[0].bankEvidenceVersion,1);
 // The same unlabelled journal without the declaration is still not evidence.
 assert.equal(replayFixture(outcome('verify g3',undefined)).ledger.rows[0].status,'needs-verify');
});
test('a single-bank declaration is refused when the journal names another bank or its questions', () => {
 const {run}=replayFixture(outcome('verify ib-ai-sl v0',undefined), undefined, {singleBank:true,expectStatus:1});
 assert.match(run.stderr,/not single-bank/);
 const foreign=[{type:'started',agentId:'a',label:'verify g1'},{type:'result',agentId:'a',result:{results:[{questionId:'other-bank-q9',verdict:'pass',issues:[]}]}}];
 assert.match(replayFixture(foreign, undefined, {singleBank:true,expectStatus:1}).run.stderr,/not in ib-hl/);
});
test('--replace only accepts named IDs that are publishable now', () => {
 const {projects,dir,id}=replayFixture([]);
 const doc={schemaVersion:1,bank:'ib-hl',questionId:id,totalMarks:5,parts:[{label:'',marks:5,approach:'Test',answer:'Test',steps:[{text:'Test',marks:['B5']}]}]};
 writeFileSync(join(dir,id+'.json'),JSON.stringify(doc));
 const publish=(status, args)=>{
  writeFileSync(join(dir,'_ledger.json'),JSON.stringify({bank:'ib-hl',bankEvidenceVersion:1,rows:[{questionId:id,status,bank:'ib-hl',bankEvidenceVersion:1}]}));
  const env={...process.env,PPP_PROJECTS_ROOT:projects};
  for(const key of ['R2_ACCOUNT_ID','R2_SYNC_ACCESS_KEY_ID','R2_SYNC_SECRET_ACCESS_KEY']) delete env[key];
  return spawnSync(process.execPath,[script,'--bank','ib-hl',...args],{encoding:'utf8',env});
 };
 assert.match(publish('review',['--apply','--replace',id]).stderr,/not publishable/);
 assert.match(publish('pass-after-fix',['--replace',id]).stderr,/--replace needs --apply/);
 assert.match(publish('pass-after-fix',['--apply','--replace','unknown-id']).stderr,/not publishable/);
 // A correction passes the guard and only then needs storage credentials.
 const allowed=publish('pass-after-minor-fix',['--apply','--replace',id]);
 assert.doesNotMatch(allowed.stderr,/not publishable/);
 assert.match(allowed.stderr,/R2_ACCOUNT_ID/);
});
test('validate.mjs infers the expected bank and question from a file\'s location', () => {
 const root=mkdtempSync(join(realpathSync(tmpdir()),'explanation-validate-'));
 const dir=join(root,'ib-physics-hl');mkdirSync(dir);
 const id='2025-may-tz1-hl-p1a-q1';
 const doc={schemaVersion:1,bank:'ib-hl',questionId:id,totalMarks:1,parts:[{label:'',marks:1,approach:'Test',answer:'Test',steps:[{text:'Test',marks:['A1']}]}]};
 writeFileSync(join(dir,id+'.json'),JSON.stringify(doc));
 const run=()=>spawnSync(process.execPath,[join(import.meta.dirname,'validate.mjs'),join(dir,id+'.json')],{encoding:'utf8'});
 assert.match(run().stdout,/bank ib-hl != ib-physics-hl/);
 writeFileSync(join(dir,id+'.json'),JSON.stringify({...doc,bank:'ib-physics-hl'}));
 assert.match(run().stdout,/"failed":0/);
 // CBSE and A Level folders are checked the same way (a mismatched bank or question used to exit 0).
 for (const [bank,qid] of [['cbse-12-chemistry','cbse12c-2023-m-121-q32'],['a-level-maths-9709','9709-2024-s-p1-v1-q1']]) {
  const d=join(root,bank);mkdirSync(d);
  const f=join(d,qid+'.json');
  const v=(file)=>spawnSync(process.execPath,[join(import.meta.dirname,'validate.mjs'),file],{encoding:'utf8'}).stdout;
  writeFileSync(f,JSON.stringify({...doc,bank:'cbse-12-physics',questionId:qid}));
  assert.match(v(f),new RegExp(`bank cbse-12-physics != ${bank}`));
  writeFileSync(f,JSON.stringify({...doc,bank,questionId:'other-question'}));
  assert.match(v(f),new RegExp(`questionId other-question != ${qid}`));
 }
});
test('next.mjs plans near-shippable work first and stays within the agent budget', async () => {
 const { planJobs } = await import('./next.mjs');
 const plans=[{bank:'a',plan:{generate:[[1],[2],[3]],verify:[[4]],fix:[[5]]}},{bank:'b',plan:{generate:[[6]],verify:[[7],[8]],fix:[]}}];
 const all=planJobs(plans,100);
 assert.deepEqual(Object.fromEntries(all.counts),{a:{generate:3,verify:1,fix:1},b:{generate:1,verify:2,fix:0}});
 const tight=planJobs(plans,7);
 assert.deepEqual(Object.fromEntries(tight.counts),{a:{generate:0,verify:1,fix:1},b:{generate:0,verify:2,fix:0}});
 assert.ok(tight.spent<=7);
});
test('overlapping runs: the result that finished last wins, whatever order journals are given in', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 const dir=join(projects,'research/explanations/ib-hl');mkdirSync(dir,{recursive:true});
 const id='2025-may-tz1-p1-q1';
 writeFileSync(join(dir,`${id}.json`),'{}');
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 // The older run started first but its failing check finished after the newer run's pass.
 const older=join(projects,'older');const newer=join(projects,'newer');mkdirSync(older);mkdirSync(newer);
 writeJournal(join(older,'journal.jsonl'),[{type:'started',agentId:'o',label:'verify ib-hl v0'},{type:'result',agentId:'o',result:{results:[{questionId:id,verdict:'fail',issues:[{severity:'critical',part:'a',problem:'wrong'}]}]}}],{o:'2026-10-14T12:00:00Z'});
 writeJournal(join(newer,'journal.jsonl'),[{type:'started',agentId:'n',label:'verify ib-hl v0'},{type:'result',agentId:'n',result:{results:[{questionId:id,verdict:'pass',issues:[]}]}}],{n:'2026-10-14T11:00:00Z'});
 for(const order of [[older,newer],[newer,older]]){
  rmSync(join(dir,'_ledger.json'),{force:true});
  const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,...order.map(d=>join(d,'journal.jsonl'))],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
  assert.equal(run.status,0,run.stderr);
  assert.equal(JSON.parse(readFileSync(join(dir,'_ledger.json'))).rows[0].status,'needs-fix');
 }
});
test('a result that cannot be dated stops planning instead of being guessed into order', () => {
 const projects=mkdtempSync(join(realpathSync(tmpdir()),'explanation-ledger-'));
 mkdirSync(join(projects,'research/explanations/ib-hl'),{recursive:true});
 const id='2025-may-tz1-p1-q1';
 const manifest=join(projects,'manifest.json');writeFileSync(manifest,JSON.stringify({bank:'ib-hl',tasks:[{bank:'ib-hl',questionId:id}]}));
 const journal=join(projects,'journal.jsonl');
 writeFileSync(journal,[{type:'started',agentId:'x',label:'verify ib-hl v0'},{type:'result',agentId:'x',result:{results:[{questionId:id,verdict:'pass',issues:[]}]}}].map(JSON.stringify).join('\n'));
 const run=spawnSync(process.execPath,[join(import.meta.dirname,'ledger-from-journal.mjs'),'--bank','ib-hl','--manifest',manifest,journal],{encoding:'utf8',env:{...process.env,PPP_PROJECTS_ROOT:projects}});
 assert.notEqual(run.status,0);
 assert.match(run.stderr,/Cannot date/);
});
test('plans get unique names and an emitted plan is never rewritten', async () => {
 const { writePlan } = await import('./next.mjs');
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'explanation-plan-'));
 const first=writePlan(dir,'wave1',{generate:[['a']],verify:[],fix:[]});
 const bytes=readFileSync(first,'utf8');
 const second=writePlan(dir,'wave1',{generate:[['b'],['c']],verify:[],fix:[]});
 assert.notEqual(first,second);
 assert.equal(readFileSync(first,'utf8'),bytes);
});
test('prep reads the asset manifest it just generated, never a stale one with the same name', async () => {
 const { servedManifest } = await import('./prepare-batch.mjs');
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'explanation-assets-'));
 writeFileSync(join(dir,'igcse.preview.json'),JSON.stringify({q1:{questionAssetPaths:['igcse/questions/old.webp']}}));
 const fresh={q1:{questionAssetPaths:['igcse/repairs/new.webp']}};
 const generate=()=>{writeFileSync(join(dir,'igcse.preview.json'),JSON.stringify(fresh));return 'igcse: 1 questions -> igcse.preview.json\n';};
 assert.deepEqual(servedManifest('igcse',{dir,generate}),fresh);
 // A generator that writes nothing must not fall back to the stale file.
 writeFileSync(join(dir,'igcse.preview.json'),JSON.stringify({q1:{questionAssetPaths:['igcse/questions/old.webp']}}));
 assert.throws(()=>servedManifest('igcse',{dir,generate:()=>'igcse: not runnable in this environment, skipped\n'}),/not generated/);
});
test('an empty cached image never counts as downloaded', async () => {
 const { present } = await import('./prepare-batch.mjs');
 const dir=mkdtempSync(join(realpathSync(tmpdir()),'explanation-img-'));
 writeFileSync(join(dir,'empty.webp'),'');writeFileSync(join(dir,'real.webp'),'RIFF....WEBP');
 assert.equal(present(join(dir,'empty.webp')),false);
 assert.equal(present(join(dir,'real.webp')),true);
 assert.equal(present(join(dir,'absent.webp')),false);
});

test('mark codes must account for each part exactly, with science point labels counted once', async () => {
  const { validateExplanation, codeTotals } = await import('./validate.mjs');
  assert.deepEqual(codeTotals(['M1', 'M2', 'A1']), { coded: 4, ticks: 0 });
  assert.deepEqual(codeTotals(['M1', 'M2', 'M3'], { science: true }), { coded: 3, ticks: 0 });
  assert.deepEqual(codeTotals(['M2', 'A1'], { science: true }), { coded: 3, ticks: 0 });
  assert.deepEqual(codeTotals(['(M1)', 'A1', 'AG', 'SC1']), { coded: 2, ticks: 0 });
  const doc = (bank, marks, codes) => ({ schemaVersion: 1, bank, questionId: 'q', totalMarks: marks, parts: [{ label: 'a', marks, approach: 'x', answer: 'y', steps: codes.map((c) => ({ text: 't', marks: c })) }] });
  const codeErrors = (d) => validateExplanation(d).filter((e) => /mark codes/.test(e));
  assert.deepEqual(codeErrors(doc('igcse', 4, [['M1'], ['M2'], ['A1']])), []);
  assert.equal(codeErrors(doc('igcse', 3, [['M1'], ['M2'], ['A1']])).length, 1);
  assert.deepEqual(codeErrors(doc('igcse-chemistry-0620', 2, [['M1'], ['M2']])), []);
  assert.equal(codeErrors(doc('igcse-biology-0610', 3, [[], []])).length, 1);
  assert.deepEqual(codeErrors(doc('ib-physics-hl', 2, [['✓'], ['✓'], ['✓']])), []);
  assert.deepEqual(codeErrors(doc('igcse-economics-0455', 6, [[], ['L3']])), []);
  const withdrawn = doc('igcse-biology-0610', 0, [[]]);
  withdrawn.parts[0].withdrawn = true;
  assert.deepEqual(validateExplanation(withdrawn), []);
  withdrawn.parts[0].steps[0].marks = ['B1'];
  assert.equal(validateExplanation(withdrawn).filter((e) => /withdrawn/.test(e)).length, 1);
  // A withdrawn part scores nothing (SPEC 13b): printed marks on it fail, even when the total still adds up.
  const printed = doc('igcse-biology-0610', 3, [[]]);
  printed.parts[0].withdrawn = true;
  assert.deepEqual(validateExplanation(printed).filter((e) => /withdrawn part has marks 0/.test(e)).length, 1);
  const moved = { schemaVersion: 1, bank: 'igcse-biology-0610', questionId: 'q', totalMarks: 3, parts: [
    { label: 'a', marks: 1, withdrawn: true, approach: 'x', answer: 'y', steps: [{ text: 't', marks: [] }] },
    { label: 'b', marks: 2, approach: 'x', answer: 'y', steps: [{ text: 't', marks: ['B1'] }, { text: 't', marks: ['B1'] }] },
  ] };
  assert.deepEqual(validateExplanation(moved), ['parts[0] (a): a withdrawn part has marks 0, not 1']);
  moved.parts[0].marks = 0;
  moved.totalMarks = 2;
  assert.deepEqual(validateExplanation(moved), []);
  // CBSE value points (SPEC 11g): ½ codes add up to the part's marks, and only CBSE banks may use them.
  const cbse = (parts, totalMarks) => ({ schemaVersion: 1, bank: 'cbse-12-physics', questionId: 'q', totalMarks, parts });
  const part = (label, marks, codes, extra = {}) => ({ label, marks, approach: 'x', answer: 'y', steps: codes.map((c) => ({ text: 't', marks: c })), ...extra });
  assert.deepEqual(validateExplanation(cbse([part('a', 2, [['½'], ['½'], ['1']])], 2)), []);
  assert.equal(validateExplanation(cbse([part('a', 2, [['½'], ['½']])], 2)).filter((e) => /account for 1 of/.test(e)).length, 1);
  assert.equal(validateExplanation(cbse([part('a', 1, [['1½']])], 1)).filter((e) => /add up to 1.5/.test(e)).length, 1);
  assert.equal(validateExplanation({ ...cbse([part('a', 1, [['1']])], 1), bank: 'igcse-physics-0625' }).filter((e) => /CBSE banks only/.test(e)).length, 1);
  // Internal choice: the OR alternative repeats the label and marks and is not added to the total.
  assert.deepEqual(validateExplanation(cbse([part('a', 1, [['1']]), part('c', 2, [['2']]), part('c', 2, [['1'], ['1']], { or: true })], 3)), []);
  assert.equal(validateExplanation(cbse([part('c', 2, [['2']], { or: true })], 0)).filter((e) => /must follow/.test(e)).length, 1);
  assert.equal(validateExplanation(cbse([part('c', 2, [['2']]), part('c', 1, [['1']], { or: true })], 2)).filter((e) => /same marks/.test(e)).length, 1);
  assert.equal(validateExplanation(cbse([part('c', 2, [['2']]), part('c', 2, [['2']])], 4)).filter((e) => /duplicate label/.test(e)).length, 1);
  // Half-mark part totals as printed (CBSE only); the question total stays whole.
  assert.deepEqual(validateExplanation(cbse([part('i', 0.5, [['½']]), part('ii', 1, [['1']]), part('iii', 1.5, [['1'], ['½']])], 3)), []);
  assert.equal(validateExplanation({ ...cbse([part('i', 0.5, [['½']]), part('ii', 0.5, [['½']])], 1), bank: 'igcse-physics-0625' }).filter((e) => /non-negative integer/.test(e)).length, 2);
});

test('validator accepts a code block and rejects empty, tab-indented or unknown step fields', async () => {
  const { validateExplanation } = await import('./validate.mjs');
  const withStep = (step) => ({ schemaVersion: 1, bank: 'igcse-computer-science-0478', questionId: 'q', totalMarks: 1, parts: [{ label: '', marks: 1, approach: 'x', answer: 'y', steps: [{ text: 't', marks: ['✓'], ...step }] }] });
  assert.deepEqual(validateExplanation(withStep({ code: 'FOR I ← 1 TO 3\n    OUTPUT I\nNEXT I' })), []);
  assert.equal(validateExplanation(withStep({ code: ' ' })).filter((e) => /code must be non-empty/.test(e)).length, 1);
  assert.equal(validateExplanation(withStep({ code: 'IF X\n\tOUTPUT X' })).filter((e) => /tabs/.test(e)).length, 1);
  assert.equal(validateExplanation(withStep({ pseudocode: 'x' })).filter((e) => /unknown key "pseudocode"/.test(e)).length, 1);
});

test('twins reuse a publishable canonical only when text, marks and ledger agree', async () => {
  const { resolveTwins, normalizedQuestionText } = await import('./twins.mjs');
  assert.equal(normalizedQuestionText('12. State the purpose of a  CPU. [1] ......'), normalizedQuestionText('3. State the purpose of a CPU. [1]'));
  assert.notEqual(normalizedQuestionText('1. Convert 40 to binary. [2]'), normalizedQuestionText('1. Convert 5 to binary. [2]'));
  // Operators, comparison operators and literal case are part of the question (owner review of #389).
  for (const [a, b] of [['Output 6 + 2', 'Output 6 - 2'], ['if X < 10 then', 'if X > 10 then'], ['if X < 10 then', 'if X <= 10 then'], ['NAME = "a"', 'NAME = "A"'], ['Define RAM.', 'define ram.'], ['Output LENGTH(" ")', 'Output LENGTH("")'], ['Output LENGTH("...")', 'Output LENGTH("")'], ["if C = ' ' then", "if C = '' then"]]) {
    assert.notEqual(normalizedQuestionText(a), normalizedQuestionText(b), `${a} vs ${b}`);
  }
  // Spacing, dot leaders and a symbol-font plus (U+F02B) are not differences.
  assert.equal(normalizedQuestionText('2. X  =  A / B ; [2] ........'), normalizedQuestionText('7. X = A/B; [2]'));
  assert.equal(normalizedQuestionText('total \uf02b 1'), normalizedQuestionText('total + 1'));
  assert.equal(normalizedQuestionText("the student's work ...... [2]"), normalizedQuestionText("3. the student's  work [2]"));
  const doc = { schemaVersion: 1, bank: 'ib-computer-science-hl', questionId: 'h1', totalMarks: 2, parts: [{ label: '', marks: 2, approach: 'x', answer: 'y', steps: [{ text: 't', marks: ['✓', '✓'] }] }] };
  const runtime = (bank, id) => ({ h1: { text: '1. Define RAM. [2]', marks: 2 }, s1: { text: '4. Define RAM. [2]', marks: 2 }, s2: { text: '5. Define ROM. [2]', marks: 2 }, s3: { text: '6. Define RAM. [3]', marks: 3 } })[id] ?? null;
  const source = (bank, id) => (bank === 'ib-computer-science-hl' && id === 'h1' ? { status: 'pass', doc } : null);
  const twins = { schema: 'explanation-twins-v1', bank: 'ib-computer-science-sl', twins: {
    s1: { sourceBank: 'ib-computer-science-hl', sourceId: 'h1', marks: 2 },
    s2: { sourceBank: 'ib-computer-science-hl', sourceId: 'h1', marks: 2 },
    s3: { sourceBank: 'ib-computer-science-hl', sourceId: 'h1', marks: 3 },
    s4: { sourceBank: 'ib-computer-science-hl', sourceId: 'missing', marks: 2 },
    s5: { sourceBank: 'ib-computer-science-hl', sourceId: 'h1', marks: 2 },
  } };
  const { resolved, skipped } = resolveTwins({ bank: 'ib-computer-science-sl', twins, ownRows: new Set(['s5']), source, runtime });
  assert.deepEqual(resolved.map((r) => [r.id, r.status, r.doc.bank, r.doc.questionId, r.doc.parts === doc.parts]), [['s1', 'twin:pass', 'ib-computer-science-sl', 's1', true]]);
  assert.deepEqual(skipped.map((s) => s.split(':')[0]).sort(), ['s2', 's3', 's4']);
  assert.match(skipped.find((s) => s.startsWith('s2')), /question text differs/);
  assert.match(skipped.find((s) => s.startsWith('s3')), /marks differ/);
  const drift = (bank, id) => ({ h1: { text: '1. Output 6 + 2 [2]', marks: 2 }, s1: { text: '1. Output 6 - 2 [2]', marks: 2 } })[id] ?? null;
  const drifted = resolveTwins({ bank: 'ib-computer-science-sl', twins: { ...twins, twins: { s1: twins.twins.s1 } }, ownRows: new Set(), source, runtime: drift });
  assert.deepEqual([drifted.resolved.length, /question text differs/.test(drifted.skipped[0])], [0, true]);
  const literal = (bank, id) => ({ h1: { text: '1. Output LENGTH(" ") [2]', marks: 2 }, s1: { text: '1. Output LENGTH("") [2]', marks: 2 } })[id] ?? null;
  const literalDrift = resolveTwins({ bank: 'ib-computer-science-sl', twins: { ...twins, twins: { s1: twins.twins.s1 } }, ownRows: new Set(), source, runtime: literal });
  assert.deepEqual([literalDrift.resolved.length, /question text differs/.test(literalDrift.skipped[0])], [0, true]);
  assert.throws(() => resolveTwins({ bank: 'ib-computer-science-hl', twins, ownRows: new Set(), source, runtime }), /Invalid twins file/);
  assert.deepEqual(resolveTwins({ bank: 'x', twins: null, ownRows: new Set(), source, runtime }), { resolved: [], skipped: [] });
});
