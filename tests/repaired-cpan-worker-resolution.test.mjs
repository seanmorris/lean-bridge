/** @file Check CPAN dependency resolution for the worker pair. */
import assert from "node:assert/strict";
import test from "node:test";
import {readFile} from "node:fs/promises";
import {checkWorkerResolution,requestedWorkers,workerDistAuthor,workerMirrorUpstream} from "../scripts/lib/repaired-cpan-worker-mirror.mjs";
import {workerConsumerSource,stockWorkerCombinations} from "../scripts/lib/repaired-cpan-worker-consumers.mjs";
const earlier=JSON.parse(await readFile(new URL("../docs/evidence/candidate-226b7fe8/perl-workers.json",import.meta.url)));
test("the CPAN consumer source ties the runtime, original peer and distinct authors to their own uploads",()=>{
	const source=workerConsumerSource(earlier);assert.equal(Object.keys(source.files).length,4);
	assert.equal(new Set(Object.values(source.files)).size,4);assert.deepEqual(source.hosted.uploads,earlier.hosted.uploads);
	assert.equal(source.clients["public.pl"],earlier.inputs["tests/fixtures/perl-host-workers/public.pl"]);
	assert.equal(new Set(stockWorkerCombinations.map(v=>v.join("/"))).size,16);
});
test("no credit for a stock installer that skips, substitutes or directly requests a transitive worker dependency",()=>{
	const feed=Object.fromEntries(Object.keys(workerMirrorUpstream).map(d=>[d,{path: workerDistAuthor(d)+"/"+d+".tar.gz"}]));
	for(const p of [earlier.packages.peer.packs.component,...Object.values(earlier.packages.ordinary.packs)])
{
		const d=p.name+"-"+p.version;feed[d]={path: "L/LB/LBRIDGE/"+d+".tar.gz"};
}
	const dists=Object.keys(feed),fetch=d=>"Fetching file://<offline-mirror>/authors/id/"+feed[d].path+" ... OK";
	const dependencies="==> Found dependencies: LeanBridge::Runtime, Future, IO::Async::Loop, Struct::Dumb, Module::Build";
	const lines=[dependencies,...dists.flatMap(d=>[fetch(d),"Successfully installed "+d]),"7 distributions installed"];
	const result=checkWorkerResolution(lines.join("\n"),feed,requestedWorkers);assert.deepEqual(result.requested,requestedWorkers);assert.equal(result.installed.length,7);
	assert.throws(()=>checkWorkerResolution(lines.join("\n"),feed,[...requestedWorkers,"LeanBridge::Runtime"]));
	for(const transform of [
		s=>s.replace("LeanBridge::Runtime, ","")
		, s=>s.replace("file://<offline-mirror>","https://unrelated.invalid")

		, s=>s.replace("Successfully installed Future-0.54","Future is up to date")
		, s=>s.replace("7 distributions installed","6 distributions installed")])
		assert.throws(()=>checkWorkerResolution(transform(lines.join("\n")),feed,requestedWorkers));
});
