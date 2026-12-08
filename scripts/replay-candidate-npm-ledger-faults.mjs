/** @file Verify the original hosted retirement run and independently exercise both installed peers again. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,readdir,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {checkLedgerPeerResults,faultEntrySources,faultClientSources} from "./lib/candidate-ledger-fault-receipt.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";

const [checkout,id,destination,...extra]=process.argv.slice(2);assert.ok(checkout && id && destination && !extra.length);
const name="npm-ledger-faults",origin=fiveProducers[name];assert.ok(origin,"No immutable hosted fault run selected");
const cwd=fileURLToPath(new URL("../",import.meta.url)),git=(rev,p)=>execFileSync("git",["show",rev+":"+p],{cwd});
const {a,run,job,log,events}=fiveOriginal(name,id);assert.ok(a.size_in_bytes<2*1024*1024);
const report=await withBoundedCandidateArchive(a,null,2,async root=>{
	assert.deepEqual(await readdir(root),["ledger-faults.json"]);const bytes=await readFile(join(root,"ledger-faults.json")),r=JSON.parse(bytes);
	assert.equal(bytes.toString(),canonicalJson(r));assert.deepEqual(r.rows.map(x=>x.route),["ordinary","reviewed"]);
	const browserEvents=["chromium","firefox","webkit"].map(k=>k+": observed declared recovery and terminal retirement in page, React and worker");
	const expected=r.rows.flatMap(({route,...actual})=>[...browserEvents,route+" verified original peer retirement "+sha256(canonicalJson(actual))]);
	expected.push("Ledger fault delivery: "+sha256(bytes));assert.deepEqual(events.filter(e=>/observed declared recovery and terminal retirement|^(ordinary|reviewed) verified original peer retirement|^Ledger fault delivery: /u.test(e)),expected);
	return r;
});
const ver=origin.verifier;
for(const f of ["scripts/run-candidate-npm-ledger-faults.mjs",...["clients","contract","deploy"].map(k=>"scripts/lib/candidate-ledger-fault-"+k+".mjs"),"tests/fixtures/candidate-npm-consumers/ledger-fault.json"])
	assert.deepEqual(await readFile(join(cwd,f)),git(ver,f),f);
for(const k of ["ledger-fault-page.mjs","ledger-fault-worker.mjs"])
	assert.equal(sha256(git(ver,"tests/fixtures/candidate-npm-consumers/"+k)),faultEntrySources[k]);
for(const [name,p] of [["calls.mjs","tests/helpers/javascript-wasm-callback-io-calls.mjs"],["consumer.mts","tests/fixtures/javascript-wasm-callback-io/consumer.mts"],["react.mjs","tests/fixtures/javascript-wasm-callback-io/react.mjs"]])
	assert.equal(sha256(git(candidate,p)),faultClientSources[name]);
const parents=Object.fromEntries(["npm-ledger","npm-ticket"].map(k=>[k,JSON.parse(git(ver,"docs/evidence/candidate-226b7fe8/"+k+".json"))]));
const scratch=await mkdtemp(join(tmpdir(),"lb-ledger-fault-replay-"));let local;
try
{
	const path=join(scratch,"node.json");execFileSync(process.execPath,[join(cwd,"scripts/run-candidate-npm-ledger-faults.mjs"),resolve(checkout),path,"--node-only"],{cwd,timeout: 540000});
	const raw=await readFile(path);local=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(local));
}
finally
{await rm(scratch,{recursive: true});}
checkLedgerPeerResults(report,local,parents,ver);
const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
const bytes=canonicalJson({schemaVersion: 1,candidate,scope: "replayed-"+name,hosted,log: sha256(log),report,local});
await writeFile(resolve(destination),bytes,{flag: "wx"});console.log("Independent Ledger fault replay: "+sha256(bytes));
