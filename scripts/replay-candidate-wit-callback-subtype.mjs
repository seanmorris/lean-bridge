/** @file Replay the five original WIT uploads. The frozen caller builds with modified linker flags. */
import assert from "node:assert/strict";
import {readFile,realpath,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {canonicalJson,sha256} from "../src/capsule/node.mjs";
import {corpusCandidate as candidate,checkCorpusTap} from "./lib/candidate-npm-corpus.mjs";
import {callbackUploads} from "./lib/candidate-callback-upload-origin.mjs";
import {withBoundedCandidateArchive} from "./lib/candidate-bounded-archive.mjs";
import {managedCallbackFinInputs,finRoutes as routes} from "./lib/candidate-managed-callback-fin.mjs";
import {checkWitCallbackRoute} from "./lib/candidate-wit-checked-callbacks.mjs";

const [checkout,out,...rest]=process.argv.slice(2);assert.ok(checkout&&out&&!rest.length,"Usage: replay-candidate-wit-callback-subtype CHECKOUT OUTPUT");
const verifier="b3c05cf5545b26ee751c2a72d8db82f151192bdf",run=48257993567,job=148144389554,kind="subtype",hosts=["wit-wasi"],hash=v=>sha256(canonicalJson(v));
const source=await managedCallbackFinInputs(await realpath(checkout),kind,"wit"),{authors,inputs,callers,contract}=source;
assert.equal(hash(inputs),"8b25924e31c35c07884b57311fb80211b7462a9c748400c290dec6f61664adf5");
assert.deepEqual(routes.map(r=>authors[r].tree),["16d3854978a1406d9b40b51228b42e2f35198fbda6531d461508d50841426a0f","6db24c1e97ef896e84681889a93c47d88708e75aacec2451437b382ed3d71f6e"]);
assert.deepEqual(callers,{"wit-wasi": "037f809675c379a9f80b786188283282d6cd010d2f5cba72742664c9fc3b0af0"});
const {uploads,pins,events,log}=callbackUploads({
	verifier
	, run
	, job
	, tag: "wit-callback-subtype"
	, workflow: "candidate-wit-checked-callbacks.yml"
	, title: "Installed WIT/WASI checked callbacks"
	, setup: ["Check out the verifier","Check out the immutable candidate","Check immutable WIT inputs and install pinned Lean and wasm-tools","Install the pinned Wasmtime C API"]
	, execution: "Execute both independent WIT builds and moved Wasmtime consumers"},key=>key==="control"?"Retain comparison, original test output and Wasmtime runtime traces":"Retain "+key.replace("-"," ")+" Wasmtime package");
const {nativeArtifactPaths}=await source.load("src/build/native-artifacts.mjs"),checker=await source.load("tests/helpers/callback-subtype-remaining-ci.mjs");
const {c,observations,comparison}=await withBoundedCandidateArchive(uploads.control,null,16,async root=>{
	const read=p=>readFile(join(root,p)),raw=await read("comparison.json"),c=JSON.parse(raw);
	assert.equal(raw.toString(),canonicalJson(c));assert.deepEqual(c,{schemaVersion: 1,candidate,verifier,authors,inputs,callers,contract,trials: c.trials});
	assert.deepEqual(c.trials.map(t=>t.pass),["first","second"]);assert.deepEqual(c.trials[0].packs,c.trials[1].packs);
	const observations={},expected=["comparison.json"],order=[];
	for(const t of c.trials)
{
		const p=t.pass+"/",tap=await read(p+"run.tap"),reportBytes=await read(p+"report.json"),retainedBytes=await read(p+"retained-packages.json");
		const report=JSON.parse(reportBytes),retained=JSON.parse(retainedBytes);
		assert.deepEqual([sha256(tap),sha256(reportBytes),sha256(retainedBytes)],[t.tap,t.report,t.retained]);
		assert.equal(reportBytes.toString(),canonicalJson(report));checkCorpusTap(tap.toString(),source.spec.title);
		checker.callbackSubtypeRemainingVerification(candidate,hosts,tap.toString(),report);
		assert.deepEqual(report.reports.map(r=>[r.route,r.profile]),routes.map(r=>[r,hosts[0]]));
		assert.equal(retained.schemaVersion,1);assert.deepEqual(retained.routes.map(r=>r.route),routes);
		assert.deepEqual(Object.keys(t.packs).sort(),routes);assert.deepEqual(Object.keys(t.traces).sort(),routes);
		expected.push(...["run.tap","report.json","retained-packages.json"].map(n=>p+n));order.push("WIT callback Subtype "+t.pass+" started");
		const traces={};for(const route of routes)
{
			const f=p+route+"-runtime.json",bytes=await read(f);expected.push(f);
			assert.equal(sha256(bytes),t.traces[route]);traces[route]=JSON.parse(bytes);
			order.push(t.pass+" "+route+" installed WIT Subtype package "+hash(t.packs[route]));
}
		observations[t.pass]={report,retained,traces};
}
	const comparison=sha256(raw);order.push("WIT callback Subtype verified "+comparison);
	assert.deepEqual(events.filter(e=>/^WIT callback Subtype (?:first started|second started|verified )|^(?:first|second) (?:ordinary|reviewed) installed WIT Subtype package /u.test(e)),order);
	assert.deepEqual(await nativeArtifactPaths(root),expected.sort());return {c,observations,comparison};
});
for(const t of c.trials)for(const route of routes)
{
	const o=observations[t.pass],key=t.pass+"-"+route;
	await withBoundedCandidateArchive(uploads[key],null,220,async root=>{
		const actual=await checkWitCallbackRoute(root,kind,route,o.report,o.traces[route],source);
		assert.deepEqual(actual,t.packs[route]);const a=actual.archive;
		assert.deepEqual(o.retained.routes.find(r=>r.route===route),{route,path: "evidence/"+route+"/handoff",receiptSha256: actual.receipt,archives: 1,archiveBytes: a.bytes,files: [a.path,"package-set-receipt.json","package-set-receipt.json.sha256"].sort()});
		console.log("Replayed WIT callback Subtype "+key+" "+actual.receipt);
	});
}
source.clean();const raw=canonicalJson({...c,scope: "installed-wit-callback-subtype-observations",deployment: {defaultRelocation: "not-qualified",reason: "consumer-link-flags-rewritten"},comparison,hosted: {run,job,attempt: 1,uploads: pins},log: sha256(log),observations});
await writeFile(out,raw,{flag: "wx"});console.log("Verified WIT observation receipt "+sha256(raw));
