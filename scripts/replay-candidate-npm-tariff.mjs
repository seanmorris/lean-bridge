/** @file Reproduce original Tariff handoffs and callers before writing candidate-scoped evidence. */
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtemp,readFile,realpath,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {fiveOriginal,fiveProducers} from "./lib/candidate-five-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {corpusCandidate as candidate} from "./lib/candidate-npm-corpus.mjs";
import {tariffFiles} from "./lib/candidate-tariff.mjs";
import {applicationFiles} from "./lib/candidate-application-callback.mjs";
import {inspectTariffPass,replayTariffConsumers} from "./lib/candidate-tariff-replay.mjs";

const [checkout,id,dest,zip,...extra]=process.argv.slice(2);assert.ok(checkout && dest && /^[1-9]\d*$/u.test(id) && !extra.length);
const app=Number(id)===fiveProducers["npm-application-callbacks"].run,suite=app?"npm-application-callbacks":"npm-tariff",{verifier}=fiveProducers[suite];
const cwd=await realpath(checkout),output=resolve(dest),git=(...args)=>execFileSync("git",args,{cwd});
const clean=()=>{assert.equal(git("rev-parse","HEAD").toString().trim(),candidate);assert.equal(git("status","--porcelain","--untracked-files=no").length,0);};clean();
const {a,lane,run,job,log,events}=fiveOriginal(suite,id);
const sources={};for(const [name,rel] of Object.entries(app?applicationFiles:tariffFiles))
{const path="tests/fixtures/"+rel,b=git("show",candidate+":"+path);assert.deepEqual(await readFile(join(cwd,path)),b);sources[name]=sha256(b);}
await withBoundedCandidateArchive(a,zip,lane.maxMiB,async root=>{
	const raw=await readFile(join(root,"comparison.json")),original=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(original));
	assert.deepEqual(events.filter(s=>s.startsWith(suite+" checked: ")),[suite+" checked: "+sha256(raw)]);
	assert.deepEqual([original.candidate,original.verifier,original.sources],[candidate,verifier,sources]);assert.deepEqual(Object.keys(original.rows).sort(),["ordinary","reviewed"]);
	assert.match(original.toolchain.node,/^v22\.\d+\.\d+$/u);assert.match(original.toolchain.playwright,/^\d+\.\d+\.\d+$/u);
	const rows=[];
	for(const route of ["ordinary","reviewed"])
	{
		let first;
		for(const pass of ["first","second"])
		{
			const dir=join(root,route,pass),scratch=await mkdtemp(join(tmpdir(),"lb-tariff-check-"));
			try
			{
				assert.equal(events.filter(s=>s===route+" "+pass+" relocated JS, emitted TS, Chromium, Firefox and WebKit").length,1);
				const result=await inspectTariffPass(dir,route,sources,scratch,app);
				assert.deepEqual(await readFile(join(dir,"consumers.json")),Buffer.from(canonicalJson(original.rows[route])));
				if(first) assert.deepEqual(result,first);else first=result;
			}
			finally
			{await rm(scratch,{recursive: true});}
		}
		const replay=await replayTariffConsumers(join(root,route,"first/handoff"),original.rows[route].report,cwd,original.toolchain,app);
		rows.push({...first,replay});
	}
	for(const k of ["runtime","runtimeIdentity","main"]) assert.equal(rows[0][k],rows[1][k],k);
	for(const k of ["receipt","sourceTree","component"]) assert.notEqual(rows[0][k],rows[1][k],k);
	clean();const hosted={run: run.id,job: job.id,attempt: 1,conclusion: job.conclusion,upload: a.id,bytes: a.size_in_bytes,digest: a.digest};
	const compact=canonicalJson({schemaVersion: 1,scope: "installed-"+suite,candidate,verifier,hosted,toolchain: original.toolchain,sources,rows,log: sha256(log),comparison: sha256(raw)});
	await writeFile(output,compact,{flag: "wx"});console.log(suite+" replay: "+sha256(compact));
});
