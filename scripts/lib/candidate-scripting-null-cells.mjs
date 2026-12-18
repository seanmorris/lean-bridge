/** @file Count only the nullable positions demonstrated by both installed scripting releases. */
import assert from "node:assert/strict";
import {canonicalJson,sha256} from "../../src/capsule/node.mjs";
import {corpusCandidate} from "./candidate-npm-corpus.mjs";
import {workshopPackageProduct} from "./workshop-package-repair.mjs";
import {perlProofConfigs,perlProofModes} from "./candidate-perl-proof.mjs";
import {scriptingPositions,scriptingRoutes,scriptingExtensions} from "./candidate-scripting-null-author.mjs";
import {scriptingOrigin,checkScriptingLanguageReceipt} from "./candidate-scripting-null-replay.mjs";

const name="scripting-host-null",hash=x=>assert.match(x,/^[a-f0-9]{64}$/u),digest=o=>sha256(canonicalJson(o));
/**
 * Join verified package contents to both original, log-authenticated comparisons.
 * Repeated installations and toolchain variations validate the same positions.
 *
 * @param exact - Installed matrix, unchanged if either route is missing or invalid.
 * @param ledger - Reviewed original upload and receipt digests.
 * @param read - Local receipt reader.
 */
export function addScriptingNullCells(exact,ledger,read)
{
	const pin=ledger.scriptingHostNull;if(!pin) return 0;
	const raw=read(name),r=JSON.parse(raw);assert.equal(raw.toString(),canonicalJson(r));assert.equal(sha256(raw),pin.sha256);
	assert.deepEqual([r.schemaVersion,r.scope,r.candidate,r.verifier,ledger.candidate],[1,name,corpusCandidate,scriptingOrigin.verifier,corpusCandidate]);
	assert.deepEqual(r.hosted,{attempt: 1,conclusion: "success",run: scriptingOrigin.run,job: scriptingOrigin.job,uploads: pin.uploads});
	assert.deepEqual(Object.keys(pin.uploads).sort(),scriptingRoutes);assert.notEqual(pin.uploads.ordinary.id,pin.uploads.reviewed.id);
	hash(r.log);assert.equal(r.log,pin.log);assert.ok(Number.isSafeInteger(pin.voComment) && pin.voComment>0);
	for(const row of r.rows)assert.equal(row.comparison,pin.comparisons[row.route]);
	const keys=installedScriptingNullPositions(r);for(const k of keys)assert.ok(!exact.has(k),k);
	for(const k of keys)exact.set(k,{evidence: name,voComment: pin.voComment});return keys.length;
}
/**
 * Derive nullable input, result, field, callback argument and callback result from both installed
 * releases. The caller separately authenticates the historical or successor producer and uploads.
 *
 * @param r - Authenticated original scripting release and the observed downstream calls.
 */
export function installedScriptingNullPositions(r)
{
	assert.deepEqual(r.rows.map(x=>x.route),scriptingRoutes);const keys=[];
	for(const row of r.rows)
	{
		const {route,inputs,reviewSha,builds,runs,tools,packages}=row,up=r.hosted.uploads[route];
		assert.ok(Number.isSafeInteger(up.id) && up.id>0 && Number.isSafeInteger(up.bytes) && up.bytes>0 && up.bytes<=240*1024**2);assert.match(up.digest,/^sha256:[a-f0-9]{64}$/u);
		const comparison={schemaVersion: 1,candidate: r.candidate,verifier: r.verifier,route,inputs,reviewSha,builds,runs,tools,...r.candidate===workshopPackageProduct?{roots: row.roots}:{}};
		assert.equal(digest(comparison),row.comparison);
		assert.equal(reviewSha,"8c2a0e3ee491b744ac7f209816b02ddda7f65049f2897bf70f28acfa761a1633");assert.equal(builds.length,2);assert.deepEqual(builds[0],builds[1]);
		const archives=[packages.python.archive,packages.ruby.archive,packages.perl.component.archive,packages.perl.runtime.archive];assert.equal(new Set(archives).size,4);
		assert.deepEqual(archives.sort(),builds[0].artifacts.map(a=>a.sha256).sort());
		const caller=p=>inputs["tests/fixtures/host-null-consumers/"+p+"."+scriptingExtensions[p]];
		assert.deepEqual(tools.python,["3.11.18","3.12.16"]);assert.equal(runs.python.length,2);assert.notEqual(runs.python[0].interpreter,runs.python[1].interpreter);
		for(const [i,v] of runs.python.entries()) checkScriptingLanguageReceipt("python",v,packages.python,caller("python"),tools.python[i]);
		assert.match(tools.ruby,/^ruby 3\.3\.12 /u);checkScriptingLanguageReceipt("ruby",runs.ruby,packages.ruby,caller("ruby"),tools.ruby);
		assert.deepEqual(tools.perl.map(t=>t.configuration),perlProofConfigs);assert.equal(new Set(tools.perl.map(t=>t.executableSha256)).size,4);assert.equal(runs.perl.length,8);
		let n=0;for(const [i,configuration] of perlProofConfigs.entries()) for(const mode of perlProofModes)
		{
			const v=runs.perl[n++],t=tools.perl[i],operation=mode==="build-xs"?"generated-xs-only":"prebuilt-xs";
			assert.deepEqual([v.configuration,v.mode,v.caller,v.interpreter],[configuration,mode,caller("perl"),t]);
			assert.equal(v.abi.archname,t.identity.archname);assert.equal(v.abi.api_version,t.identity.version.split(".")[1]);
			assert.deepEqual(v.first,v.relocated);assert.deepEqual(v.first,{checks: 36,perl: "v"+t.identity.version,api: "installed/lib/perl5/"+v.abi.archname+"/LeanBridge/HostNullDemo.pm"});
			for(const role of ["runtime","component"])
			{
				const p=packages.perl[role],trace=v.traces[role];assert.equal(p.module,role==="runtime"?"LeanBridge::Runtime":"LeanBridge::HostNullDemo");
				assert.equal(p.variants.length,4);assert.equal(p.variants.filter(abi=>digest(abi)===digest(v.abi)).length,1);
				assert.deepEqual([trace.archive,trace.operation],[p.archive,operation]);hash(trace.trace);hash(trace.receipt);
			}
		}
		for(const profile of Object.keys(scriptingExtensions)) for(const pos of scriptingPositions) keys.push([profile,"host-null",route==="ordinary"?"ordinary-source":"reviewed-ir",pos].join("/"));
	}
	const [a,b]=r.rows;assert.deepEqual(a.inputs,b.inputs);assert.deepEqual(a.tools,b.tools);assert.equal(a.runtime,b.runtime);
	assert.equal(a.builds[0].semantic,b.builds[0].semantic);for(const k of ["tree","binding","model","receipt"]) assert.notEqual(a.builds[0][k],b.builds[0][k]);
	assert.deepEqual(a.packages.perl.runtime,b.packages.perl.runtime);
	assert.equal(new Set(keys).size,30);return keys.sort();
}
